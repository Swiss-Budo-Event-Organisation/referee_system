from datetime import timedelta
from unittest import mock

from django.contrib.auth.models import Group
from django.contrib.auth.models import User
from django.core import mail
from django.core import signing
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.tokens import make_password_token
from accounts.users import free_username
from api.tests.helpers import login_data
from ref_sys.tests.factories import grant
from ref_sys.tests.factories import make_user
from referee.models import Examination
from referee.models import RefereeLicense

PASSWORD = "s3cret-Pa55word"
NEW_PASSWORD = "an0ther-Pa55word"


def new_user(**data):
    return {
        "first_name": "Nina",
        "last_name": "Newbie",
        "email": "nina.newbie@example.com",
        **data,
    }


class InvitationTestCase(APITestCase):
    def setUp(self):
        self.creator = grant(
            make_user("creator", first_name="Carl", last_name="Creator"), "add_user"
        )
        self.client.force_authenticate(self.creator)

    def create(self, **data):
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.post(
                reverse("user-create"), new_user(**data), format="json"
            )

    def invited(self):
        """The user created, and the token from the link in the invitation."""
        response = self.create()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        link = next(
            line for line in mail.outbox[-1].body.splitlines() if "set-password" in line
        )
        return User.objects.get(pk=response.data["id"]), link.split("token=", 1)[1]

    def set_password(self, token, password=NEW_PASSWORD, repeat=None):
        self.client.force_authenticate(None)
        return self.client.post(
            reverse("set-password"),
            {
                "token": token,
                "password": password,
                "password_repeat": repeat or password,
            },
            format="json",
        )

    def log_in(self, username, password=NEW_PASSWORD):
        return self.client.post(
            "/_allauth/app/v1/auth/login",
            login_data(username, password),
            format="json",
        )


