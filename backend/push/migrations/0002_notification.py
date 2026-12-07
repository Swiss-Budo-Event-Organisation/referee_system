from django.conf import settings
from django.db import migrations
from django.db import models

# The kinds of push notification the code sends (see push.notify). A new
# kind is added by a migration like this one.
KINDS = [
    {
        "key": "invitations",
        "name": "Invitations",
        "description": "When an invitation to a competition is sent to the user.",
    },
    {
        "key": "applications",
        "name": "Applications",
        "description": "When someone else changes the status of the user's "
        "application.",
    },
    {
        "key": "pending_accounts",
        "name": "Accounts awaiting approval",
        "description": "When a registration is confirmed and awaits approval.",
        "permission": "accounts.approve_account",
    },
    {
        "key": "attendance",
        "name": "Open attendance",
        "description": "When the attendance at a competition the user is the "
        "head referee of is still open 5 days after the event.",
    },
]


def add_kinds(apps, schema_editor):
    Notification = apps.get_model("push", "Notification")
    for kind in KINDS:
        Notification.objects.update_or_create(key=kind["key"], defaults=kind)


def remove_kinds(apps, schema_editor):
    Notification = apps.get_model("push", "Notification")
    Notification.objects.filter(key__in=[kind["key"] for kind in KINDS]).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("push", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="Notification",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                (
                    "key",
                    models.SlugField(unique=True, verbose_name="Key"),
                ),
                ("name", models.CharField(max_length=200, verbose_name="Name")),
                (
                    "description",
                    models.TextField(blank=True, verbose_name="Description"),
                ),
                (
                    "permission",
                    models.CharField(
                        blank=True,
                        help_text=(
                            "Only users with this permission (app_label.codename) "
                            "may get it."
                        ),
                        max_length=100,
                        verbose_name="Permission",
                    ),
                ),
                (
                    "subscribers",
                    models.ManyToManyField(
                        blank=True,
                        related_name="push_notifications",
                        to=settings.AUTH_USER_MODEL,
                        verbose_name="Subscribers",
                    ),
                ),
            ],
            options={
                "verbose_name": "Notification",
                "verbose_name_plural": "Notifications",
                "ordering": ["pk"],
            },
        ),
        migrations.RunPython(add_kinds, remove_kinds),
    ]
