from django.conf import settings
from django.db import migrations
from django.db import models

ATTENDANCE = (
    "When the attendance at a competition the user is the head referee of is "
    "still open 5 days after the event."
)
WEEKLY = "On Monday morning, the competitions of the week the user is invited to."
DUE = (
    "When a competition the user is the invitor of starts in 14 or 7 days and "
    "its invitation is not sent yet."
)

# The kinds of notification the code sends (see push.notify), by channel. A
# new kind is added by a migration like this one.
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
    {"key": "attendance", "name": "Open attendance", "description": ATTENDANCE},
    {
        "key": "weekly_invitations",
        "name": "Invitations this week",
        "description": WEEKLY,
    },
    {"key": "due_invitations", "name": "Invitations not sent", "description": DUE},
    {
        "key": "attendance",
        "channel": "email",
        "name": "Open attendance",
        "description": ATTENDANCE,
    },
    {
        "key": "weekly_invitations",
        "channel": "email",
        "name": "Invitations this week",
        "description": WEEKLY,
    },
    {
        "key": "due_invitations",
        "channel": "email",
        "name": "Invitations not sent",
        "description": DUE,
    },
]


def add_kinds(apps, schema_editor):
    Notification = apps.get_model("push", "Notification")
    for kind in KINDS:
        fields = {"channel": "push", **kind}
        Notification.objects.update_or_create(
            key=fields.pop("key"), channel=fields.pop("channel"), defaults=fields
        )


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
                ("key", models.SlugField(verbose_name="Key")),
                (
                    "channel",
                    models.CharField(
                        choices=[("push", "Push notification"), ("email", "E-mail")],
                        default="push",
                        max_length=10,
                        verbose_name="Channel",
                    ),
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
                        related_name="notifications",
                        to=settings.AUTH_USER_MODEL,
                        verbose_name="Subscribers",
                    ),
                ),
            ],
            options={
                "verbose_name": "Notification",
                "verbose_name_plural": "Notifications",
                "ordering": ["pk"],
                "constraints": [
                    models.UniqueConstraint(
                        fields=("key", "channel"),
                        name="unique_notification_per_channel",
                    )
                ],
            },
        ),
        migrations.RunPython(add_kinds, migrations.RunPython.noop),
    ]
