"""
The deploy checks of accounts.checks, in process. test_settings_modules runs
`check --deploy` against the real settings modules.
"""

from django.conf import settings
from django.test import SimpleTestCase
from django.test import override_settings

from accounts.checks import check_authentication_settings

SECURE = {
    "MFA_WEBAUTHN_ALLOW_INSECURE_ORIGIN": False,
    "MFA_TOTP_INSECURE_BYPASS_CODE": None,
    "MFA_WEBAUTHN_RP_ID": "ref.example.com",
    "MFA_ENCRYPTION_KEYS": ["key"],
    "ALTCHA_HMAC_KEY": "altcha-key",
    "ALLAUTH_TRUSTED_PROXY_COUNT": 1,
    "REFRESH_TOKEN_COOKIE_SECURE": True,
    "HEADLESS_JWT_ALGORITHM": "RS256",
}


def check(**overrides):
    with override_settings(**{**SECURE, **overrides}):
        return check_authentication_settings(None)


class TestAuthenticationChecks(SimpleTestCase):
    def test_production_settings_pass(self):
        self.assertEqual(check(), [])

    def test_each_insecure_setting_is_reported(self):
        cases = [
            ({"MFA_WEBAUTHN_ALLOW_INSECURE_ORIGIN": True}, "accounts.E001"),
            ({"MFA_TOTP_INSECURE_BYPASS_CODE": "123456"}, "accounts.E002"),
            ({"MFA_WEBAUTHN_RP_ID": ""}, "accounts.E003"),
            ({"MFA_ENCRYPTION_KEYS": []}, "accounts.E004"),
            ({"HEADLESS_JWT_ALGORITHM": "HS256"}, "accounts.E005"),
            ({"ALTCHA_HMAC_KEY": ""}, "accounts.E006"),
            ({"REFRESH_TOKEN_COOKIE_SECURE": False}, "accounts.E007"),
            ({"ALLAUTH_TRUSTED_PROXY_COUNT": 0}, "accounts.W001"),
        ]
        for overrides, expected in cases:
            with self.subTest(expected):
                self.assertEqual([e.id for e in check(**overrides)], [expected])

    def test_only_the_proxy_count_is_a_warning(self):
        problems = check(
            ALLAUTH_TRUSTED_PROXY_COUNT=0, REFRESH_TOKEN_COOKIE_SECURE=False
        )
        self.assertEqual(
            {e.id: e.is_serious() for e in problems},
            {"accounts.W001": False, "accounts.E007": True},
        )

    def test_missing_settings_count_as_insecure(self):
        with override_settings(**SECURE):
            for name in SECURE:
                delattr(settings, name)
            ids = {e.id for e in check_authentication_settings(None)}
        # Without the switches for development the first two stay off.
        self.assertEqual(
            ids,
            {"accounts.E003", "accounts.E004", "accounts.E005"}
            | {"accounts.E006", "accounts.E007", "accounts.W001"},
        )
