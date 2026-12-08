"""
Every way to log in asks a user with an authenticator app for a code, and
applies the same bot protection and rate limits (see accounts.login_guard
and ref_sys.urls).
"""

import time
from datetime import timedelta
from unittest import mock

from allauth.mfa.totp.internal import auth as totp_auth
from django.contrib.sessions.models import Session
from django.core.cache import cache
from django.test import TestCase
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status

from api.tests.helpers import admin_login_data
from api.tests.helpers import login_data
from ref_sys.tests.factories import make_user

PASSWORD = "s3cret-Pa55word"
APP = "/_allauth/app/v1"


def totp_code(secret: str) -> str:
    counter = int(time.time()) // 30
    return totp_auth.format_hotp_value(totp_auth.hotp_value(secret, counter))


# A new 30-second period may start between making a code and checking it.
@override_settings(MFA_TOTP_TOLERANCE=1)
class TestPasswordOnlyIsNotEnough(TestCase):
    """A staff user with TOTP gets nowhere with the password alone."""

    def setUp(self):
        # Rate limits, failed logins and used codes are kept in the cache.
        cache.clear()
        self.user = make_user("staff", PASSWORD, is_staff=True, is_superuser=True)
        self.secret = totp_auth.generate_totp_secret()
        totp_auth.TOTP.activate(self.user, self.secret)

    def assertNoAdmin(self):
        response = self.client.get(reverse("admin:index"))
        self.assertEqual(response.status_code, status.HTTP_302_FOUND)
        self.assertIn("/login/", response["Location"])

    def test_admin_sends_to_allauths_login(self):
        response = self.client.get(reverse("admin:index"), follow=True)
        self.assertEqual(
            response.redirect_chain[-1][0].split("?")[0], "/admin/sign-in/"
        )
        self.assertContains(response, 'name="form_token"')

    def test_admins_own_login_does_not_log_in(self):
        response = self.client.post(
            reverse("admin:login"),
            {"username": "staff", "password": PASSWORD, "next": "/admin/"},
        )
        self.assertEqual(response.status_code, status.HTTP_302_FOUND)
        self.assertTrue(response["Location"].startswith(reverse("account_login")))
        self.assertNoAdmin()

    def test_admin_login_asks_for_the_code(self):
        response = self.client.post(
            reverse("account_login"), admin_login_data("staff", next="/admin/")
        )
        self.assertRedirects(
            response, reverse("mfa_authenticate"), fetch_redirect_response=False
        )
        self.assertNoAdmin()

    def test_admin_login_with_a_wrong_code_fails(self):
        self.client.post(reverse("account_login"), admin_login_data("staff"))
        response = self.client.post(reverse("mfa_authenticate"), {"code": "000000"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNoAdmin()

    def test_admin_login_with_the_code(self):
        self.client.post(
            reverse("account_login"), admin_login_data("staff", next="/admin/")
        )
        response = self.client.post(
            reverse("mfa_authenticate"), {"code": totp_code(self.secret)}
        )
        self.assertRedirects(response, "/admin/")
        response = self.client.get(reverse("admin:index"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_browsable_api_login_is_gone(self):
        response = self.client.post(
            "/api/auth/login/", {"username": "staff", "password": PASSWORD}
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertNoAdmin()

    def test_app_login_asks_for_the_code_and_opens_no_admin(self):
        response = self.client.post(
            f"{APP}/auth/login", login_data("staff"), content_type="application/json"
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertNotIn("access_token", response.json()["meta"])
        self.assertNoAdmin()


class TestAdminLoginGuard(TestCase):
    """The admin's login has the bot protection and rate limits of the app's."""

    def setUp(self):
        cache.clear()
        make_user("staff", PASSWORD, is_staff=True)

    def login(self, **data):
        return self.client.post(
            reverse("account_login"), {**admin_login_data("staff"), **data}
        )

    def assertLoggedIn(self, logged_in=True):
        response = self.client.get(reverse("admin:index"))
        self.assertEqual(response.status_code == status.HTTP_200_OK, logged_in)

    def test_password_logs_in_without_a_factor(self):
        response = self.login()
        self.assertEqual(response.status_code, status.HTTP_302_FOUND)
        self.assertLoggedIn()

    def test_needs_a_form_token(self):
        response = self.login(form_token="")
        self.assertContains(response, "This form has expired")
        self.assertLoggedIn(False)

    def test_page_shows_a_new_token_after_an_error(self):
        response = self.login(form_token="")
        self.assertContains(response, 'name="form_token"')
        self.assertNotContains(response, 'name="form_token" value=""')

    def test_rejects_a_filled_honeypot(self):
        response = self.login(website="https://spam.example.com")
        self.assertContains(response, "are not correct")
        self.assertLoggedIn(False)

    @override_settings(LOGIN_CHALLENGE_AFTER=2)
    def test_too_many_failures_lock_the_password_login(self):
        self.login(password="wrong")
        self.login(password="wrong")
        response = self.login()
        self.assertContains(response, "Too many failed attempts")
        self.assertLoggedIn(False)

    def test_failures_count_for_the_app_login_too(self):
        # One counter for both logins: failures at the admin make the app
        # ask for a challenge.
        with self.settings(LOGIN_CHALLENGE_AFTER=2):
            self.login(password="wrong")
            self.login(password="wrong")
            response = self.client.post(
                f"{APP}/auth/login",
                login_data("staff"),
                content_type="application/json",
            )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(response.json()["meta"]["challenge_required"])

    @override_settings(ACCOUNT_RATE_LIMITS={"login": "1/m/ip"})
    def test_allauths_rate_limit_applies(self):
        self.login(password="wrong")
        response = self.login()
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertLoggedIn(False)


class TestAdminLoginLifetime(TestCase):
    """The admin's login ends after 24 hours; app logins last longer."""

    def setUp(self):
        cache.clear()
        make_user("staff", PASSWORD, is_staff=True, is_superuser=True)

    def test_admin_login_lasts_24_hours(self):
        self.client.post(reverse("account_login"), admin_login_data("staff"))
        self.assertEqual(
            self.client.get(reverse("admin:index")).status_code, status.HTTP_200_OK
        )
        session = Session.objects.get()
        lifetime = (session.expire_date - timezone.now()).total_seconds()
        self.assertAlmostEqual(lifetime, 24 * 60 * 60, delta=5)

        later = timezone.now() + timedelta(hours=25)
        with mock.patch("django.utils.timezone.now", return_value=later):
            response = self.client.get(reverse("admin:index"))
        self.assertEqual(response.status_code, status.HTTP_302_FOUND)
