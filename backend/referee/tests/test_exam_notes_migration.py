from datetime import date
from decimal import Decimal

from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase

BEFORE = [
    ("referee", "0013_examination_competition"),
    ("competition", "0016_grade_without_value"),
]
AFTER = [("referee", "0014_exam_notes_in_grades")]


class TestExamNotesMigration(TransactionTestCase):
    """The notes of exams move to their grades (referee 0014)."""

    def setUp(self):
        executor = MigrationExecutor(connection)
        executor.migrate(BEFORE)
        apps = executor.loader.project_state(BEFORE).apps
        User = apps.get_model("auth", "User")
        Referee = apps.get_model("referee", "Referee")
        License = apps.get_model("referee", "RefereeLicense")
        Examination = apps.get_model("referee", "Examination")
        Grade = apps.get_model("competition", "Grade")

        user = User.objects.create(username="eva")
        self.referee = Referee.objects.get_or_create(user=user)[0]
        regional = License.objects.get_or_create(name="Regional")[0]
        graded = Grade.objects.create(
            referee=self.referee, grade=Decimal("8"), feedback_note="Earlier"
        )

        def exam(**fields):
            return Examination.objects.create(
                candidate=self.referee,
                license=regional,
                date=date(2020, 1, 1),
                **fields,
            ).pk

        self.with_grade = exam(grade=graded, note_external="Well done")
        self.without_grade = exam(note_internal="Committee")
        self.without_notes = exam()

        executor = MigrationExecutor(connection)
        executor.loader.build_graph()
        executor.migrate(AFTER)
        self.apps = executor.loader.project_state(AFTER).apps

    def tearDown(self):
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())

    def exam(self, pk):
        Examination = self.apps.get_model("referee", "Examination")
        return Examination.objects.select_related("grade").get(pk=pk)

    def test_notes_join_those_of_the_grade(self):
        grade = self.exam(self.with_grade).grade
        self.assertEqual(grade.feedback_note, "Earlier\n\nWell done")
        self.assertEqual(grade.grade, Decimal("8"))

    def test_exam_without_grade_gets_one_without_value(self):
        grade = self.exam(self.without_grade).grade
        self.assertIsNone(grade.grade)
        self.assertIsNone(grade.event_id)
        self.assertEqual(grade.admin_note, "Committee")

    def test_exam_without_notes_stays_without_grade(self):
        self.assertIsNone(self.exam(self.without_notes).grade_id)
