"""
Middleware and settings behaviour that package upgrades could change silently.
"""

import os

import environ
from django import forms
from django.conf import settings
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APITestCase

from ref_sys.tests.factories import make_user


class TestMiddleware(APITestCase):
    def test_cors_allows_any_origin(self):
        response = self.client.get(
            reverse("license-list"), HTTP_ORIGIN="http://frontend.example"
        )
        # With credentials (the refresh token cookie) the origin is named.
        self.assertEqual(
            response["Access-Control-Allow-Origin"], "http://frontend.example"
        )
        self.assertEqual(response["Access-Control-Allow-Credentials"], "true")

    def test_cors_preflight(self):
        response = self.client.options(
            "/_allauth/app/v1/auth/login",
            HTTP_ORIGIN="http://frontend.example",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
            HTTP_ACCESS_CONTROL_REQUEST_HEADERS="authorization,content-type,"
            "x-session-token",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response["Access-Control-Allow-Origin"], "http://frontend.example"
        )
        self.assertIn("POST", response["Access-Control-Allow-Methods"])
        self.assertIn("authorization", response["Access-Control-Allow-Headers"])
        self.assertIn("x-session-token", response["Access-Control-Allow-Headers"])

    def test_security_headers(self):
        response = self.client.get(reverse("admin:login"))
        self.assertEqual(response["X-Frame-Options"], "DENY")
        self.assertEqual(response["X-Content-Type-Options"], "nosniff")
        self.assertEqual(response["Referrer-Policy"], "same-origin")

    def test_api_returns_json(self):
        user = make_user()
        self.client.force_authenticate(user)
        response = self.client.get(reverse("license-list"))
        self.assertEqual(response["Content-Type"], "application/json")


class TestSettings(TestCase):
    def test_test_settings_are_used(self):
        self.assertEqual(settings.SETTINGS_MODULE, "ref_sys.settings.test")
        # SQLite in memory, unless TEST_DATABASE_URL picks another database
        # (CI runs the tests on Postgres, too). Never the DATABASE_URL of the
        # local containers.
        test_database_url = os.environ.get("TEST_DATABASE_URL", "sqlite://:memory:")
        self.assertEqual(
            settings.DATABASES["default"]["ENGINE"],
            environ.Env.db_url_config(test_database_url)["ENGINE"],
        )
        self.assertEqual(
            settings.EMAIL_BACKEND, "django.core.mail.backends.locmem.EmailBackend"
        )
        self.assertTrue(settings.CELERY_TASK_ALWAYS_EAGER)

    def test_time_zone_and_hashers(self):
        from ref_sys.settings import base

        self.assertEqual(settings.TIME_ZONE, "Europe/Zurich")
        self.assertTrue(settings.USE_TZ)
        self.assertEqual(
            base.PASSWORD_HASHERS[0],
            "django.contrib.auth.hashers.Argon2PasswordHasher",
        )

    def test_date_input_formats(self):
        # Formats come from the en-gb locale; settings.DATE_INPUT_FORMATS is
        # ignored since localisation is always on (Django 5.0+).
        field = forms.DateField()
        for value in ["2024-12-01", "01/12/2024", "01/12/24"]:
            with self.subTest(value=value):
                self.assertEqual(field.clean(value).isoformat(), "2024-12-01")

    def test_jwt_settings(self):
        from allauth.headless import app_settings

        self.assertEqual(app_settings.JWT_ACCESS_TOKEN_EXPIRES_IN, 300)
        self.assertEqual(app_settings.JWT_REFRESH_TOKEN_EXPIRES_IN, 30 * 86400)
        self.assertTrue(app_settings.JWT_STATEFUL_VALIDATION_ENABLED)
        self.assertTrue(app_settings.JWT_ROTATE_REFRESH_TOKEN)
        strategy = type(app_settings.TOKEN_STRATEGY)
        self.assertEqual(strategy.__module__, "accounts.token_strategy")

    def test_mfa_settings(self):
        from allauth.mfa import app_settings

        self.assertEqual(
            sorted(app_settings.SUPPORTED_TYPES),
            ["recovery_codes", "totp", "webauthn"],
        )
        self.assertTrue(app_settings.PASSKEY_LOGIN_ENABLED)
        self.assertFalse(app_settings.PASSKEY_SIGNUP_ENABLED)

    def test_no_social_login(self):
        self.assertNotIn("allauth.socialaccount", settings.INSTALLED_APPS)
