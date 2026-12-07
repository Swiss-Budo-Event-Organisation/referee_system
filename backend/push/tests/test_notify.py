import json
from unittest import mock

from django.test import TestCase
from django.test import override_settings
from pywebpush import WebPushException

from accounts.models import Account
from accounts.tests.test_accounts import make_pending
from accounts.tests.test_accounts import make_staff
from api.tests.helpers import make_competition
from api.tests.helpers import make_event
from api.tests.helpers import make_user
from competition.invitations import save_invitation
from competition.invitations import send_invitation
from competition.models import Application
from competition.models import InvitedReferee
from push import notify
from push.models import PushSubscription

Status = Application.Status
Role = InvitedReferee.Role

KEYS = {
    "VAPID_PUBLIC_KEY": "public-key",
    "VAPID_PRIVATE_KEY": "private-key",
    "VAPID_SUBJECT": "mailto:office@example.ch",
}


def subscribe(user, name="device"):
    return PushSubscription.objects.create(
        user=user,
        endpoint=f"https://push.example.com/{user.username}/{name}",
        p256dh="p256dh-key",
        auth="auth-key",
    )


def sent(webpush) -> list[tuple[str, dict]]:
    """The endpoint and payload of every message sent."""
    return [
        (call.kwargs["subscription_info"]["endpoint"], json.loads(call.kwargs["data"]))
        for call in webpush.call_args_list
    ]


@override_settings(**KEYS)
@mock.patch("push.tasks.webpush")
class TestInvitations(TestCase):
    def setUp(self):
        self.invitor = make_user("invitor")
        self.competition = make_competition(
            make_event(name="Swiss Open"), self.invitor.referee
        )
        self.anna = make_user("anna")
        self.bert = make_user("bert")
        Application.objects.create(user=self.bert.referee, competition=self.competition)
        subscribe(self.anna)
        subscribe(self.bert)

    def send(self, referees, by=None):
        invitation = save_invitation(self.competition, referees, subject="Invitation")
        with self.captureOnCommitCallbacks(execute=True):
            send_invitation(invitation, by or self.invitor)

    def test_invited_and_declined_referees_are_told(self, webpush):
        self.send([(self.anna.referee, Role.HEAD_REFEREE)])
        messages = dict(sent(webpush))
        anna = messages["https://push.example.com/anna/device"]
        self.assertEqual(anna["title"], "New invitation")
        self.assertIn("Swiss Open", anna["body"])
        self.assertEqual(anna["url"], "/applications")
        bert = messages["https://push.example.com/bert/device"]
        self.assertEqual(bert["title"], "Application updated")
        self.assertIn("Declined", bert["body"])

    def test_every_device(self, webpush):
        subscribe(self.anna, "phone")
        self.send([self.anna.referee])
        endpoints = [endpoint for endpoint, _payload in sent(webpush)]
        self.assertIn("https://push.example.com/anna/device", endpoints)
        self.assertIn("https://push.example.com/anna/phone", endpoints)

    def test_also_when_sent_from_own_mail_program(self, webpush):
        invitation = save_invitation(
            self.competition, [self.anna.referee], subject="Invitation"
        )
        with self.captureOnCommitCallbacks(execute=True):
            send_invitation(invitation, self.invitor, email=False)
        self.assertIn("https://push.example.com/anna/device", dict(sent(webpush)))

    def test_switched_off(self, webpush):
        Account.objects.filter(user=self.anna).update(push_invitations=False)
        Account.objects.filter(user=self.bert).update(push_applications=False)
        self.send([self.anna.referee])
        self.assertEqual(sent(webpush), [])

    def test_in_the_language_of_the_recipient(self, webpush):
        Account.objects.filter(user=self.anna).update(language="de")
        self.send([self.anna.referee])
        anna = dict(sent(webpush))["https://push.example.com/anna/device"]
        self.assertEqual(anna["title"], "Neue Einladung")

    def test_inactive_users_are_not_told(self, webpush):
        self.bert.is_active = False
        self.bert.save()
        self.send([self.bert.referee])
        self.assertEqual(sent(webpush), [])

    @override_settings(VAPID_PRIVATE_KEY="")
    def test_nothing_while_push_is_off(self, webpush):
        self.send([self.anna.referee])
        webpush.assert_not_called()


@override_settings(**KEYS)
@mock.patch("push.tasks.webpush")
class TestStatusChanged(TestCase):
    def setUp(self):
        self.anna = make_user("anna")
        competition = make_competition(make_event(), make_user("invitor").referee)
        self.application = Application.objects.create(
            user=self.anna.referee, competition=competition, status=Status.DECLINED
        )
        subscribe(self.anna)

    def test_told_about_changes_of_others(self, webpush):
        with self.captureOnCommitCallbacks(execute=True):
            notify.status_changed(self.application, by=make_user("admin"))
        self.assertEqual(len(sent(webpush)), 1)

    def test_not_about_own_changes(self, webpush):
        with self.captureOnCommitCallbacks(execute=True):
            notify.status_changed(self.application, by=self.anna)
        webpush.assert_not_called()

    def test_gone_devices_are_forgotten(self, webpush):
        response = mock.Mock(status_code=410)
        webpush.side_effect = WebPushException("Gone", response=response)
        with self.captureOnCommitCallbacks(execute=True):
            notify.status_changed(self.application)
        self.assertFalse(PushSubscription.objects.exists())

    def test_other_failures_keep_the_device(self, webpush):
        response = mock.Mock(status_code=500)
        webpush.side_effect = WebPushException("Server error", response=response)
        with (
            self.captureOnCommitCallbacks(execute=True),
            self.assertLogs("push.tasks", "WARNING"),
        ):
            notify.status_changed(self.application)
        self.assertTrue(PushSubscription.objects.exists())


@override_settings(**KEYS)
@mock.patch("push.tasks.webpush")
class TestPendingAccounts(TestCase):
    def setUp(self):
        self.staff = make_staff()
        self.referee = make_user("anna")
        subscribe(self.staff)
        subscribe(self.referee)

    def test_approvers_are_told(self, webpush):
        make_pending()
        with self.captureOnCommitCallbacks(execute=True):
            notify.accounts_pending()
        messages = sent(webpush)
        self.assertEqual(len(messages), 1)
        endpoint, payload = messages[0]
        self.assertEqual(endpoint, "https://push.example.com/staff/device")
        self.assertEqual(payload["body"], "1 account awaits approval.")
        self.assertEqual(payload["url"], "/users/pending")

    def test_nothing_while_none_waits(self, webpush):
        with self.captureOnCommitCallbacks(execute=True):
            notify.accounts_pending()
        webpush.assert_not_called()

    def test_switched_off(self, webpush):
        Account.objects.filter(user=self.staff).update(push_pending_accounts=False)
        make_pending()
        with self.captureOnCommitCallbacks(execute=True):
            notify.accounts_pending()
        webpush.assert_not_called()
