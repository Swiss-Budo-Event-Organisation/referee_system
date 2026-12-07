"""
Invitations sent from the invitor's own mail program: marked as sent
without e-mails, and the e-mail text to copy.
"""

from django.core import mail
from django.test import TestCase

from competition.invitations import email_text
from competition.invitations import invitation_email_text
from competition.invitations import save_invitation
from competition.invitations import send_invitation
from competition.models import Application
from competition.models import InvitedReferee
from ref_sys.tests.factories import make_competition
from ref_sys.tests.factories import make_event
from ref_sys.tests.factories import make_user

Role = InvitedReferee.Role
Status = Application.Status


class TestSendWithoutEmail(TestCase):
    def setUp(self):
        self.invitor = make_user("invitor", email="invitor@example.ch")
        self.competition = make_competition(make_event(), self.invitor.referee)
        self.anna = make_user(
            "anna", first_name="Anna", last_name="Arm", email="anna@example.ch"
        ).referee

    def test_marks_as_sent_without_mails(self):
        invitation = save_invitation(
            self.competition, [(self.anna, Role.HEAD_REFEREE)], subject="Invitation"
        )
        with self.captureOnCommitCallbacks(execute=True):
            send_invitation(invitation, self.invitor, email=False)
        invitation.refresh_from_db()
        self.assertIsNotNone(invitation.sent)
        self.assertFalse(invitation.emailed)
        self.assertEqual(
            self.competition.applications.get(user=self.anna).status, Status.INVITED
        )
        self.assertEqual(len(mail.outbox), 0)

    def test_sends_by_default(self):
        invitation = save_invitation(
            self.competition, [(self.anna, Role.HEAD_REFEREE)], subject="Invitation"
        )
        with self.captureOnCommitCallbacks(execute=True):
            send_invitation(invitation, self.invitor)
        invitation.refresh_from_db()
        self.assertTrue(invitation.emailed)
        self.assertEqual(len(mail.outbox), 2)

    def test_email_text_of_a_saved_invitation_matches_the_form(self):
        invitation = save_invitation(
            self.competition,
            [(self.anna, Role.HEAD_REFEREE)],
            subject="Invitation",
            copy_emails=["office@example.ch"],
        )
        invitation.sender = self.invitor
        form = email_text(
            self.competition,
            [(self.anna, Role.HEAD_REFEREE)],
            subject="Invitation",
            copy_emails=["office@example.ch"],
            sender=self.invitor,
        )
        self.assertEqual(invitation_email_text(invitation), form)
        self.assertEqual(
            form["recipients"],
            ["anna@example.ch", "invitor@example.ch", "office@example.ch"],
        )
