import json
from datetime import timedelta
from unittest import mock

from django.test import TestCase
from django.test import override_settings
from django.utils import timezone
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
from push.models import Notification
from push.models import PushSubscription

Status = Application.Status
Role = InvitedReferee.Role

KEYS = {
    "VAPID_PUBLIC_KEY": "public-key",
    "VAPID_PRIVATE_KEY": "private-key",
    "VAPID_SUBJECT": "mailto:office@example.ch",
}


def subscribe(user, name="device"):
    """
    Register a device of the user, who also chooses every kind of push
    notification: nobody gets one until they choose it.
    """
    user.push_notifications.add(*Notification.objects.all())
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
        Notification.objects.get(key="invitations").subscribers.remove(self.anna)
        Notification.objects.get(key="applications").subscribers.remove(self.bert)
        self.send([self.anna.referee])
        self.assertEqual(sent(webpush), [])

    def test_in_the_language_of_the_recipient(self, webpush):
        Account.objects.filter(user=self.anna).update(language="de")
        self.send([self.anna.referee])
        anna = dict(sent(webpush))["https://push.example.com/anna/device"]
        self.assertEqual(anna["title"], "Neues Aufgebot")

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
        # The on-commit callbacks run when captureOnCommitCallbacks exits,
        # so assertLogs has to enclose it to see the warning.
        with (
            self.assertLogs("push.tasks", "WARNING") as logs,
            self.captureOnCommitCallbacks(execute=True),
        ):
            notify.status_changed(self.application)
        self.assertTrue(PushSubscription.objects.exists())
        subscription = PushSubscription.objects.get()
        self.assertEqual(
            logs.output,
            [
                f"WARNING:push.tasks:Push to subscription {subscription.pk} "
                "of anna failed (HTTP 500), keeping it: Server error"
            ],
        )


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
        Notification.objects.get(key="pending_accounts").subscribers.remove(self.staff)
        make_pending()
        with self.captureOnCommitCallbacks(execute=True):
            notify.accounts_pending()
        webpush.assert_not_called()


@override_settings(**KEYS)
@mock.patch("push.tasks.webpush")
class TestOpenAttendance(TestCase):
    def setUp(self):
        self.anna = make_user("anna")
        self.bert = make_user("bert")
        now = timezone.now()
        self.event = make_event(
            name="Swiss Open",
            start=now - timedelta(days=7),
            end=now - timedelta(days=5),
        )
        self.competition = make_competition(
            self.event, make_user("invitor").referee, start=self.event.start
        )
        invitation = save_invitation(
            self.competition,
            [(self.anna.referee, Role.HEAD_REFEREE), self.bert.referee],
            subject="Invitation",
        )
        send_invitation(invitation, email=False)
        subscribe(self.anna)
        subscribe(self.bert)

    def remind(self, today=None):
        with self.captureOnCommitCallbacks(execute=True):
            return notify.attendance_open(today)

    def test_head_referee_is_reminded_5_days_after_the_event(self, webpush):
        self.assertEqual(self.remind(), 1)
        [(endpoint, message)] = sent(webpush)
        self.assertEqual(endpoint, "https://push.example.com/anna/device")
        self.assertEqual(message["title"], "Attendance still open")
        self.assertIn("Swiss Open", message["body"])
        self.assertEqual(
            message["url"], f"/competitions/{self.competition.pk}/attendance"
        )
        self.assertEqual(message["tag"], f"attendance-{self.competition.pk}")

    def test_only_on_that_day(self, webpush):
        today = timezone.localdate()
        self.remind(today - timedelta(days=1))
        self.remind(today + timedelta(days=1))
        webpush.assert_not_called()

    def test_an_event_without_end_ends_when_it_starts(self, webpush):
        self.event.end = None
        self.event.start = timezone.now() - timedelta(days=5)
        self.event.save()
        self.assertEqual(self.remind(), 1)

    def test_not_once_the_attendance_is_recorded(self, webpush):
        self.competition.applications.update(status=Status.PARTICIPATED)
        self.remind()
        webpush.assert_not_called()

    def test_switched_off(self, webpush):
        Notification.objects.get(key="attendance").subscribers.remove(self.anna)
        self.remind()
        webpush.assert_not_called()

    @override_settings(VAPID_PRIVATE_KEY="")
    def test_nothing_while_push_is_off(self, webpush):
        self.assertEqual(self.remind(), 0)
        webpush.assert_not_called()

    def test_sent_daily(self, webpush):
        from django.conf import settings

        from push.tasks import remind_open_attendance

        schedule = settings.CELERY_BEAT_SCHEDULE["remind-open-attendance"]
        self.assertEqual(schedule["task"], remind_open_attendance.name)
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(remind_open_attendance(), 1)


@override_settings(**KEYS)
@mock.patch("push.tasks.webpush")
class TestKinds(TestCase):
    def test_the_current_kinds_are_in_the_table(self, webpush):
        self.assertEqual(
            list(Notification.objects.values_list("key", flat=True)),
            [
                notify.INVITATIONS,
                notify.APPLICATIONS,
                notify.PENDING_ACCOUNTS,
                notify.ATTENDANCE,
            ],
        )

    def test_not_without_the_permission(self, webpush):
        # Subscribed (e.g. through the admin), but no longer an approver.
        anna = make_user("anna")
        subscribe(anna)
        with self.captureOnCommitCallbacks(execute=True):
            sent_to = notify.notify(
                [anna], notify.PENDING_ACCOUNTS, lambda _user: {"title": "Hello"}
            )
        self.assertEqual(sent_to, 0)
        webpush.assert_not_called()

    def test_unknown_kind(self, webpush):
        anna = make_user("anna")
        subscribe(anna)
        with self.captureOnCommitCallbacks(execute=True):
            sent_to = notify.notify([anna], "unknown", lambda _user: {"title": "Hi"})
        self.assertEqual(sent_to, 0)
