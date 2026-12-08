"""
Records the logins made before allauth.usersessions was installed, so that
logging out the other sessions (accounts.other_sessions) ends them too.
allauth only records the sessions of new logins.

Their address and browser are not known: they are recorded as 0.0.0.0 and
an empty user agent.
"""

from importlib import import_module

from django.conf import settings
from django.contrib.sessions.backends.db import SessionStore as DatabaseSessionStore
from django.db import migrations
from django.utils import timezone


def record_existing_sessions(apps, schema_editor):
    store_class = import_module(settings.SESSION_ENGINE).SessionStore
    if not issubclass(store_class, DatabaseSessionStore):
        # Other stores can't be searched for the sessions of a user.
        return
    Session = apps.get_model("sessions", "Session")
    User = apps.get_model(*settings.AUTH_USER_MODEL.split("."))
    UserSession = apps.get_model("usersessions", "UserSession")
    user_ids = set(User.objects.values_list("pk", flat=True))
    recorded = set(UserSession.objects.values_list("session_key", flat=True))
    store = store_class()
    records = []
    sessions = Session.objects.filter(expire_date__gt=timezone.now())
    for session in sessions.iterator():
        if session.session_key in recorded:
            continue
        user_id = store.decode(session.session_data).get("_auth_user_id")
        try:
            user_id = int(user_id)
        except (TypeError, ValueError):
            continue
        if user_id in user_ids:
            records.append(
                UserSession(
                    user_id=user_id,
                    session_key=session.session_key,
                    ip="0.0.0.0",  # noqa: S104 - an unknown address, not a bind
                    user_agent="",
                )
            )
    UserSession.objects.bulk_create(records, batch_size=500)


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0003_account_deleted"),
        ("sessions", "0001_initial"),
        ("usersessions", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(record_existing_sessions, migrations.RunPython.noop),
    ]
