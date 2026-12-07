from datetime import datetime
from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

from competition.invitations import save_invitation
from competition.invitations import send_invitation
from competition.models import Application
from competition.models import Event
from competition.models import InvitedReferee
from competition.tasks import archive_past_events
from competition.tasks import months_before
from ref_sys.tests.factories import make_competition
from ref_sys.tests.factories import make_event
from ref_sys.tests.factories import make_user

Status = Event.Status


class TestMonthsBefore(TestCase):
    def test_same_day_months_earlier(self):
        self.assertEqual(
            months_before(datetime(2026, 12, 7, 3, 20), 6), datetime(2026, 6, 7, 3, 20)
        )
        self.assertEqual(months_before(datetime(2026, 3, 15), 6), datetime(2025, 9, 15))

    def test_last_day_of_a_shorter_month(self):
        self.assertEqual(months_before(datetime(2026, 8, 31), 6), datetime(2026, 2, 28))


class TestArchivePastEvents(TestCase):
    def setUp(self):
        self.invitor = make_user("invitor").referee
        self.referee = make_user("ref").referee

    def event(self, name, ended_days_ago, recorded=True, **kwargs):
        start = timezone.now() - timedelta(days=ended_days_ago + 1)
        event = make_event(name, start=start, end=start + timedelta(days=1), **kwargs)
        competition = make_competition(event, self.invitor, start=start)
        invitation = save_invitation(
            competition,
            [(self.referee, InvitedReferee.Role.HEAD_REFEREE)],
            "Invitation",
        )
        send_invitation(invitation, self.invitor.user, email=False)
        if recorded:
            competition.applications.update(status=Application.Status.PARTICIPATED)
        return event

    def statuses(self):
        return dict(Event.objects.values_list("name", "status"))

    def test_archives_old_events_with_recorded_attendance(self):
        self.event("Old", 200)
        self.event("Hidden", 200, status=Status.HIDDEN)
        self.event("Recent", 150)
        self.event("Open", 200, recorded=False)
        self.event("Deleted", 200, status=Status.DELETED)

        self.assertEqual(archive_past_events(), 2)

        self.assertEqual(
            self.statuses(),
            {
                "Old": Status.ARCHIVED,
                "Hidden": Status.ARCHIVED,
                "Recent": Status.ACTIVE,
                "Open": Status.ACTIVE,
                "Deleted": Status.DELETED,
            },
        )

    def test_counts_from_the_end_of_the_event(self):
        start = timezone.now() - timedelta(days=200)
        make_event("Long", start=start, end=timezone.now() - timedelta(days=100))
        self.assertEqual(archive_past_events(), 0)

    def test_runs_again_without_changes(self):
        self.event("Old", 200)
        archive_past_events()
        self.assertEqual(archive_past_events(), 0)
