"""
The lists take the same number of queries however many rows they show:
the count for one row is the count for five.
"""

from datetime import date
from decimal import Decimal

from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from api.tests.helpers import make_competition
from api.tests.helpers import make_event
from api.tests.helpers import make_user
from competition.models import Application
from competition.models import Grade
from competition.models import Invitation
from competition.models import InvitedReferee
from referee.models import Examination
from referee.models import RefereeLicense


class QueryCountTestCase(APITestCase):
    def setUp(self):
        self.user = make_user("john")
        self.invitor = make_user("ina").referee
        self.client.force_authenticate(self.user)

    def count(self, url):
        # The first request also fills the user's permission cache.
        self.client.get(url)
        with CaptureQueriesContext(connection) as queries:
            response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return len(queries)

    def assert_constant(self, url, add_row):
        """add_row adds one row; one row and five take the same queries."""
        add_row()
        queries = self.count(url)
        for _ in range(4):
            add_row()
        with self.assertNumQueries(queries):
            response = self.client.get(url)
        data = response.data
        rows = data["results"] if isinstance(data, dict) else data
        self.assertEqual(len(rows), 5)


class TestEventListQueries(QueryCountTestCase):
    def add_event(self):
        event = make_event("Swiss Open")
        competition = make_competition(event, self.invitor, ["National", "Region 1"])
        Application.objects.create(user=self.user.referee, competition=competition)

    def test_events(self):
        self.assert_constant(reverse("event-list"), self.add_event)

    def test_future_events(self):
        self.assert_constant(reverse("event-list-future"), self.add_event)

    def test_events_for_staff(self):
        self.client.force_authenticate(make_user("staff", is_staff=True))
        self.assert_constant(reverse("event-list"), self.add_event)


class TestOwnApplicationQueries(QueryCountTestCase):
    def add_application(self):
        competition = make_competition(make_event("Swiss Open"), self.invitor)
        application = Application.objects.create(
            user=self.user.referee,
            competition=competition,
            status=Application.Status.INVITED,
        )
        invitation = Invitation.objects.create(
            competition=competition, subject="Invitation", sent=timezone.now()
        )
        InvitedReferee.objects.create(invitation=invitation, application=application)

    def test_own_applications(self):
        url = reverse("application-create-list")
        self.assert_constant(url, self.add_application)
        response = self.client.get(url)
        self.assertTrue(all(a["has_invitation"] for a in response.data["results"]))


class TestOwnExaminationQueries(QueryCountTestCase):
    def add_examination(self):
        grade = Grade.objects.create(referee=self.user.referee, grade=Decimal("4.5"))
        Examination.create(
            self.user,
            license=RefereeLicense.objects.get(name="Regional"),
            date=date(2024, 1, 1),
            grade=grade,
        )

    def test_own_examinations(self):
        self.assert_constant(reverse("examinations-user"), self.add_examination)
