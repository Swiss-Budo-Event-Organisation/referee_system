"""
Roles of the invited referees: one head referee per invitation, the order
in which the roles are listed and who is the head referee of a competition.
"""

from django.db import IntegrityError
from django.db import transaction
from django.test import TestCase

from competition.invitations import ROLE_ORDER
from competition.invitations import grouped_referees
from competition.invitations import head_referee
from competition.invitations import invited_referees
from competition.invitations import save_invitation
from competition.invitations import send_invitation
from competition.models import Application
from competition.models import CompetitionCategory
from competition.models import InvitedReferee
from competition.serializers import InvitationFormSerializer
from ref_sys.tests.factories import make_competition
from ref_sys.tests.factories import make_event
from ref_sys.tests.factories import make_user

Role = InvitedReferee.Role


def referee(username, first_name, last_name):
    return make_user(username, first_name=first_name, last_name=last_name).referee


class InvitationRolesTestCase(TestCase):
    def setUp(self):
        self.invitor = make_user("invitor")
        self.competition = make_competition(make_event(), self.invitor.referee)
        self.anna = referee("anna", "Anna", "Arm")
        self.ben = referee("ben", "Ben", "Bein")
        self.cleo = referee("cleo", "Cleo", "Clinch")
        self.dan = referee("dan", "Dan", "Dojo")
        self.eva = referee("eva", "Eva", "Erste")
        # Only observers of the competition's category can be observers.
        national = CompetitionCategory.objects.get(name="National")
        self.ben.user.groups.add(national.observers)

    def save(self, *referees):
        return save_invitation(self.competition, referees, subject="Invitation")


class TestInvitedRefereeModel(InvitationRolesTestCase):
    def test_role_defaults_to_referee(self):
        invitation = self.save(self.anna)
        self.assertEqual(invitation.invited_referees.get().role, Role.REFEREE)
        application = Application.objects.create(
            user=self.ben, competition=self.competition
        )
        invitation.invited.add(application)
        self.assertEqual(
            invitation.invited_referees.get(application=application).role,
            Role.REFEREE,
        )

    def test_invited_lists_the_applications(self):
        invitation = self.save(self.anna, (self.ben, Role.OBSERVER))
        self.assertCountEqual(
            [a.user for a in invitation.invited.all()], [self.anna, self.ben]
        )
        self.assertEqual(
            self.competition.applications.get(user=self.ben).invitation.get(),
            invitation,
        )

    def test_only_one_head_referee_per_invitation(self):
        invitation = self.save((self.anna, Role.HEAD_REFEREE), self.ben)
        with self.assertRaises(IntegrityError), transaction.atomic():
            invitation.invited_referees.filter(application__user=self.ben).update(
                role=Role.HEAD_REFEREE
            )

    def test_head_referees_of_different_invitations(self):
        first = self.save((self.anna, Role.HEAD_REFEREE))
        send_invitation(first)
        second = self.save((self.anna, Role.HEAD_REFEREE))
        self.assertNotEqual(first, second)
        self.assertEqual(second.head_referee, self.anna)

    def test_each_application_once_per_invitation(self):
        invitation = self.save(self.anna)
        application = invitation.invited.get()
        with self.assertRaises(IntegrityError), transaction.atomic():
            InvitedReferee.objects.create(
                invitation=invitation, application=application, role=Role.OBSERVER
            )

    def test_head_referee_property(self):
        invitation = self.save(self.anna, (self.ben, Role.HEAD_REFEREE))
        self.assertEqual(invitation.head_referee, self.ben)
        self.assertIsNone(self.save(self.anna).head_referee)


class TestGroupedReferees(InvitationRolesTestCase):
    def test_groups_in_role_order_by_name(self):
        invitation = self.save(
            (self.eva, Role.SPORT_COMMISSIONER),
            (self.dan, Role.EXAM_CANDIDATE),
            (self.cleo, Role.OBSERVER),
            self.ben,
            self.anna,
            (self.invitor.referee, Role.HEAD_REFEREE),
        )
        groups = grouped_referees(invitation)
        self.assertEqual(
            [(g["role"], str(g["label"]), g["referees"]) for g in groups],
            [
                ("head_referee", "Head referee", [self.invitor.referee]),
                ("observer", "Observers", [self.cleo]),
                ("referee", "Referees", [self.anna, self.ben]),
                ("exam_candidate", "Exam candidates", [self.dan]),
                ("sport_commissioner", "Sport commissioners", [self.eva]),
            ],
        )
        self.assertEqual(
            invited_referees(invitation),
            [self.invitor.referee, self.cleo, self.anna, self.ben, self.dan, self.eva],
        )

    def test_role_order_covers_every_role(self):
        self.assertCountEqual(ROLE_ORDER, list(Role))
        self.assertEqual(ROLE_ORDER[0], Role.HEAD_REFEREE)


