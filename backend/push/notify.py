"""
Push notifications to the devices users turned them on for (see
push.models.PushSubscription).

Users choose in their profile which kinds they get (push.models.Notification,
found here by its key):

- invitations: an invitation to a competition was sent to them;
- applications: someone else changed the status of their application;
- pending accounts: a registration now awaits approval, for those who may
  approve accounts;
- attendance: the attendance at a competition they are the head referee of
  is still open some days after the event (see attendance_open, sent daily
  by push.tasks.remind_open_attendance).

Like the e-mails, each message is written in the language of its recipient
and goes out once the changes are saved. Nothing is sent while push
notifications are off, i.e. the VAPID settings are empty.
"""

from collections import defaultdict
from collections.abc import Callable
from collections.abc import Iterable
from datetime import date
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.models import User
from django.db import transaction
from django.utils import formats
from django.utils import timezone
from django.utils import translation
from django.utils.translation import gettext_lazy as _
from django.utils.translation import ngettext

from accounts.models import pending_users
from accounts.models import user_language
from accounts.permissions import approvers
from competition.models import Application
from competition.models import Competition
from competition.past_events import with_attendance_state
from push.models import Notification
from push.models import PushSubscription

# The keys of the kinds of notification (see push.models.Notification).
INVITATIONS = "invitations"
APPLICATIONS = "applications"
PENDING_ACCOUNTS = "pending_accounts"
ATTENDANCE = "attendance"

# Where a notification leads to in the frontend.
APPLICATIONS_URL = "/applications"
PENDING_ACCOUNTS_URL = "/users/pending"
ATTENDANCE_URL = "/competitions/{pk}/attendance"

# How many days after the event head referees are reminded of open
# attendance.
ATTENDANCE_REMINDER_DAYS = 5


def enabled() -> bool:
    """Whether the server has the keys to send push notifications."""
    return bool(
        settings.VAPID_PUBLIC_KEY
        and settings.VAPID_PRIVATE_KEY
        and settings.VAPID_SUBJECT
    )


def notify(users: Iterable[User], key: str, message: Callable[[User], dict]) -> int:
    """
    Queue a notification of the kind with this key to every device of the
    given users who subscribed to it (and may get it). `message` returns the
    title, body and url of a user's notification; it is called in their
    language. Returns the number of users notified.
    """
    if not enabled():
        return 0
    kind = Notification.objects.filter(key=key).first()
    if kind is None:
        return 0
    candidates = {user.pk: user for user in users if user is not None}
    subscribed = set(
        kind.subscribers.filter(pk__in=candidates).values_list("pk", flat=True)
    )
    recipients = {
        pk: user
        for pk, user in candidates.items()
        if pk in subscribed and user.is_active and kind.allowed(user)
    }
    devices = defaultdict(list)
    for pk, user_id in PushSubscription.objects.filter(user__in=recipients).values_list(
        "pk", "user_id"
    ):
        devices[user_id].append(pk)
    for user_id, subscriptions in devices.items():
        user = recipients[user_id]
        with translation.override(user_language(user)):
            payload = {key: str(value) for key, value in message(user).items()}
        payload.setdefault("tag", key)
        _queue(subscriptions, payload)
    return len(devices)


def _queue(subscriptions: list[int], payload: dict) -> None:
    from push.tasks import send_push

    transaction.on_commit(lambda: send_push.delay(subscriptions, payload))


def _when(competition: Competition) -> str:
    return formats.date_format(
        timezone.localtime(competition.start), "SHORT_DATE_FORMAT"
    )


def invited(applications: Iterable[Application]) -> int:
    """The referees of these applications were sent an invitation."""

    def message(application):
        competition = application.competition

        def build(_user):
            return {
                "title": _("New invitation"),
                "body": _("You are invited to %(event)s on %(date)s.")
                % {"event": competition.event.name, "date": _when(competition)},
                "url": APPLICATIONS_URL,
                "tag": f"invitation-{competition.pk}",
            }

        return build

    return sum(
        notify([application.user.user], INVITATIONS, message(application))
        for application in applications
    )


def status_changed(application: Application, by: User | None = None) -> int:
    """
    Someone changed the status of the application. Referees are not told
    about the changes they make themselves.
    """
    user = application.user.user
    if by is not None and by.pk == user.pk:
        return 0
    competition = application.competition

    def message(_user):
        return {
            "title": _("Application updated"),
            "body": _("%(event)s on %(date)s: %(status)s")
            % {
                "event": competition.event.name,
                "date": _when(competition),
                "status": application.get_status_display(),
            },
            "url": APPLICATIONS_URL,
            "tag": f"application-{application.pk}",
        }

    return notify([user], APPLICATIONS, message)


def accounts_pending() -> int:
    """A registration was confirmed and now awaits approval."""
    count = pending_users().count()
    if count == 0:
        return 0

    def message(_user):
        return {
            "title": _("Accounts awaiting approval"),
            "body": ngettext(
                "%(count)d account awaits approval.",
                "%(count)d accounts await approval.",
                count,
            )
            % {"count": count},
            "url": PENDING_ACCOUNTS_URL,
        }

    return notify(approvers(), PENDING_ACCOUNTS, message)


def attendance_open(today: date | None = None) -> int:
    """
    Remind the head referees of the competitions whose attendance is still
    open ATTENDANCE_REMINDER_DAYS days after their event ended (today, in the
    local time zone). Each is reminded once, on that day; an event without
    an end ends on the day it starts. Returns the number of reminders.
    """
    if not enabled():
        return 0
    today = today or timezone.localdate()
    ended = today - timedelta(days=ATTENDANCE_REMINDER_DAYS)
    competitions = (
        with_attendance_state(
            Competition.objects.filter(start__lte=timezone.now()).select_related(
                "event"
            )
        )
        .filter(open_attendance__gt=0, head_referee_user__isnull=False)
        .order_by("start", "pk")
    )
    users = {
        user.pk: user
        for user in User.objects.filter(
            pk__in=[c.head_referee_user for c in competitions]
        ).select_related("account")
    }
    count = 0
    for competition in competitions:
        event = competition.event
        if timezone.localdate(event.end or event.start) != ended:
            continue

        def message(_user, competition=competition):
            return {
                "title": _("Attendance still open"),
                "body": _("Please confirm the attendance at %(event)s on %(date)s.")
                % {"event": competition.event.name, "date": _when(competition)},
                "url": ATTENDANCE_URL.format(pk=competition.pk),
                "tag": f"attendance-{competition.pk}",
            }

        count += notify([users.get(competition.head_referee_user)], ATTENDANCE, message)
    return count
