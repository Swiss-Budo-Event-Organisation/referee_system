"""
Invitations sent from the invitor's own mail program: marked as sent
without e-mails, and the e-mail text to copy.
"""

from django.core import mail
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase
from django.test import TransactionTestCase

from api.tests.helpers import make_competition
from api.tests.helpers import make_event
from api.tests.helpers import make_user
from competition.invitations import email_text
from competition.invitations import invitation_email_text
from competition.invitations import save_invitation
from competition.invitations import send_invitation
from competition.models import Application
from competition.models import Invitation
from competition.models import InvitedReferee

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


class TestEmailedMigration(TransactionTestCase):
    """Invitations sent before the migration were e-mailed."""

    # Every migration test flushes the database afterwards; this restores
    # the data of the data migrations (licenses, categories) beforehand.
    serialized_rollback = True

    before = [("competition", "0013_invited_referee_roles")]
    after = [("competition", "0014_invitation_emailed")]

    def migrate(self, targets):
        executor = MigrationExecutor(connection)
        executor.loader.build_graph()
        executor.migrate(targets)
        return executor.loader.project_state(targets).apps

    def tearDown(self):
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())
        super().tearDown()

    def test_existing_invitations_were_emailed(self):
        apps = self.migrate(self.before)
        Old = apps.get_model("competition", "Invitation")
        pk = Old.objects.create(subject="Invitation").pk

        apps = self.migrate(self.after)
        New = apps.get_model("competition", "Invitation")
        self.assertTrue(New.objects.get(pk=pk).emailed)
        self.assertTrue(Invitation(subject="New").emailed)
