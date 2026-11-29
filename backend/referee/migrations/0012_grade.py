"""
Examinations link to a grade (competition.Grade) instead of holding a number.

An existing exam grade becomes the link to the candidate's grade for the
event the exam was taken at, if there is one, so that only one grade is
recorded. Otherwise it becomes a grade without an event. Numbers outside
the range of grades (1 to 10) are kept in the internal note.
"""

from decimal import Decimal

import django.db.models.deletion
from django.db import migrations
from django.db import models
from django.utils import timezone

MIN_GRADE = Decimal("1")
MAX_GRADE = Decimal("10")


def _event_grade(Grade, exam):
    for grade in Grade.objects.filter(
        referee_id=exam.candidate_id, event__isnull=False
    ).select_related("event"):
        start = timezone.localdate(grade.event.start)
        end = timezone.localdate(grade.event.end) if grade.event.end else start
        if start <= exam.date <= end:
            return grade
    return None


def to_grades(apps, schema_editor):
    Examination = apps.get_model("referee", "Examination")
    Grade = apps.get_model("competition", "Grade")
    for exam in Examination.objects.exclude(old_grade=None):
        value = exam.old_grade
        grade = _event_grade(Grade, exam)
        if grade is None and MIN_GRADE <= value <= MAX_GRADE:
            grade = Grade.objects.create(referee_id=exam.candidate_id, grade=value)
        if grade is None:
            note = f"Grade before it was linked: {value}"
            exam.note_internal = "\n\n".join(filter(None, [exam.note_internal, note]))
        exam.grade = grade
        exam.save(update_fields=["grade", "note_internal"])


def to_numbers(apps, schema_editor):
    Examination = apps.get_model("referee", "Examination")
    for exam in Examination.objects.exclude(grade=None).select_related("grade"):
        exam.old_grade = exam.grade.grade
        exam.save(update_fields=["old_grade"])


class Migration(migrations.Migration):
    dependencies = [
        ("competition", "0015_grade"),
        ("referee", "0011_delete_refereerole"),
    ]

    operations = [
        migrations.RenameField("examination", "grade", "old_grade"),
        migrations.AddField(
            model_name="examination",
            name="grade",
            field=models.ForeignKey(
                blank=True,
                default=None,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="examinations",
                to="competition.grade",
                verbose_name="Grade",
            ),
        ),
        migrations.RunPython(to_grades, to_numbers),
        migrations.RemoveField("examination", "old_grade"),
    ]
