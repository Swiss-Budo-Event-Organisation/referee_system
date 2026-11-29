"""The exam notes are the grade's now (see 0014)."""

from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("referee", "0014_exam_notes_in_grades"),
    ]

    operations = [
        migrations.RemoveField(model_name="examination", name="note_external"),
        migrations.RemoveField(model_name="examination", name="note_internal"),
    ]
