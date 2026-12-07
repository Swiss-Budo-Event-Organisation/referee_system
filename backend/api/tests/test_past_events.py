from datetime import timedelta

from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from competition.invitations import save_invitation
from competition.invitations import send_invitation
from competition.models import Application
from competition.models import CompetitionCategory
from competition.models import InvitedReferee
from ref_sys.tests.factories import make_competition
from ref_sys.tests.factories import make_event
from ref_sys.tests.factories import make_location
from ref_sys.tests.factories import make_user

Status = Application.Status
Role = InvitedReferee.Role
URL = reverse("event-list-past")


class PastEventsTestCase(APITestCase):
    """
    Two past events and a future one. Hanna is the head referee of the
    Swiss Open, whose attendance is open; Ben of the Cup, whose attendance
    is confirmed; Cleo of the second day of the Swiss Open, which is open
    too.
    """

    def setUp(self):
        now = timezone.now()
        self.invitor = make_user("invitor").referee
        self.hanna = make_user("hanna", first_name="Hanna", last_name="Head").referee
        self.ben = make_user("ben").referee
        self.cleo = make_user("cleo", first_name="Cleo").referee
        self.anna = make_user("anna").referee
        self.staff = make_user("staff", is_staff=True)

        start = now - timedelta(days=2)
        self.open = make_event(
            "Swiss Open", start=start, end=start + timedelta(days=1), info="Zurich"
        )
        self.day1 = make_competition(self.open, self.invitor, start=start)
        self.day2 = make_competition(
            self.open, self.invitor, start=start + timedelta(days=1)
        )
        self.invite(self.day1, (self.hanna, Role.HEAD_REFEREE), self.anna)
        self.invite(self.day2, (self.cleo, Role.HEAD_REFEREE), self.anna)

        self.cup = make_event(
            "Cup", start=now - timedelta(days=40), location=make_location("Hall")
        )
        self.cup_day = make_competition(
            self.cup, self.invitor, ("Region 1",), start=self.cup.start
        )
        self.invite(self.cup_day, (self.ben, Role.HEAD_REFEREE), self.anna)
        self.cup_day.applications.update(status=Status.PARTICIPATED)

        make_event("Future", start=now + timedelta(days=5))

    def invite(self, competition, *referees):
        invitation = save_invitation(competition, referees, "Invitation")
        send_invitation(invitation, self.invitor.user, email=False)

    def get(self, user, **params):
        self.client.force_authenticate(user)
        return self.client.get(URL, params)

    def names(self, response):
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        return [event["name"] for event in response.data["results"]]

    def test_requires_authentication(self):
        self.assertEqual(self.client.get(URL).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_lists_past_events_latest_first(self):
        response = self.get(self.anna.user)
        self.assertEqual(self.names(response), ["Swiss Open", "Cup"])
        self.assertEqual(response.data["count"], 2)

    def test_attendance_complete_for_everyone(self):
        """Whether attendance is missing doesn't depend on who asks."""
        for user in (self.anna.user, self.hanna.user, self.staff):
            response = self.get(user)
            self.assertEqual(
                [e["attendance_complete"] for e in response.data["results"]],
                [False, True],
            )
        self.day1.applications.update(status=Status.PARTICIPATED)
        self.day2.applications.update(status=Status.NOSHOW)
        response = self.get(self.anna.user)
        self.assertTrue(response.data["results"][0]["attendance_complete"])

    def test_competition_not_started_is_not_missing(self):
        later = make_event("Later", start=timezone.now() - timedelta(hours=1))
        day = make_competition(
            later, self.invitor, start=timezone.now() + timedelta(days=1)
        )
        self.invite(day, (self.hanna, Role.HEAD_REFEREE))
        response = self.get(self.anna.user, search="later")
        self.assertTrue(response.data["results"][0]["attendance_complete"])

    def test_referee_sees_no_open_attendance(self):
        response = self.get(self.anna.user)
        for event in response.data["results"]:
            self.assertEqual(event["open_competitions"], [])

    def test_head_referee_sees_own_open_competition(self):
        response = self.get(self.hanna.user)
        swiss_open = response.data["results"][0]
        self.assertEqual(
            swiss_open["open_competitions"],
            [
                {
                    "id": self.day1.pk,
                    "start": swiss_open["open_competitions"][0]["start"],
                    "info": "",
                    "open_attendance": 2,
                    "head_referee": "Hanna Head",
                }
            ],
        )

    def test_open_attendance_of_own(self):
        self.assertEqual(
            self.names(self.get(self.hanna.user, attendance="mine")), ["Swiss Open"]
        )
        self.assertEqual(self.names(self.get(self.ben.user, attendance="mine")), [])

    def test_confirmed_attendance_is_not_open(self):
        self.day1.applications.update(status=Status.PARTICIPATED)
        self.assertEqual(self.names(self.get(self.hanna.user, attendance="mine")), [])
        # Cleo's day is still open.
        self.assertEqual(
            self.names(self.get(self.cleo.user, attendance="mine")), ["Swiss Open"]
        )

    def test_partly_confirmed_attendance_is_open(self):
        Application.objects.filter(competition=self.day1, user=self.anna).update(
            status=Status.NOSHOW
        )
        response = self.get(self.hanna.user, attendance="mine")
        competitions = response.data["results"][0]["open_competitions"]
        self.assertEqual(competitions[0]["open_attendance"], 1)

    def test_competition_without_sent_invitation_is_not_open(self):
        event = make_event("Draft", start=timezone.now() - timedelta(days=1))
        competition = make_competition(event, self.invitor, start=event.start)
        save_invitation(competition, [(self.hanna, Role.HEAD_REFEREE)], "Draft")
        self.assertEqual(
            self.names(self.get(self.hanna.user, attendance="mine")), ["Swiss Open"]
        )

    def test_latest_invitation_counts(self):
        """A head referee replaced by an update no longer has open attendance."""
        self.invite(self.day1, (self.ben, Role.HEAD_REFEREE), self.anna)
        self.assertEqual(self.names(self.get(self.hanna.user, attendance="mine")), [])
        self.assertEqual(
            self.names(self.get(self.ben.user, attendance="mine")), ["Swiss Open"]
        )

    def test_staff_sees_open_attendance_of_all(self):
        response = self.get(self.staff, attendance="all")
        self.assertEqual(self.names(response), ["Swiss Open"])
        competitions = response.data["results"][0]["open_competitions"]
        self.assertEqual(
            [(c["id"], c["head_referee"]) for c in competitions],
            [(self.day1.pk, "Hanna Head"), (self.day2.pk, "Cleo")],
        )

    def test_staff_mine_shows_only_own(self):
        self.assertEqual(self.names(self.get(self.staff, attendance="mine")), [])

    def test_open_attendance_of_all_is_for_staff(self):
        response = self.get(self.hanna.user, attendance="all")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unknown_attendance_value(self):
        response = self.get(self.staff, attendance="nobody")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_search(self):
        self.assertEqual(
            self.names(self.get(self.anna.user, search="swiss Zurich")), ["Swiss Open"]
        )
        self.assertEqual(self.names(self.get(self.anna.user, search="swiss hall")), [])
        self.assertEqual(self.names(self.get(self.anna.user, search="hall")), ["Cup"])

    def test_dates(self):
        since = (timezone.now() - timedelta(days=10)).date().isoformat()
        self.assertEqual(
            self.names(self.get(self.anna.user, start_after=since)), ["Swiss Open"]
        )
        self.assertEqual(
            self.names(self.get(self.anna.user, start_before=since)), ["Cup"]
        )

    def test_dates_must_be_valid(self):
        response = self.get(self.anna.user, start_after="yesterday")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        response = self.get(
            self.anna.user, start_after="2026-02-02", start_before="2026-02-01"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_location(self):
        self.assertEqual(self.names(self.get(self.anna.user, location="hall")), ["Cup"])

    def test_category(self):
        region = CompetitionCategory.objects.get(name="Region 1")
        self.assertEqual(
            self.names(self.get(self.anna.user, category=region.pk)), ["Cup"]
        )
        response = self.get(self.anna.user, category="x")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_criteria_combine_with_attendance(self):
        self.assertEqual(
            self.names(self.get(self.staff, attendance="all", search="cup")), []
        )

    def test_future_events_exclude_started_ones(self):
        self.client.force_authenticate(self.anna.user)
        response = self.client.get(reverse("event-list-future"))
        self.assertEqual([e["name"] for e in response.data], ["Future"])
