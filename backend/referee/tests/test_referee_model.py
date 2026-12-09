from django.test import TestCase
from django.utils import timezone

from ref_sys.tests.factories import make_user
from referee.models import Examination
from referee.models import Referee
from referee.models import RefereeLicense


class RefereeTestCase(TestCase):
    def setUp(self):
        self.higher = RefereeLicense.objects.create(name="test")
        self.lower = RefereeLicense.objects.create(name="sub_test", parent=self.higher)

    def pass_exam(self, user, license, passed=True):
        Examination.create(
            user, license=license, date=timezone.now().date(), passed=passed
        )

    def test_every_user_gets_a_profile(self):
        self.assertIsInstance(make_user("user").referee, Referee)

    def test_name_is_the_full_name_or_the_username(self):
        self.assertEqual(str(make_user("a", first_name="John").referee), "John")
        self.assertEqual(str(make_user("b", last_name="Wayne").referee), "Wayne")
        self.assertEqual(str(make_user("second-user").referee), "second-user")
        full = make_user("c", first_name="John", last_name="Wayne")
        self.assertEqual(str(full.referee), "John Wayne")

    def test_no_licenses_without_exams(self):
        self.assertQuerySetEqual(make_user().referee.licenses, [])

    def test_licenses_are_the_passed_exams(self):
        user = make_user()
        self.pass_exam(user, self.higher)
        self.pass_exam(user, self.lower, passed=False)
        self.assertQuerySetEqual(user.referee.licenses, [self.higher.name])

    def test_a_license_qualifies_for_itself_and_the_ones_below(self):
        user = make_user()
        self.pass_exam(user, self.higher)
        self.assertTrue(user.referee.is_qualified(self.higher))
        self.assertTrue(user.referee.is_qualified(self.lower))

    def test_a_license_does_not_qualify_for_the_ones_above(self):
        user = make_user()
        self.pass_exam(user, self.lower)
        self.assertTrue(user.referee.is_qualified(self.lower))
        self.assertFalse(user.referee.is_qualified(self.higher))

    def test_a_failed_exam_does_not_qualify(self):
        user = make_user()
        self.pass_exam(user, self.higher, passed=False)
        self.assertFalse(user.referee.is_qualified(self.lower))
