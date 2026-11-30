"""The bot protection of registration and login (accounts.guard)."""

import importlib
import time

import altcha
from django.apps import apps
from django.contrib.auth.models import User
from django.core import mail
from django.core.cache import cache
from django.test import RequestFactory
from django.test import SimpleTestCase
from django.test import TestCase
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts import guard
from accounts.guard import FormProblem
from accounts.guard import Purpose
from accounts.models import pending_users
from api.tests.helpers import guard_fields
from api.tests.helpers import login_data
from api.tests.helpers import make_user
from api.tests.helpers import solved_challenge

LOGIN = "/_allauth/app/v1/auth/login"
PASSWORD = "s3cret-Pa55word"


class TestFormToken(SimpleTestCase):
    def check(self, **data):
        return guard.check_form(data, Purpose.LOGIN)

    def token(self, seconds_ago=60, purpose=Purpose.LOGIN):
        return guard.make_form_token(purpose, issued=time.time() - seconds_ago)

    def test_valid(self):
        self.assertIsNone(self.check(form_token=self.token(), website=""))

    def test_honeypot(self):
        problem = self.check(form_token=self.token(), website="http://spam.example")
        self.assertEqual(problem, FormProblem.HONEYPOT)

    def test_missing_or_forged(self):
        for token in (None, "", "forged", 42):
            with self.subTest(token=token):
                self.assertEqual(self.check(form_token=token), FormProblem.MISSING)

    def test_other_form(self):
        token = self.token(purpose=Purpose.REGISTER)
        self.assertEqual(self.check(form_token=token), FormProblem.MISSING)

    def test_too_fast(self):
        self.assertEqual(
            self.check(form_token=self.token(seconds_ago=0)), FormProblem.TOO_FAST
        )

    @override_settings(FORM_GUARD_MAX_AGE=600)
    def test_expired(self):
        token = self.token(seconds_ago=601)
        self.assertEqual(self.check(form_token=token), FormProblem.EXPIRED)


class TestChallenge(SimpleTestCase):
    def setUp(self):
        cache.clear()

    def test_solved_once(self):
        payload = solved_challenge()
        self.assertTrue(guard.verify_challenge(payload))
        self.assertFalse(guard.verify_challenge(payload))

    def test_without_consuming(self):
        payload = solved_challenge()
        self.assertTrue(guard.verify_challenge(payload, consume=False))
        self.assertTrue(guard.verify_challenge(payload, consume=False))
        self.assertTrue(guard.use_challenge(payload))
        self.assertFalse(guard.verify_challenge(payload, consume=False))

    def test_wrong_solution(self):
        challenge = altcha.Challenge.from_dict(guard.new_challenge())
        wrong = altcha.Solution(counter=0, derived_key="00" * 32)
        payload = altcha.Payload(challenge, wrong).to_base64()
        self.assertFalse(guard.verify_challenge(payload))

    def test_challenge_of_someone_else(self):
        """Signed with another key."""
        challenge = altcha.create_challenge(
            algorithm="PBKDF2/SHA-256", cost=1, hmac_secret="someone else"
        )
        solution = altcha.solve_challenge(challenge)
        payload = altcha.Payload(challenge, solution).to_base64()
        self.assertFalse(guard.verify_challenge(payload))

    def test_garbage(self):
        for payload in (None, "", "garbage", 42, "x" * 5000):
            with self.subTest(payload=payload):
                self.assertFalse(guard.verify_challenge(payload))


class TestLoginFailures(SimpleTestCase):
    def setUp(self):
        cache.clear()
        self.factory = RequestFactory()

    def request(self, ip="10.0.0.1"):
        return self.factory.post(LOGIN, REMOTE_ADDR=ip)

    def fail(self, times, username="john", ip="10.0.0.1"):
        for _ in range(times):
            guard.record_login_failure(self.request(ip), username)

    def test_after_three_failures_for_a_username(self):
        self.fail(2, ip="10.0.0.1")
        self.assertFalse(guard.login_needs_challenge(self.request("10.0.0.2"), "john"))
        self.fail(1, ip="10.0.0.3")
        self.assertTrue(guard.login_needs_challenge(self.request("10.0.0.2"), "JOHN"))
        self.assertFalse(guard.login_needs_challenge(self.request("10.0.0.2"), "jane"))

    def test_after_three_failures_from_an_address(self):
        for username in ("a", "b", "c"):
            self.fail(1, username)
        self.assertTrue(guard.login_needs_challenge(self.request(), "d"))
        self.assertFalse(guard.login_needs_challenge(self.request("10.0.0.9"), "d"))

    def test_success_clears_only_the_username(self):
        self.fail(3)
        guard.clear_username_failures(self.request("10.0.0.2"), "john")
        self.assertFalse(guard.login_needs_challenge(self.request("10.0.0.2"), "john"))
        self.assertTrue(guard.login_needs_challenge(self.request(), "john"))


