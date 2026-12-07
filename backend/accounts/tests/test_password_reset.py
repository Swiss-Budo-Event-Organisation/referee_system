"""Users who forgot their password reset it with a link sent by e-mail."""

from urllib.parse import unquote

from django.core import mail
from rest_framework.test import APITestCase

from ref_sys.tests.factories import make_user

REQUEST = "/_allauth/app/v1/auth/password/request"
RESET = "/_allauth/app/v1/auth/password/reset"
NEW_PASSWORD = "an0ther-Pa55word"


class TestPasswordReset(APITestCase):
    def setUp(self):
        self.user = make_user(
            "jane", first_name="Jane", last_name="Roe", email="jane@example.com"
        )

    def request_link(self, email="jane@example.com"):
        return self.client.post(REQUEST, {"email": email}, format="json")

    def link_key(self):
        link = next(
            line
            for line in mail.outbox[-1].body.splitlines()
            if "reset-password" in line
        )
        return unquote(link.split("key=", 1)[1])

    def test_sends_a_link_to_the_frontend(self):
        self.assertEqual(self.request_link().status_code, 200)
        message = mail.outbox[-1]
        self.assertEqual(message.to, ["jane@example.com"])
        self.assertEqual(message.subject, "Reset your password for SwissRef")
        self.assertIn("Dear Jane Roe", message.body)
        self.assertIn("Your username is jane.", message.body)
        self.assertIn("http://frontend.test/reset-password?key=", message.body)

    def test_html_version_with_the_logo_header(self):
        self.request_link()
        message = mail.outbox[-1]
        html, mimetype = message.alternatives[0]
        self.assertEqual(mimetype, "text/html")
        self.assertIn(
            '<img src="http://frontend.test/email/swissref-header@2x.png"', html
        )
        self.assertIn("Dear Jane Roe", html)
        self.assertIn('<a href="http://frontend.test/reset-password?key=', html)

    def test_link_in_the_language_of_the_user(self):
        self.user.account.language = "de"
        self.user.account.save()
        self.request_link()
        self.assertIn("Passwort", mail.outbox[-1].subject)

    def test_reset_with_the_key(self):
        self.request_link()
        key = self.link_key()
        response = self.client.post(
            RESET, {"key": key, "password": NEW_PASSWORD}, format="json"
        )
        # Not logged in afterwards: the user logs in with the new password.
        self.assertEqual(response.status_code, 401)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(NEW_PASSWORD))
        again = self.client.post(
            RESET, {"key": key, "password": "y3t-an0ther-Pa55"}, format="json"
        )
        self.assertEqual(again.status_code, 400)

    def test_invalid_key(self):
        response = self.client.post(
            RESET, {"key": "1-invalid", "password": NEW_PASSWORD}, format="json"
        )
        self.assertEqual(response.status_code, 400)
        self.user.refresh_from_db()
        self.assertFalse(self.user.check_password(NEW_PASSWORD))