class TestHeadRefereeOfCompetition(InvitationRolesTestCase):
    def test_none_before_sending(self):
        self.save((self.anna, Role.HEAD_REFEREE))
        self.assertIsNone(head_referee(self.competition))

    def test_head_referee_of_the_invitation_sent_last(self):
        send_invitation(self.save((self.anna, Role.HEAD_REFEREE), self.ben))
        self.assertEqual(head_referee(self.competition), self.anna)

        # A draft doesn't count until it is sent.
        self.save(self.anna, (self.ben, Role.HEAD_REFEREE))
        self.assertEqual(head_referee(self.competition), self.anna)
        send_invitation(self.competition.invitations.get(sent__isnull=True))
        self.assertEqual(head_referee(self.competition), self.ben)


class TestInvitationFormSerializer(InvitationRolesTestCase):
    def serializer(self, referees, send=False):
        return InvitationFormSerializer(
            data={"referees": referees, "subject": "Invitation"},
            context={"competition": self.competition, "send": send},
        )

    def test_role_is_optional(self):
        serializer = self.serializer(
            [{"referee": self.anna.pk}, {"referee": self.ben.pk, "role": "observer"}]
        )
        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertEqual(
            serializer.validated_data["referees"],
            [(self.anna, Role.REFEREE), (self.ben, Role.OBSERVER)],
        )

    def test_observers_must_observe_a_category_of_the_competition(self):
        serializer = self.serializer(
            [{"referee": self.anna.pk, "role": "observer"}, {"referee": self.ben.pk}]
        )
        self.assertFalse(serializer.is_valid())
        self.assertIn("Anna Arm", str(serializer.errors["referees"]))

    def test_observer_group_of_another_category_is_not_enough(self):
        region = CompetitionCategory.objects.get(name="Region 1")
        self.anna.user.groups.add(region.observers, region.admins)
        serializer = self.serializer([{"referee": self.anna.pk, "role": "observer"}])
        self.assertFalse(serializer.is_valid())

    def test_observer_of_any_category_of_the_competition(self):
        region = CompetitionCategory.objects.get(name="Region 1")
        self.competition.category.add(region)
        self.anna.user.groups.add(region.observers)
        serializer = self.serializer([{"referee": self.anna.pk, "role": "observer"}])
        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_rejects_unknown_roles(self):
        serializer = self.serializer([{"referee": self.anna.pk, "role": "coach"}])
        self.assertFalse(serializer.is_valid())
        self.assertIn("referees", serializer.errors)

    def test_only_one_head_referee(self):
        serializer = self.serializer(
            [
                {"referee": self.anna.pk, "role": "head_referee"},
                {"referee": self.ben.pk, "role": "head_referee"},
            ]
        )
        self.assertFalse(serializer.is_valid())
        self.assertEqual(
            [str(e) for e in serializer.errors["referees"]],
            ["Only one head referee can be selected."],
        )

    def test_each_referee_once(self):
        serializer = self.serializer(
            [{"referee": self.anna.pk}, {"referee": self.anna.pk, "role": "observer"}]
        )
        self.assertFalse(serializer.is_valid())
        self.assertIn("referees", serializer.errors)

    def test_draft_without_head_referee(self):
        serializer = self.serializer([{"referee": self.anna.pk}])
        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_sending_needs_a_head_referee(self):
        serializer = self.serializer([{"referee": self.anna.pk}], send=True)
        self.assertFalse(serializer.is_valid())
        self.assertIn("head_referee", serializer.errors)
        serializer = self.serializer(
            [{"referee": self.anna.pk, "role": "head_referee"}], send=True
        )
        self.assertTrue(serializer.is_valid(), serializer.errors)
