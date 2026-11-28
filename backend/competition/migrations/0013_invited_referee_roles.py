"""
Give every invited referee a role in the invitation.

The invited applications move into the through model InvitedReferee. The
former head referee of an invitation gets the role head referee there, all
others the role referee. The head referee fields of invitations and
competitions and the role of applications are removed.
"""

import django.db.models.deletion
from django.db import migrations
from django.db import models

HEAD_REFEREE = "head_referee"
REFEREE = "referee"


def copy_invited(apps, schema_editor):
    db_alias = schema_editor.connection.alias
    Invitation = apps.get_model("competition", "Invitation")
    Application = apps.get_model("competition", "Application")
    InvitedReferee = apps.get_model("competition", "InvitedReferee")
    rows = []
    for invitation in Invitation.objects.using(db_alias).all():
        head_found = False
        for application in invitation.invited.all():
            is_head = (
                invitation.head_referee_id is not None
                and application.user_id == invitation.head_referee_id
            )
            head_found = head_found or is_head
            rows.append(
                InvitedReferee(
                    invitation=invitation,
                    application=application,
                    role=HEAD_REFEREE if is_head else REFEREE,
                )
            )
        if invitation.head_referee_id is not None and not head_found:
            # The head referee was always invited as well; keep them if their
            # application exists.
            application = (
                Application.objects.using(db_alias)
                .filter(
                    competition_id=invitation.competition_id,
                    user_id=invitation.head_referee_id,
                )
                .first()
            )
            if application is not None:
                rows.append(
                    InvitedReferee(
                        invitation=invitation,
                        application=application,
                        role=HEAD_REFEREE,
                    )
                )
    InvitedReferee.objects.using(db_alias).bulk_create(rows)


def copy_invited_back(apps, schema_editor):
    db_alias = schema_editor.connection.alias
    InvitedReferee = apps.get_model("competition", "InvitedReferee")
    for row in InvitedReferee.objects.using(db_alias).select_related(
        "invitation", "application"
    ):
        row.invitation.invited.add(row.application)
        if row.role == HEAD_REFEREE:
            row.invitation.head_referee_id = row.application.user_id
            row.invitation.save(update_fields=["head_referee"])


class Migration(migrations.Migration):
    dependencies = [
        ("competition", "0012_category_admins_address_permissions"),
        ("referee", "0010_referee_optional_phone_mobile"),
    ]

    operations = [
        migrations.CreateModel(
            name="InvitedReferee",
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
                    "role",
                    models.CharField(
                        choices=[
                            ("referee", "Referee"),
                            ("head_referee", "Head referee"),
                            ("observer", "Observer"),
                            ("candidate", "Candidate"),
                            ("exam_candidate", "Exam candidate"),
                        ],
                        default="referee",
                        max_length=20,
                        verbose_name="Role",
                    ),
                ),
                (
                    "application",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="invited_as",
                        to="competition.application",
                        verbose_name="Application",
                    ),
                ),
                (
                    "invitation",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="invited_referees",
                        to="competition.invitation",
                        verbose_name="Invitation",
                    ),
                ),
            ],
            options={
                "verbose_name": "Invited referee",
                "verbose_name_plural": "Invited referees",
                "constraints": [
                    models.UniqueConstraint(
                        fields=("invitation", "application"),
                        name="unique_invited_application",
                    ),
                    models.UniqueConstraint(
                        condition=models.Q(("role", "head_referee")),
                        fields=("invitation",),
                        name="one_head_referee_per_invitation",
                        violation_error_message=(
                            "Only one head referee can be selected."
                        ),
                    ),
                ],
            },
        ),
        migrations.RunPython(copy_invited, copy_invited_back),
        migrations.RemoveField(
            model_name="invitation",
            name="invited",
        ),
        migrations.AddField(
            model_name="invitation",
            name="invited",
            field=models.ManyToManyField(
                blank=True,
                related_name="invitation",
                related_query_name="invitation",
                through="competition.InvitedReferee",
                to="competition.application",
                verbose_name="Invited",
            ),
        ),
        migrations.RemoveField(
            model_name="invitation",
            name="head_referee",
        ),
        migrations.RemoveField(
            model_name="competition",
            name="head_referee",
        ),
        migrations.RemoveField(
            model_name="application",
            name="role",
        ),
    ]
