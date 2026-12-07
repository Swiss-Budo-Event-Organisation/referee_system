from allauth.mfa.models import Authenticator
from django.contrib.auth.models import User
from django.core import mail
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.tokens import make_password_token
from ref_sys.tests.factories import grant
from ref_sys.tests.factories import make_user

NEW_PASSWORD = "an0ther-Pa55word"


def add_factors(user):
    Authenticator.objects.create(user=user, type=Authenticator.Type.TOTP, data={})
    Authenticator.objects.create(
        user=user, type=Authenticator.Type.RECOVERY_CODES, data={}
    )
    for _ in range(2):
        Authenticator.objects.create(
            user=user, type=Authenticator.Type.WEBAUTHN, data={}
        )


class SecurityTestCase(APITestCase):
    def setUp(self):
        self.staff = grant(
            make_user("staff", first_name="Sam", last_name="Staff", is_staff=True),
            "change_user",
        )
        self.other = make_user(
            "jane", first_name="Jane", last_name="Roe", email="jane@example.com"
        )
        self.client.force_authenticate(self.staff)

    def remove(self, user=None):
        return self.client.post(
            reverse("user-remove-factors", args=[(user or self.other).pk])
        )

    def send_link(self, user=None):
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.post(
                reverse("user-password-link", args=[(user or self.other).pk])
            )

    def link_token(self):
        link = next(
            line for line in mail.outbox[-1].body.splitlines() if "set-password" in line
        )
        return link.split("token=", 1)[1]

    def set_password(self, token):
        self.client.force_authenticate(None)
        return self.client.post(
            reverse("set-password"),
            {"token": token, "password": NEW_PASSWORD, "password_repeat": NEW_PASSWORD},
            format="json",
        )


class TestSecuritySummary(SecurityTestCase):
    def manage(self):
        response = self.client.get(reverse("user-manage", args=[self.other.pk]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return response.data

    def test_staff_see_the_second_factors(self):
        self.assertEqual(
            self.manage()["security"],
            {"totp": False, "recovery_codes": False, "passkeys": 0},
        )
        add_factors(self.other)
        self.assertEqual(
            self.manage()["security"],
            {"totp": True, "recovery_codes": True, "passkeys": 2},
        )

    def test_others_do_not(self):
        manager = grant(make_user("manager"), "change_user")
        self.client.force_authenticate(manager)
        self.assertIsNone(self.manage()["security"])


class TestRemoveSecondFactors(SecurityTestCase):
    def test_removes_all(self):
        add_factors(self.other)
        kept = make_user("kept")
        add_factors(kept)
        response = self.remove()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["removed"], 4)
        self.assertFalse(Authenticator.objects.filter(user=self.other).exists())
        self.assertEqual(Authenticator.objects.filter(user=kept).count(), 4)

    def test_nothing_to_remove(self):
        response = self.remove()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["removed"], 0)

    def test_only_staff(self):
        add_factors(self.other)
        manager = grant(
            make_user("manager"), "change_user", "delete_user", "approve_account"
        )
        self.client.force_authenticate(manager)
        self.assertEqual(self.remove().status_code, status.HTTP_403_FORBIDDEN)
        self.client.force_authenticate(None)
        self.assertEqual(self.remove().status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(Authenticator.objects.filter(user=self.other).count(), 4)

    def test_not_oneself_nor_superusers(self):
        add_factors(self.staff)
        response = self.remove(self.staff)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("account settings", str(response.data["detail"]))
        boss = User.objects.create_superuser("boss", "boss@example.com", "x")
        self.assertEqual(self.remove(boss).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(Authenticator.objects.filter(user=self.staff).count(), 4)

    def test_superusers_may_reset_superusers(self):
        root = User.objects.create_superuser("root", "root@example.com", "x")
        boss = User.objects.create_superuser("boss", "boss@example.com", "x")
        add_factors(boss)
        self.client.force_authenticate(root)
        self.assertEqual(self.remove(boss).status_code, status.HTTP_200_OK)


class TestPasswordLink(SecurityTestCase):
    def test_sends_a_link(self):
        response = self.send_link()
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["jane@example.com"])
        self.assertIn("Sam Staff", mail.outbox[0].body)
        self.assertIn("jane", mail.outbox[0].body)

        response = self.set_password(self.link_token())
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertTrue(response.data["onboarded"])
        self.other.refresh_from_db()
        self.assertTrue(self.other.check_password(NEW_PASSWORD))

    def test_a_new_link_replaces_the_old(self):
        self.send_link()
        old = self.link_token()
        self.send_link()
        new = self.link_token()
        self.assertEqual(self.set_password(old).status_code, 400)
        self.assertEqual(self.set_password(new).status_code, 200)
        # Each link works once.
        self.assertEqual(self.set_password(new).status_code, 400)

    def test_a_link_replaces_the_invitation(self):
        invitation = make_password_token(self.other)
        self.send_link()
        self.assertEqual(self.set_password(invitation).status_code, 400)

    def test_password_unchanged_until_set(self):
        self.other.set_password("old-Pa55word")
        self.other.save()
        self.send_link()
        self.other.refresh_from_db()
        self.assertTrue(self.other.check_password("old-Pa55word"))

    def test_needs_an_address(self):
        self.other.email = ""
        self.other.save()
        response = self.send_link()
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(mail.outbox, [])

    def test_only_staff_and_not_oneself(self):
        manager = grant(make_user("manager"), "change_user")
        self.client.force_authenticate(manager)
        self.assertEqual(self.send_link().status_code, status.HTTP_403_FORBIDDEN)
        self.client.force_authenticate(self.staff)
        self.assertEqual(
            self.send_link(self.staff).status_code, status.HTTP_403_FORBIDDEN
        )
        self.assertEqual(mail.outbox, [])
