from django.db import migrations
from django.db import models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="account",
            name="push_invitations",
            field=models.BooleanField(
                default=True,
                help_text="When an invitation to a competition is sent to the user.",
                verbose_name="Push notification about invitations",
            ),
        ),
        migrations.AddField(
            model_name="account",
            name="push_applications",
            field=models.BooleanField(
                default=True,
                help_text=(
                    "When someone else changes the status of the user's application."
                ),
                verbose_name="Push notification about applications",
            ),
        ),
        migrations.AddField(
            model_name="account",
            name="push_pending_accounts",
            field=models.BooleanField(
                default=True,
                help_text="Only sent to those who may approve accounts.",
                verbose_name="Push notification about accounts awaiting approval",
            ),
        ),
    ]
