"""
Deleted events (#74): when they were deleted is recorded, and superusers
restore them in the Django admin, like deleted accounts.
"""

from django.contrib.auth.models import User
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from competition.models import Event
from ref_sys.tests.factories import grant
from ref_sys.tests.factories import make_event
from ref_sys.tests.factories import make_user

Status = Event.Status


class TestDeletedAt(TestCase):
    def setUp(self):
        self.event = make_event()

    def test_set_and_cleared_with_the_status(self):
        self.assertIsNone(self.event.deleted_at)
        self.event.mark_deleted()
        self.event.refresh_from_db()
        self.assertIsNotNone(self.event.deleted_at)
        self.event.restore()
        self.event.refresh_from_db()
        self.assertEqual(self.event.status, Status.ACTIVE)
        self.assertIsNone(self.event.deleted_at)

    def test_kept_while_the_event_stays_deleted(self):
        self.event.mark_deleted()
        deleted_at = Event.objects.get(pk=self.event.pk).deleted_at
        self.event.name = "Renamed"
        self.event.save()
        self.event.refresh_from_db()
        self.assertEqual(self.event.deleted_at, deleted_at)

    def test_status_change_in_the_api(self):
        user = User.objects.create_superuser("root", "root@example.com", "x")
        client = APIClient()
        client.force_authenticate(user)
        url = reverse("event-status", args=[self.event.pk])
        response = client.patch(url, {"status": Status.DELETED}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.event.refresh_from_db()
        self.assertIsNotNone(self.event.deleted_at)
        client.patch(url, {"status": Status.ACTIVE}, format="json")
        self.event.refresh_from_db()
        self.assertIsNone(self.event.deleted_at)


class TestRestoreInAdmin(TestCase):
    def setUp(self):
        self.event = make_event()
        self.other = make_event("Other")
        self.superuser = User.objects.create_superuser(
            "root", "root@example.com", "s3cret-Pa55word"
        )

    def act(self, action, *events):
        return self.client.post(
            reverse("admin:competition_event_changelist"),
            {"action": action, "_selected_action": [event.pk for event in events]},
            follow=True,
        )

    def test_mark_deleted_records_when(self):
        self.client.force_login(self.superuser)
        self.act("mark_deleted", self.event)
        self.event.refresh_from_db()
        self.assertEqual(self.event.status, Status.DELETED)
        self.assertIsNotNone(self.event.deleted_at)

    def test_superuser_restores(self):
        self.event.mark_deleted()
        self.client.force_login(self.superuser)
        response = self.act("restore", self.event, self.other)
        self.assertContains(response, "1 event was restored.")
        self.event.refresh_from_db()
        self.assertEqual(self.event.status, Status.ACTIVE)
        self.assertIsNone(self.event.deleted_at)

    def test_only_superusers_restore(self):
        self.event.mark_deleted()
        staff = make_user("staff", is_staff=True)
        staff = grant(staff, "view_event", "change_event", "delete_event")
        self.client.force_login(staff)
        response = self.client.get(reverse("admin:competition_event_changelist"))
        self.assertEqual(response.status_code, 200)
        self.assertNotContains(response, 'value="restore"')
        self.act("restore", self.event)
        self.event.refresh_from_db()
        self.assertEqual(self.event.status, Status.DELETED)
