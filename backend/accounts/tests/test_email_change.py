"""
Users replace their own confirmed address only once the new one is
confirmed, and never remove it.
"""

from datetime import timedelta
from unittest import mock

from django.core import mail
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.tasks import delete_expired_email_changes
from ref_sys.tests.factories import grant
from ref_sys.tests.factories import make_user


class TestOwnEmailChange(APITestCase):
    def setUp(self):
        self.user = make_user("john", first_name="John", email="john@example.com")
        self.user.account.confirmed_email = "john@example.com"
        self.user.account.save()
        self.client.force_authenticate(self.user)
        self.url = reverse("user", args=[self.user.pk])

    def change(self, email):
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.patch(self.url, {"email": email}, format="json")

    def confirm(self, token):
        self.client.force_authenticate(None)
        return self.client.post(
            reverse("confirm-email"), {"token": token}, format="json"
        )

    def link_token(self):
        lines = mail.outbox[-1].body.splitlines()
        link = next(line for line in lines if "confirm-email" in line)
        return link.split("token=", 1)[1]

    def test_confirmed_address_stays_until_the_new_one_is_confirmed(self):
        response = self.change("new@example.com")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["email"], "john@example.com")
        self.assertTrue(response.data["account"]["email_confirmed"])
        self.assertEqual(response.data["account"]["pending_email"], "new@example.com")
        message = mail.outbox[-1]
        self.assertEqual(message.to, ["new@example.com"])
        self.assertIn("your e-mails keep going to john@example.com", message.body)

        response = self.confirm(self.link_token())
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "new@example.com")
        self.assertTrue(self.user.account.email_confirmed)
        self.assertEqual(self.user.account.pending_email, "")
        self.assertIsNone(self.user.account.pending_email_sent)

    def test_link_works_once_and_only_for_the_last_address(self):
        self.change("first@example.com")
        first = self.link_token()
        self.change("second@example.com")
        self.assertEqual(self.confirm(first).status_code, 400)
        token = self.link_token()
        self.assertEqual(self.confirm(token).status_code, 200)
        self.assertEqual(self.confirm(token).status_code, 400)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "second@example.com")

    def test_changing_back_forgets_the_new_address(self):
        self.change("new@example.com")
        token = self.link_token()
        self.change("john@example.com")
        self.user.account.refresh_from_db()
        self.assertEqual(self.user.account.pending_email, "")
        self.assertEqual(self.confirm(token).status_code, 400)

    def test_expired_link(self):
        self.change("new@example.com")
        token = self.link_token()
        with mock.patch("accounts.tokens.CONFIRMATION_MAX_AGE", timedelta(seconds=-1)):
            self.assertEqual(self.confirm(token).status_code, 400)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "john@example.com")

    def test_expired_new_addresses_are_forgotten(self):
        self.change("new@example.com")
        account = self.user.account
        account.refresh_from_db()
        self.assertEqual(delete_expired_email_changes(), 0)
        account.pending_email_sent = timezone.now() - timedelta(days=15)
        account.save()
        self.assertEqual(delete_expired_email_changes(), 1)
        account.refresh_from_db()
        self.assertEqual(account.pending_email, "")
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "john@example.com")

    def test_address_taken_meanwhile(self):
        self.change("new@example.com")
        token = self.link_token()
        make_user("jane", email="new@example.com")
        response = self.confirm(token)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "john@example.com")
        self.assertEqual(self.user.account.pending_email, "")

    def test_cannot_remove_the_own_address(self):
        response = self.change("")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", response.data)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "john@example.com")

    def test_staff_replace_other_addresses_directly(self):
        staff = grant(make_user("staff", is_staff=True), "change_user")
        self.client.force_authenticate(staff)
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.patch(
                self.url, {"email": "new@example.com"}, format="json"
            )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "new@example.com")
        self.assertFalse(self.user.account.email_confirmed)
        self.assertEqual(mail.outbox, [])
