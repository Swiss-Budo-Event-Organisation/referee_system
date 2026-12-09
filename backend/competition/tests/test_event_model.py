from datetime import datetime
from datetime import timedelta
from unittest import mock

from django.test import TestCase
from django.utils import timezone

from competition.models import Event
from ref_sys.tests.factories import make_event
from ref_sys.tests.factories import make_location


def local(*args):
    return datetime(*args, tzinfo=timezone.get_current_timezone())


class TestEventModel(TestCase):
    def setUp(self):
        self.location = make_location()

    def test_slug_from_the_name(self):
        event = make_event("Test Event", start=local(2024, 12, 1, 8, 30))
        self.assertEqual(event.slug, "test-event")
        self.assertEqual(str(event), "Test Event")

    def test_same_name_in_the_same_year_gets_a_numbered_slug(self):
        first = make_event("Test Event", local(2024, 12, 1), self.location)
        second = make_event("Test Event", local(2024, 12, 10), self.location)
        self.assertEqual(second.slug, "test-event-1")
        self.assertQuerySetEqual(Event.objects.all(), [first, second], ordered=False)

    def test_same_name_in_another_year_keeps_the_slug(self):
        make_event("Test Event", local(2024, 12, 1), self.location)
        event = make_event("Test Event", local(2025, 12, 1), self.location)
        self.assertEqual(event.slug, "test-event")

    def test_date_of_a_one_day_event(self):
        event = make_event(start=local(2024, 12, 1, 8, 30), location=self.location)
        self.assertEqual(event.date, "01 Dec 2024")

    def test_date_with_an_end(self):
        event = make_event(
            start=local(2024, 12, 10, 9, 32),
            end=local(2024, 12, 11, 18, 32),
            location=self.location,
        )
        self.assertEqual(event.date, "10 Dec 2024 - 11 Dec 2024")

    def test_saving_updates_modified_only(self):
        created = local(2024, 1, 1, 12, 0)
        with mock.patch("django.utils.timezone.now", return_value=created):
            event = make_event(start=local(2024, 12, 1), location=self.location)
        self.assertEqual(event.created, created)
        self.assertEqual(event.modified, created)

        later = created + timedelta(hours=1)
        with mock.patch("django.utils.timezone.now", return_value=later):
            event.info = "Test info"
            event.save()
        event.refresh_from_db()
        self.assertEqual(event.info, "Test info")
        self.assertEqual(event.created, created)
        self.assertEqual(event.modified, later)