class TestRegistrationGuard(APITestCase):
    def setUp(self):
        cache.clear()

    def register(self, **fields):
        data = {
            "username": "newbie",
            "email": "newbie@example.com",
            "first_name": "Nina",
            "last_name": "Newbie",
            "password": PASSWORD,
            "password_repeat": PASSWORD,
            **guard_fields(Purpose.REGISTER),
            **fields,
        }
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.post(reverse("user-register"), data, format="json")

    def test_form_guard_endpoint(self):
        response = self.client.get(reverse("form-guard"), {"purpose": "register"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        problem = guard.check_form({"form_token": response.data["token"]}, "register")
        self.assertEqual(problem, FormProblem.TOO_FAST)

        response = self.client.get(reverse("form-guard"), {"purpose": "other"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_challenge_endpoint(self):
        response = self.client.get(reverse("challenge"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["parameters"]["algorithm"], "PBKDF2/SHA-256")
        self.assertTrue(response.data["signature"])

    def test_honeypot_pretends_success(self):
        response = self.register(website="http://spam.example")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertFalse(User.objects.filter(username="newbie").exists())
        self.assertEqual(mail.outbox, [])

    def test_needs_a_form_token(self):
        response = self.register(form_token="")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["code"], "form_expired")
        self.assertIn("expired", response.data["detail"])
        self.assertFalse(User.objects.filter(username="newbie").exists())

    def test_too_fast(self):
        response = self.register(form_token=guard.make_form_token(Purpose.REGISTER))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["code"], "form_too_fast")
        self.assertFalse(User.objects.filter(username="newbie").exists())

    def test_needs_a_solved_challenge(self):
        for payload in ("", "garbage"):
            with self.subTest(payload=payload):
                response = self.register(altcha=payload)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(response.data["code"], "challenge_unsolved")
                self.assertIn("automatic check", response.data["detail"])
        self.assertFalse(User.objects.filter(username="newbie").exists())

    def test_challenge_counts_once(self):
        payload = solved_challenge()
        self.assertEqual(self.register(altcha=payload).status_code, 201)
        response = self.register(
            altcha=payload, username="other", email="other@example.com"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["code"], "challenge_unsolved")
        self.assertFalse(User.objects.filter(username="other").exists())

    def test_corrected_form_reuses_the_challenge(self):
        payload = solved_challenge()
        response = self.register(altcha=payload, password_repeat="typo-Pa55word")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.register(altcha=payload).status_code, 201)


class TestLoginGuard(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = make_user("john", PASSWORD)

    def login(self, password=PASSWORD, ip="127.0.0.1", **extra):
        return self.client.post(
            LOGIN, login_data("john", password, **extra), format="json", REMOTE_ADDR=ip
        )

    def test_login(self):
        response = self.login()
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.json())
        self.assertIn("access_token", response.json()["meta"])

    def test_needs_a_form_token(self):
        response = self.login(form_token="")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.json()["errors"][0]["code"], "form_expired")

    def test_honeypot_is_a_wrong_password(self):
        response = self.login(website="http://spam.example")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertNotIn("access_token", response.json().get("meta", {}))

    def test_too_fast(self):
        response = self.login(form_token=guard.make_form_token(Purpose.LOGIN))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertNotIn("access_token", response.json().get("meta", {}))

    def test_challenge_after_three_failures(self):
        for attempt in range(1, 4):
            response = self.login(password="wrong")
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
            meta = response.json().get("meta", {})
            self.assertEqual(meta.get("challenge_required", False), attempt == 3)

        response = self.login()
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.json()["errors"][0]["code"], "challenge_required")

        response = self.login(altcha=solved_challenge())
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.json())

    def test_success_resets_the_username_but_not_the_address(self):
        self.login(password="wrong", ip="10.0.0.1")
        self.login(password="wrong", ip="10.0.0.1")
        self.assertEqual(self.login(ip="10.0.0.2").status_code, status.HTTP_200_OK)

        self.client = self.client_class()
        meta = self.login(password="wrong", ip="10.0.0.3").json().get("meta", {})
        self.assertNotIn("challenge_required", meta)
        meta = self.login(password="wrong", ip="10.0.0.1").json().get("meta", {})
        self.assertTrue(meta["challenge_required"])

    def test_second_factor_still_works(self):
        """A 401 asks for the second factor: the password was right."""
        from allauth.mfa.totp.internal.auth import TOTP

        TOTP.activate(self.user, "JBSWY3DPEHPK3PXP")
        response = self.login()
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.json()["data"]["flows"][-1]["id"], "mfa_authenticate")


class TestMigration(TestCase):
    def test_waiting_registrations_stay_waiting(self):
        migration = importlib.import_module(
            "accounts.migrations.0005_confirm_waiting_registrations"
        )
        waiting = User.objects.create_user(
            "waiting", email="waiting@example.com", is_active=False
        )
        member = make_user("member", email="member@example.com")
        self.assertEqual(list(pending_users()), [])

        migration.confirm_waiting(apps, None)

        self.assertEqual(list(pending_users()), [waiting])
        member.account.refresh_from_db()
        self.assertEqual(member.account.confirmed_email, "")
