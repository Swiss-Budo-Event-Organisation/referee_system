from celery import shared_task
from django.core import mail


@shared_task
def send_mails(messages: list[mail.EmailMessage]):
    connection = mail.get_connection()
    connection.send_messages(messages)


@shared_task
def send_invitation_mails(invitation_id: int):
    """E-mail a sent invitation to everyone it concerns."""
    from competition.invitations import invitation_mails
    from competition.models import Invitation

    invitation = Invitation.objects.select_related(
        "competition__event__location__address", "sender__account"
    ).get(pk=invitation_id)
    messages = invitation_mails(invitation)
    if messages:
        mail.get_connection().send_messages(messages)


# Events are archived this many months after they ended.
ARCHIVE_AFTER_MONTHS = 6


def months_before(moment, months: int):
    """The same day and time `months` months earlier, the last day of the
    month if that month is shorter."""
    import calendar

    month = moment.month - months
    year = moment.year + (month - 1) // 12
    month = (month - 1) % 12 + 1
    day = min(moment.day, calendar.monthrange(year, month)[1])
    return moment.replace(year=year, month=month, day=day)


@shared_task
def archive_past_events() -> int:
    """
    Archive the events that ended ARCHIVE_AFTER_MONTHS months ago or longer
    and whose attendance is recorded (see competition.past_events). Deleted
    and archived events stay as they are. Runs weekly, see
    CELERY_BEAT_SCHEDULE. Returns how many were archived.
    """
    from django.db.models.functions import Coalesce
    from django.utils import timezone

    from competition.models import Event
    from competition.past_events import past_events

    cutoff = months_before(timezone.now(), ARCHIVE_AFTER_MONTHS)
    events = (
        past_events()
        .exclude(status=Event.Status.ARCHIVED)
        .alias(ended=Coalesce("end", "start"))
        .filter(ended__lte=cutoff, attendance_complete=True)
    )
    return Event.objects.filter(
        pk__in=list(events.values_list("pk", flat=True))
    ).update(status=Event.Status.ARCHIVED, modified=timezone.now())
