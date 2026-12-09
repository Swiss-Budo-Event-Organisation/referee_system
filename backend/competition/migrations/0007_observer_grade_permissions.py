"""
The observer groups of the categories grant the permission to view and
change grades: admins and head referees need it to grade (see
competition.grades).
"""

from django.contrib.auth.management import create_permissions
from django.db import migrations

CODENAMES = ["view_grade", "change_grade"]


def add_grade_permissions(apps, schema_editor):
    db_alias = schema_editor.connection.alias
    # Permissions are normally created after all migrations ran (post_migrate).
    app_config = apps.get_app_config("competition")
    app_config.models_module = True
    create_permissions(app_config, apps=apps, verbosity=0, using=db_alias)
    app_config.models_module = None

    Permission = apps.get_model("auth", "Permission")
    Group = apps.get_model("auth", "Group")
    permissions = list(
        Permission.objects.using(db_alias).filter(
            content_type__app_label="competition", codename__in=CODENAMES
        )
    )
    for group in (
        Group.objects.using(db_alias)
        .filter(observed_categories__isnull=False)
        .distinct()
    ):
        group.permissions.add(*permissions)


def remove_grade_permissions(apps, schema_editor):
    db_alias = schema_editor.connection.alias
    Permission = apps.get_model("auth", "Permission")
    Group = apps.get_model("auth", "Group")
    permissions = Permission.objects.using(db_alias).filter(
        content_type__app_label="competition", codename__in=CODENAMES
    )
    for group in (
        Group.objects.using(db_alias)
        .filter(observed_categories__isnull=False)
        .distinct()
    ):
        group.permissions.remove(*permissions)


class Migration(migrations.Migration):
    dependencies = [
        ("competition", "0006_event_deleted_at"),
    ]

    operations = [
        migrations.RunPython(add_grade_permissions, remove_grade_permissions),
    ]
