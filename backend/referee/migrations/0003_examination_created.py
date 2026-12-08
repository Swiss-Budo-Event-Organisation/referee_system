import datetime

import django.utils.timezone
from django.db import migrations
from django.db import models


def date_recorded_exams(apps, schema_editor):
    """
    Exams recorded before count as recorded on the day of the exam, so the
    four weeks to change them have run out for the older ones.
    """
    Examination = apps.get_model("referee", "Examination")
    tz = django.utils.timezone.get_current_timezone()
    for exam in Examination.objects.all().only("pk", "date"):
        created = datetime.datetime.combine(exam.date, datetime.time(), tzinfo=tz)
        Examination.objects.filter(pk=exam.pk).update(created=created)


class Migration(migrations.Migration):
    dependencies = [
        ("referee", "0002_soft_delete"),
    ]

    operations = [
        migrations.AddField(
            model_name="examination",
            name="created",
            field=models.DateTimeField(
                auto_now_add=True, default=django.utils.timezone.now
            ),
            preserve_default=False,
        ),
        migrations.RunPython(date_recorded_exams, migrations.RunPython.noop),
    ]
