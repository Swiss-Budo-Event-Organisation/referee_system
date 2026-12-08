from datetime import date

from django.contrib.auth.models import User
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from helper.models import Address
from ref_sys.tests.factories import grant
from ref_sys.tests.factories import make_competition
from ref_sys.tests.factories import make_event
from ref_sys.tests.factories import make_user
from referee.models import Referee


class ManageUsersTestCase(APITestCase):
    def setUp(self):
        self.manager = make_user("manager", first_name="Mia", last_name="Manager")
        self.other = make_user(
            "jane", first_name="Jane", last_name="Roe", email="jane@example.com"
        )
        referee = self.other.referee
        referee.phone = "031 000 00 00"
        referee.save()

    def log_in(self, *codenames):
        self.manager = grant(self.manager, *codenames)
        self.client.force_authenticate(self.manager)

    def url(self, user=None):
        return reverse("user-manage", args=[(user or self.other).pk])

    def profile(self, user):
        response = self.client.get(reverse("profile-detail", args=[user.pk]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return response.data


class TestProfileFlags(ManageUsersTestCase):
    def test_without_permissions(self):
        self.log_in()
        data = self.profile(self.other)
        self.assertFalse(data["can_change"])
        self.assertFalse(data["can_delete"])

    def test_with_permissions(self):
        self.log_in("change_user", "delete_user")
        data = self.profile(self.other)
        self.assertTrue(data["can_change"])
        # Only staff members delete other users (#74).
        self.assertFalse(data["can_delete"])
        self.assertFalse(data["can_set_active"])

    def test_staff(self):
        self.manager.is_staff = True
        self.manager.save()
        self.log_in()
        data = self.profile(self.other)
        self.assertTrue(data["can_delete"])
        self.assertTrue(data["can_set_active"])
        self.assertTrue(data["is_active"])
        # Nobody deletes or deactivates their own account from the list.
        own = self.profile(self.manager)
        self.assertFalse(own["can_delete"])
        self.assertFalse(own["can_set_active"])

    def test_superusers_only_by_superusers(self):
        self.log_in("change_user", "delete_user")
        self.manager.is_staff = True
        self.manager.save()
        root = User.objects.create_superuser("root", password="s3cret-Pa55word")
        self.manager = User.objects.get(pk=self.manager.pk)
        self.client.force_authenticate(self.manager)
        data = self.profile(root)
        self.assertFalse(data["can_change"])
        self.assertFalse(data["can_delete"])
        self.client.force_authenticate(root)
        data = self.profile(self.other)
        self.assertTrue(data["can_change"])
        self.assertTrue(data["can_delete"])


class TestEditUser(ManageUsersTestCase):
    def test_needs_change_permission(self):
        self.log_in("delete_user")
        self.assertEqual(
            self.client.get(self.url()).status_code, status.HTTP_403_FORBIDDEN
        )
        response = self.client.patch(self.url(), {"first_name": "X"})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.other.refresh_from_db()
        self.assertEqual(self.other.first_name, "Jane")

    def test_anonymous(self):
        response = self.client.get(self.url())
        self.assertIn(
            response.status_code,
            (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
        )

    def test_shows_details_even_if_not_shared(self):
        self.log_in("change_user")
        response = self.client.get(self.url())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["phone"], "031 000 00 00")
        self.assertEqual(response.data["email"], "jane@example.com")
        for field in ("iban", "password", "permissions", "is_staff"):
            self.assertNotIn(field, response.data)

    def test_edit(self):
        self.log_in("change_user")
        response = self.client.patch(
            self.url(),
            {
                "first_name": "Janet",
                "username": "janet",
                "email": "janet@example.com",
                "mobile": "079 111 11 11",
                "dob": "1990-02-03",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.other.refresh_from_db()
        self.other.referee.refresh_from_db()
        self.assertEqual(self.other.first_name, "Janet")
        self.assertEqual(self.other.username, "janet")
        self.assertEqual(self.other.email, "janet@example.com")
        self.assertEqual(self.other.referee.mobile, "079 111 11 11")
        self.assertEqual(self.other.referee.dob, date(1990, 2, 3))
        # What was not sent stays.
        self.assertEqual(self.other.referee.phone, "031 000 00 00")

    def test_taken_email_and_username(self):
        self.log_in("change_user")
        self.manager.email = "mia@example.com"
        self.manager.save()
        response = self.client.patch(
            self.url(), {"email": "MIA@example.com", "username": "manager"}
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", response.data)
        self.assertIn("username", response.data)

    def test_superuser_only_by_superuser(self):
        self.log_in("change_user")
        root = User.objects.create_superuser("root", password="s3cret-Pa55word")
        response = self.client.patch(self.url(root), {"first_name": "X"})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_registrations_are_not_managed_here(self):
        self.log_in("change_user")
        self.other.is_active = False
        self.other.save()
        self.other.account.approved = None
        self.other.account.save()
        response = self.client.get(self.url())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_deactivated_users_are_managed_here(self):
        self.log_in("change_user")
        self.other.is_active = False
        self.other.save()
        response = self.client.get(self.url())
        self.assertEqual(response.status_code, status.HTTP_200_OK)


class TestDeleteUser(ManageUsersTestCase):
    """Deleting only marks the account deleted (#74), see test_account_deletion."""

    def setUp(self):
        super().setUp()
        self.manager.is_staff = True
        self.manager.save()

    def delete(self, user=None, confirm="Jane Roe", **data):
        return self.client.delete(
            self.url(user), {"confirm": confirm, **data}, format="json"
        )

    def test_needs_staff(self):
        self.manager.is_staff = False
        self.manager.save()
        self.log_in("delete_user")
        response = self.delete()
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.other.account.refresh_from_db()
        self.assertFalse(self.other.account.deleted)

    def test_delete(self):
        self.log_in()
        referee = self.other.referee
        referee.address = Address.objects.create(street="Home Street", city="Thun")
        referee.save()

        response = self.delete()

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.other.refresh_from_db()
        self.assertTrue(self.other.account.deleted)
        self.assertIsNotNone(self.other.account.deleted_at)
        self.assertFalse(self.other.is_active)
        # Nothing is removed until the account is anonymised a year later.
        self.assertEqual(self.other.first_name, "Jane")
        self.assertIsNotNone(Referee.objects.get(user=self.other).address)

    def test_needs_the_name(self):
        self.log_in()
        for confirm in ["", "jane", "Jane"]:
            response = self.delete(confirm=confirm)
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn("Jane Roe", str(response.data["confirm"]))
        self.other.account.refresh_from_db()
        self.assertFalse(self.other.account.deleted)

    def test_not_oneself(self):
        self.log_in()
        response = self.delete(self.manager, confirm="Mia Manager")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("own account", str(response.data["detail"]))
        self.manager.account.refresh_from_db()
        self.assertFalse(self.manager.account.deleted)

    def test_invitor_cannot_be_deleted(self):
        self.log_in()
        make_competition(make_event("Swiss Open"), self.other.referee)

        response = self.delete()

        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertIn("Swiss Open", str(response.data["detail"]))
        self.other.account.refresh_from_db()
        self.assertFalse(self.other.account.deleted)

    def test_invitor_of_archived_events_can_be_deleted(self):
        self.log_in()
        event = make_event("Swiss Open")
        make_competition(event, self.other.referee)
        event.status = event.Status.ARCHIVED
        event.save()

        response = self.delete()

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

    def test_invitor_conflict_is_translated(self):
        self.log_in()
        make_competition(make_event("Swiss Open"), self.other.referee)

        response = self.client.delete(
            self.url(),
            {"confirm": "Jane Roe"},
            format="json",
            HTTP_ACCEPT_LANGUAGE="de",
        )

        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        detail = str(response.data["detail"])
        self.assertIn("einladende Person dieser Wettkämpfe", detail)
        self.assertIn("Swiss Open", detail)
