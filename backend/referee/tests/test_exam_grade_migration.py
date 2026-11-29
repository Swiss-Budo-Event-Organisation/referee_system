from datetime import date
from datetime import datetime
from decimal import Decimal

from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase
from django.utils import timezone

BEFORE = [("referee", "0011_delete_refereerole"), ("competition", "0015_grade")]
AFTER = [("referee", "0012_grade")]


class TestExamGradeMigration(TransactionTestCase):
    """Existing exam grades become links to grades (referee 0012)."""

    def setUp(self):
        executor = MigrationExecutor(connection)
        executor.migrate(BEFORE)
        apps = executor.loader.project_state(BEFORE).apps
        User = apps.get_model("auth", "User")
        Referee = apps.get_model("referee", "Referee")
        License = apps.get_model("referee", "RefereeLicense")
        Examination = apps.get_model("referee", "Examination")
        Address = apps.get_model("helper", "Address")
        Location = apps.get_model("helper", "Location")
        Event = apps.get_model("competition", "Event")
        Grade = apps.get_model("competition", "Grade")

        user = User.objects.create(username="eva")
        self.referee = Referee.objects.get_or_create(user=user)[0]
        regional = License.objects.get_or_create(name="Regional")[0]
        address = Address.objects.create(street="Main Street", city="Bern")
        location = Location.objects.create(name="Dojo", address=address)
        start = timezone.make_aware(datetime(2025, 5, 3, 9))
        event = Event.objects.create(
            name="Open", location=location, start=start, end=start, slug="open"
        )
        self.event_grade = Grade.objects.create(
            event=event, referee=self.referee, grade=Decimal("8")
        )

        def exam(day, grade):
            return Examination.objects.create(
                candidate=self.referee,
                license=regional,
                date=day,
                grade=grade,
            ).pk

        self.at_event = exam(date(2025, 5, 3), Decimal("7"))
        self.outside = exam(date(2020, 1, 1), Decimal("6.5"))
        self.out_of_range = exam(date(2019, 1, 1), Decimal("0.5"))
        self.without = exam(date(2018, 1, 1), None)

        executor = MigrationExecutor(connection)
        executor.loader.build_graph()
        executor.migrate(AFTER)
        self.apps = executor.loader.project_state(AFTER).apps

    def tearDown(self):
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())

    def exam(self, pk):
        return self.apps.get_model("referee", "Examination").objects.get(pk=pk)

    def test_exam_at_an_event_links_the_event_grade(self):
        self.assertEqual(self.exam(self.at_event).grade_id, self.event_grade.pk)

    def test_exam_outside_an_event_gets_a_grade_without_event(self):
        grade = self.exam(self.outside).grade
        self.assertIsNone(grade.event_id)
        self.assertEqual(grade.grade, Decimal("6.5"))
        self.assertEqual(grade.referee_id, self.referee.pk)

    def test_grade_out_of_range_is_kept_in_the_note(self):
        exam = self.exam(self.out_of_range)
        self.assertIsNone(exam.grade_id)
        self.assertIn("0.50", exam.note_internal)

    def test_exam_without_grade_stays_without(self):
        self.assertIsNone(self.exam(self.without).grade_id)
