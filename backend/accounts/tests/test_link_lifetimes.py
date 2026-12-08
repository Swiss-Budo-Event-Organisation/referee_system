"""How long the links in the e-mails work (#81)."""

import time
from datetime import datetime
from datetime import timedelta
from unittest import mock

from django.contrib.auth.tokens import default_token_generator
from django.test import TestCase

from accounts import tokens
from ref_sys.tests.factories import make_user

HOUR = 3600


def at(seconds_later):
    """Signed tokens checked that many seconds from now."""
    return mock.patch(
        "django.core.signing.time.time", return_value=time.time() + seconds_later
    )


class TestLinkLifetimes(TestCase):
    def setUp(self):
        self.user = make_user("john", email="john@example.com")

    def test_confirmation_link_works_for_one_hour(self):
        token = tokens.make_token(self.user)
        with at(HOUR - 60):
            self.assertEqual(tokens.check_token(token), self.user)
        with at(HOUR + 60):
            self.assertIsNone(tokens.check_token(token))

    def test_link_to_a_new_address_works_for_one_hour(self):
        self.user.account.pending_email = "new@example.com"
        self.user.account.save()
        url = tokens.email_change_url(self.user)
        token = url.split("token=")[1]
        with at(HOUR - 60):
            self.assertEqual(tokens.check_email_change_token(token), self.user)
        with at(HOUR + 60):
            self.assertIsNone(tokens.check_email_change_token(token))

    def test_password_link_works_for_24_hours(self):
        token = tokens.make_password_token(self.user)
        with at(24 * HOUR - 60):
            self.assertEqual(tokens.check_password_token(token), self.user)
        with at(24 * HOUR + 60):
            self.assertIsNone(tokens.check_password_token(token))

    def test_password_reset_link_works_for_24_hours(self):
        token = default_token_generator.make_token(self.user)
        now = datetime.now()
        generator = default_token_generator
        with mock.patch.object(
            generator, "_now", return_value=now + timedelta(hours=23, minutes=59)
        ):
            self.assertTrue(generator.check_token(self.user, token))
        with mock.patch.object(
            generator, "_now", return_value=now + timedelta(hours=24, minutes=1)
        ):
            self.assertFalse(generator.check_token(self.user, token))