class TestCreateUser(InvitationTestCase):
    def test_needs_add_permission(self):
        self.client.force_authenticate(make_user("plain"))
        response = self.create()
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(User.objects.filter(email="nina.newbie@example.com").exists())

    def test_anonymous(self):
        self.client.force_authenticate(None)
        response = self.create()
        self.assertIn(
            response.status_code,
            (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
        )

    def test_name_and_email_are_required(self):
        response = self.client.post(reverse("user-create"), {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(sorted(response.data), ["email", "first_name", "last_name"])

    def test_created_approved_without_password(self):
        response = self.create()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        user = User.objects.get(pk=response.data["id"])
        self.assertEqual(user.username, "nina.newbie")
        self.assertEqual(response.data["username"], "nina.newbie")
        self.assertTrue(user.is_active)
        self.assertFalse(user.has_usable_password())
        account = user.account
        self.assertIsNotNone(account.approved)
        self.assertEqual(account.approved_by, self.creator)
        self.assertFalse(account.is_pending)
        self.assertFalse(account.onboarded)
        self.assertFalse(account.email_confirmed)
        self.assertTrue(hasattr(user, "referee"))

    def test_invitation(self):
        self.create()

        self.assertEqual(len(mail.outbox), 1)
        message = mail.outbox[0]
        self.assertEqual(message.to, ["nina.newbie@example.com"])
        self.assertIn("invited", message.subject)
        self.assertIn("Nina Newbie", message.body)
        self.assertIn("Carl Creator", message.body)
        self.assertIn("Your username is nina.newbie", message.body)
        self.assertIn("http://frontend.test/set-password?token=", message.body)

    def test_given_username(self):
        response = self.create(username="nina")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["username"], "nina")

    def test_taken_username_and_email(self):
        make_user("nina", email="NINA.newbie@example.com")
        response = self.create(username="NINA")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("username", response.data)
        self.assertIn("email", response.data)
        self.assertEqual(len(mail.outbox), 0)

    def test_invalid_username(self):
        response = self.create(username="nina newbie!")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("username", response.data)

    def test_free_username(self):
        make_user("nina.newbie")
        make_user("nina.newbie2")
        self.assertEqual(free_username("Nina.Newbie@example.com"), "Nina.Newbie3")
        self.assertEqual(free_username("o'hara+ref@example.com"), "ohara+ref")
        self.assertEqual(free_username("!!!@example.com"), "user")


class TestCreateWithExaminations(InvitationTestCase):
    def exams(self, *names):
        return [
            {"license": RefereeLicense.objects.get(name=name).pk, "date": "2020-05-01"}
            for name in names
        ]

    def test_approvers_record_any_exam(self):
        self.creator = grant(self.creator, "approve_account")
        self.client.force_authenticate(self.creator)

        response = self.create(examinations=self.exams("Regional", "National A"))

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertNotIn("examinations", response.data)
        exams = Examination.objects.filter(candidate__user_id=response.data["id"])
        self.assertEqual(
            sorted(exam.license.name for exam in exams), ["National A", "Regional"]
        )
        for exam in exams:
            self.assertTrue(exam.passed)
            self.assertIsNone(exam.grade)
            self.assertEqual(str(exam.date), "2020-05-01")

    def test_examiners_record_their_licenses_only(self):
        examiners = Group.objects.create(name="Regional examiners")
        regional = RefereeLicense.objects.get(name="Regional")
        regional.examiners = examiners
        regional.save()
        self.creator.groups.add(examiners)

        response = self.create(examinations=self.exams("Regional", "National A"))

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            response.data["examinations"],
            ["You may not record examinations for National A."],
        )
        # Nothing is created, and nobody is invited.
        self.assertFalse(User.objects.filter(email="nina.newbie@example.com").exists())
        self.assertEqual(len(mail.outbox), 0)

        response = self.create(examinations=self.exams("Regional"))
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_form_offers_the_licenses_one_may_record(self):
        url = reverse("user-create")
        self.assertEqual(self.client.get(url).data, {"examinable_licenses": []})
        regional = RefereeLicense.objects.get(name="Regional")
        regional.examiners = Group.objects.create(name="Regional examiners")
        regional.save()
        self.creator.groups.add(regional.examiners)
        self.assertEqual(
            self.client.get(url).data, {"examinable_licenses": [regional.pk]}
        )
        self.client.force_authenticate(grant(self.creator, "approve_account"))
        self.assertEqual(
            len(self.client.get(url).data["examinable_licenses"]),
            RefereeLicense.objects.count(),
        )
        self.client.force_authenticate(make_user("plain"))
        self.assertEqual(self.client.get(url).status_code, status.HTTP_403_FORBIDDEN)

    def test_others_record_none(self):
        response = self.create(examinations=self.exams("Regional"))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("examinations", response.data)

    def test_incomplete_exam(self):
        self.creator = grant(self.creator, "approve_account")
        self.client.force_authenticate(self.creator)
        response = self.create(examinations=[{"license": 1}])
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(User.objects.filter(email="nina.newbie@example.com").exists())


class TestSetPassword(InvitationTestCase):
    def test_set_password_and_log_in(self):
        user, token = self.invited()

        response = self.set_password(token)

        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["username"], "nina.newbie")
        user.refresh_from_db()
        self.assertTrue(user.check_password(NEW_PASSWORD))
        # The link went to the address, so it is confirmed.
        self.assertTrue(user.account.email_confirmed)
        self.assertEqual(self.log_in("nina.newbie").status_code, status.HTTP_200_OK)

    def test_link_works_once(self):
        _, token = self.invited()
        self.assertEqual(self.set_password(token).status_code, status.HTTP_200_OK)

        response = self.set_password(token, "yet-An0ther-pass")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("token", response.data)
        self.assertEqual(self.log_in("nina.newbie").status_code, status.HTTP_200_OK)

    def test_passwords_must_match_and_be_valid(self):
        _, token = self.invited()
        response = self.set_password(token, repeat="something-else-1")
        self.assertIn("password_repeat", response.data)
        response = self.set_password(token, "nina.newbie")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("password", response.data)

    def test_bad_tokens(self):
        user, _ = self.invited()
        for token in ("", "nonsense", signing.dumps({"user": user.pk}, salt="other")):
            with self.subTest(token=token):
                self.assertEqual(
                    self.set_password(token).status_code,
                    status.HTTP_400_BAD_REQUEST,
                )

    def test_expired(self):
        _, token = self.invited()
        later = signing.time.time() + timedelta(days=15).total_seconds()
        with mock.patch("django.core.signing.time.time", return_value=later):
            response = self.set_password(token)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_changed_email_or_deactivated(self):
        user, token = self.invited()
        user.email = "other@example.com"
        user.save()
        self.assertEqual(
            self.set_password(token).status_code, status.HTTP_400_BAD_REQUEST
        )
        user = make_user("gone", email="gone@example.com", is_active=False)
        self.assertEqual(
            self.set_password(make_password_token(user)).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_onboarding_follows(self):
        user, token = self.invited()
        self.set_password(token)
        self.client.force_authenticate(user)
        response = self.client.get(reverse("user", args=[user.pk]))
        self.assertFalse(response.data["account"]["onboarded"])
        self.assertTrue(response.data["account"]["email_confirmed"])
