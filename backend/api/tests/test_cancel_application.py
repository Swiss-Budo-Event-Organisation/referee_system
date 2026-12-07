"""Referees withdraw their own applications until the invitation is sent."""

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from competition.invitations import save_invitation
from competition.invitations import send_invitation
from competition.models import Application
from competition.models import InvitedReferee
from ref_sys.tests.factories import make_competition
from ref_sys.tests.factories import make_event
from ref_sys.tests.factories import make_user

Status = Application.Status


class TestCancelOwnApplication(APITestCase):
    def setUp(self):
        self.invitor = make_user("invitor")
        self.competition = make_competition(make_event(), self.invitor.referee)
        self.user = make_user("jane")
        self.application = Application.objects.create(
            user=self.user.referee, competition=self.competition
        )
        self.client.force_authenticate(self.user)

    def cancel(self, application=None):
        pk = (application or self.application).pk
        return self.client.post(reverse("application-cancel", args=[pk]))

    def test_cancels_before_the_invitation(self):
        for current in (Status.APPLIED, Status.SELECTED, Status.NOTSELECTED):
            with self.subTest(status=current):
                Application.objects.filter(pk=self.application.pk).update(
                    status=current
                )
                response = self.cancel()
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertEqual(response.data["status"], Status.CANCELLED)
                self.assertFalse(response.data["can_cancel"])
                self.application.refresh_from_db()
                self.assertEqual(self.application.status, Status.CANCELLED)

    def test_not_after_the_invitation_was_sent(self):
        for current in (Status.INVITED, Status.DECLINED, Status.CANCELLED):
            with self.subTest(status=current):
                Application.objects.filter(pk=self.application.pk).update(
                    status=current
                )
                response = self.cancel()
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.application.refresh_from_db()
                self.assertEqual(self.application.status, current)

    def test_taken_out_of_the_draft_invitation(self):
        invitation = save_invitation(
            self.competition, [self.user.referee], subject="Invitation"
        )
        self.assertEqual(self.cancel().status_code, status.HTTP_200_OK)
        self.assertFalse(invitation.invited_referees.exists())
        send_invitation(invitation, email=False)
        self.application.refresh_from_db()
        self.assertEqual(self.application.status, Status.CANCELLED)

    def test_keeps_sent_invitations(self):
        sent = send_invitation(
            save_invitation(self.competition, [self.user.referee], subject="Sent"),
            email=False,
        )
        # A changed invitation that is not sent yet selects the application again.
        Application.objects.filter(pk=self.application.pk).update(
            status=Status.SELECTED
        )
        self.assertEqual(self.cancel().status_code, status.HTTP_200_OK)
        self.assertTrue(
            InvitedReferee.objects.filter(
                invitation=sent, application=self.application
            ).exists()
        )

    def test_only_own_applications(self):
        other = Application.objects.create(
            user=make_user("other").referee, competition=self.competition
        )
        self.assertEqual(self.cancel(other).status_code, status.HTTP_404_NOT_FOUND)
        other.refresh_from_db()
        self.assertEqual(other.status, Status.APPLIED)


class TestOwnApplicationOfCompetition(APITestCase):
    def setUp(self):
        self.invitor = make_user("invitor")
        self.event = make_event()
        self.competition = make_competition(self.event, self.invitor.referee)
        self.user = make_user("jane")
        self.client.force_authenticate(self.user)

    def own_application(self):
        response = self.client.get(reverse("event-detail", args=[self.event.pk]))
        return response.data["competitions"][0]["own_application"]

    def test_none_without_an_application(self):
        self.assertIsNone(self.own_application())

    def test_status_of_the_application(self):
        application = Application.objects.create(
            user=self.user.referee, competition=self.competition, status=Status.INVITED
        )
        self.assertEqual(
            self.own_application(),
            {"id": application.pk, "status": Status.INVITED, "can_cancel": False},
        )
