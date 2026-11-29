"""
Registrations now wait for approval only once their address is confirmed.
Those that were already waiting stay in the list: their address counts as
confirmed, as it would have been on approval.
"""

from django.db import migrations


def confirm_waiting(apps, schema_editor):
    Account = apps.get_model("accounts", "Account")
    waiting = (
        Account.objects.filter(user__is_active=False, approved=None)
        .exclude(user__email="")
        .select_related("user")
    )
    for account in waiting:
        account.confirmed_email = account.user.email
        account.save(update_fields=["confirmed_email"])


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0004_password_link_sent"),
    ]

    operations = [
        migrations.RunPython(confirm_waiting, migrations.RunPython.noop),
    ]
