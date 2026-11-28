"""
Whether an invitation was e-mailed or the invitor sent it from their own mail
program and only marked it as sent. The invitations sent so far were e-mailed.
"""

from django.db import migrations
from django.db import models


class Migration(migrations.Migration):
    dependencies = [
        ("competition", "0013_invited_referee_roles"),
    ]

    operations = [
        migrations.AddField(
            model_name="invitation",
            name="emailed",
            field=models.BooleanField(default=True, verbose_name="Sent by e-mail"),
        ),
    ]
