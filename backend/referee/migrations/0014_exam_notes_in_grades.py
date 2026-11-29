"""
The notes of an examination move to the grade it links to: the note to the
candidate becomes the grade's note from the head referee, the internal note
its administrative note. An exam without a grade gets one without a value to
hold them. The fields go in the next migration, as Postgres can't alter a
table while checks from the new grades are still pending.
"""

from django.db import migrations


def _join(*notes):
    return "\n\n".join(note for note in notes if note)


def to_grades(apps, schema_editor):
    Examination = apps.get_model("referee", "Examination")
    Grade = apps.get_model("competition", "Grade")
    exams = Examination.objects.exclude(note_external="", note_internal="")
    for exam in exams.select_related("grade"):
        grade = exam.grade
        if grade is None:
            grade = Grade.objects.create(referee_id=exam.candidate_id, grade=None)
            exam.grade = grade
            exam.save(update_fields=["grade"])
        grade.feedback_note = _join(grade.feedback_note, exam.note_external)
        grade.admin_note = _join(grade.admin_note, exam.note_internal)
        grade.save(update_fields=["feedback_note", "admin_note"])


def to_exams(apps, schema_editor):
    Examination = apps.get_model("referee", "Examination")
    for exam in Examination.objects.exclude(grade=None).select_related("grade"):
        exam.note_external = exam.grade.feedback_note
        exam.note_internal = exam.grade.admin_note
        exam.save(update_fields=["note_external", "note_internal"])


class Migration(migrations.Migration):
    dependencies = [
        ("competition", "0016_grade_without_value"),
        ("referee", "0013_examination_competition"),
    ]

    operations = [
        migrations.RunPython(to_grades, to_exams),
    ]
