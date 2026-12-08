"""
E-mails are written in the language saved on the recipient's account, and
English without one. A new user's language is the one they registered in,
or the one chosen for them on creation.
"""

from django.contrib.auth.models import User
from django.core import mail
from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import Account
from accounts.models import locale_of
from accounts.models import user_language
from accounts.tasks import send_pending_digest
from accounts.tests.test_accounts import make_pending
from accounts.tests.test_accounts import make_staff
from accounts.tests.test_accounts import registration
from accounts.tests.test_invitations import new_user
from competition.invitations import save_invitation
from competition.invitations import send_invitation
from competition.models import InvitedReferee
from ref_sys.tests.factories import grant
from ref_sys.tests.factories import make_competition
from ref_sys.tests.factories import make_event
from ref_sys.tests.factories import make_user

Role = InvitedReferee.Role


def speaking(user, language):
    user.account.language = language
    user.account.save(update_fields=["language"])
    return user


class TestLanguageOfUser(TestCase):
    def test_locale(self):
        self.assertEqual(locale_of("de"), "de-ch")
        self.assertEqual(locale_of("fr"), "fr-ch")
        self.assertEqual(locale_of("en"), "en-gb")
        self.assertEqual(locale_of(""), "en-gb")

    def test_user_language(self):
        user = make_user("john")
        self.assertEqual(user_language(user), "en-gb")
        self.assertEqual(user_language(user, "fr-ch"), "fr-ch")
        self.assertEqual(user_language(speaking(user, "de")), "de-ch")
        self.assertEqual(user_language(None), "en-gb")


class TestRegistration(APITestCase):
    def register(self, language=None):
        headers = {"HTTP_ACCEPT_LANGUAGE": language} if language else {}
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(
                reverse("user-register"), registration(), format="json", **headers
            )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        return User.objects.get(username="newbie")

    def test_in_the_language_registered_in(self):
        user = self.register("de-CH,de;q=0.9")
        self.assertEqual(user.account.language, "de")
        message = mail.outbox[0]
        self.assertEqual(message.subject, "Bitte bestätige deine Registrierung")
        self.assertIn("Hallo Nina Newbie", message.body)
        self.assertIn("eine Stunde gültig", message.body)

    def test_english_without_a_language(self):
        user = self.register()
        self.assertEqual(user.account.language, "en")
        self.assertEqual(mail.outbox[0].subject, "Please confirm your registration")

    def test_unsupported_language(self):
        user = self.register("it")
        self.assertEqual(user.account.language, "en")


class TestCreatedUser(APITestCase):
    def setUp(self):
        self.creator = grant(make_user("creator", first_name="Carl"), "add_user")
        self.client.force_authenticate(self.creator)

    def create(self, accept=None, **data):
        """Created with Accept-Language `accept`."""
        headers = {"HTTP_ACCEPT_LANGUAGE": accept} if accept else {}
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(
                reverse("user-create"), new_user(**data), format="json", **headers
            )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        return User.objects.get(pk=response.data["id"])

    def test_language_given(self):
        user = self.create("de", language="fr")
        self.assertEqual(user.account.language, "fr")
        self.assertEqual(mail.outbox[0].subject, "Invitation à SwissRef")
        self.assertIn("Votre nom d'utilisateur est", mail.outbox[0].body)

    def test_creators_language_by_default(self):
        user = self.create("de")
        self.assertEqual(user.account.language, "de")
        self.assertIn("Carl", mail.outbox[0].body)
        self.assertIn("Dein Benutzername ist", mail.outbox[0].body)

    def test_unknown_language(self):
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(
                reverse("user-create"), new_user(language="it"), format="json"
            )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("language", response.data)

    def test_changed_by_staff(self):
        user = make_user("jane")
        self.client.force_authenticate(grant(self.creator, "change_user"))
        url = reverse("user-manage", args=[user.pk])
        response = self.client.patch(url, {"language": "de"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["language"], "de")
        user.account.refresh_from_db()
        self.assertEqual(user.account.language, "de")


class TestStaffDigest(TestCase):
    def test_each_in_their_language(self):
        speaking(make_staff("anne", Account.Notifications.DAILY), "fr")
        make_staff("bert", Account.Notifications.DAILY)
        make_pending("one")
        make_pending("two")
        with self.captureOnCommitCallbacks(execute=True):
            send_pending_digest("daily")
        bodies = {message.to[0]: message for message in mail.outbox}
        self.assertEqual(
            bodies["anne@example.com"].subject, "Comptes en attente d'approbation"
        )
        self.assertIn("2 comptes attendent", bodies["anne@example.com"].body)
        self.assertIn("2 accounts are awaiting", bodies["bert@example.com"].body)


class TestInvitationEmails(TestCase):
    def test_each_recipient_in_their_language(self):
        invitor = speaking(make_user("invitor", email="invitor@example.ch"), "fr")
        competition = make_competition(make_event(), invitor.referee)
        anna = speaking(
            make_user("anna", first_name="Anna", email="anna@example.ch"), "de"
        )
        ben = make_user("ben", first_name="Ben", email="ben@example.ch")
        invitation = save_invitation(
            competition,
            [(anna.referee, Role.HEAD_REFEREE), (ben.referee, Role.REFEREE)],
            subject="Aufgebot Swiss Open",
            message="Bis bald!",
            copy_emails=["office@example.ch"],
        )
        with self.captureOnCommitCallbacks(execute=True):
            send_invitation(invitation, invitor)
        mails = {message.to[0]: message for message in mail.outbox}

        german = mails["anna@example.ch"]
        # The sender's subject and message stay as written.
        self.assertEqual(german.subject, "Aufgebot Swiss Open")
        self.assertIn("Bis bald!", german.body)
        self.assertIn("Datum:", german.body)
        self.assertIn("Hauptkampfrichter", german.body)
        html = german.alternatives[0][0]
        self.assertIn('<html lang="de">', html)
        self.assertIn("Ort", html)

        self.assertIn("Date:", mails["ben@example.ch"].body)
        self.assertIn("Head referee", mails["ben@example.ch"].body)
        # The sender and the further addresses: the sender's language.
        for address in ("invitor@example.ch", "office@example.ch"):
            self.assertIn("Arbitre", mails[address].body)
            self.assertIn("Lieu", mails[address].body)
