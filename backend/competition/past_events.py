"""
The past events: those that have started, the latest first.

A competition of a past event has open attendance data while a referee
invited in the invitation sent last has no attendance yet, i.e. is neither
marked as attended, no show nor cancelled (see competition.attendance).
Referees added to the attendance always have one.

The list may show only the events with open attendance data the user is
the head referee of (`attendance=mine`) or, for staff members, those of
every head referee (`attendance=all`). Every event lists its competitions
with open attendance data that the user may confirm: staff members see
all of them, head referees their own; with `attendance=mine` everyone sees
only their own. The other criteria are in `search_past_events`.
"""

from django.db.models import Count
from django.db.models import Exists
from django.db.models import IntegerField
from django.db.models import OuterRef
from django.db.models import Prefetch
from django.db.models import Q
from django.db.models import QuerySet
from django.db.models import Subquery
from django.db.models.functions import Coalesce
from django.utils import timezone
from django.utils.dateparse import parse_date
from django.utils.translation import gettext as _
from rest_framework.exceptions import PermissionDenied
from rest_framework.exceptions import ValidationError

from competition.attendance import STATUS_OF
from competition.grades import is_staff
from competition.models import Competition
from competition.models import CompetitionCategory
from competition.models import Event
from competition.models import Invitation
from competition.models import InvitedReferee

MINE = "mine"
ALL = "all"

LOCATION_FIELDS = [
    "location__name",
    "location__description",
    "location__address__street",
    "location__address__house_number",
    "location__address__area_code",
    "location__address__city",
    "location__address__country",
]

TEXT_FIELDS = [
    "name",
    "info",
    "slug",
    "competitions__info",
    "competitions__category__name",
    *LOCATION_FIELDS,
]


def past_events() -> QuerySet[Event]:
    """
    The events that have started, the latest first, each with whether the
    attendance of all its started competitions is recorded
    (`attendance_complete`), whoever their head referee is.
    """
    open_days = with_attendance_state(
        Competition.objects.filter(event=OuterRef("pk"), start__lte=timezone.now())
    ).filter(open_attendance__gt=0)
    return (
        Event.objects.filter(start__lt=timezone.now())
        .exclude(status=Event.Status.DELETED)
        .annotate(attendance_complete=~Exists(open_days))
        .select_related("location")
        .order_by("-start", "-pk")
    )


def with_attendance_state(competitions: QuerySet[Competition]) -> QuerySet:
    """
    The competitions annotated with the invitation sent last
    (`latest_invitation`), the user id of its head referee
    (`head_referee_user`) and how many of its referees have no attendance
    yet (`open_attendance`).
    """
    latest = Invitation.objects.filter(
        competition=OuterRef("pk"), sent__isnull=False
    ).order_by("-sent")
    invited = InvitedReferee.objects.filter(invitation=OuterRef("latest_invitation"))
    open_count = (
        invited.exclude(application__status__in=STATUS_OF.values())
        .order_by()
        .values("invitation")
        .annotate(count=Count("pk"))
        .values("count")
    )
    head = invited.filter(role=InvitedReferee.Role.HEAD_REFEREE)
    return competitions.annotate(
        latest_invitation=Subquery(latest.values("pk")[:1]),
    ).annotate(
        head_referee_user=Subquery(head.values("application__user__user")[:1]),
        head_referee_first_name=Subquery(
            head.values("application__user__user__first_name")[:1]
        ),
        head_referee_last_name=Subquery(
            head.values("application__user__user__last_name")[:1]
        ),
        head_referee_username=Subquery(
            head.values("application__user__user__username")[:1]
        ),
        open_attendance=Coalesce(Subquery(open_count, output_field=IntegerField()), 0),
    )


def open_competitions(user, only_own: bool) -> QuerySet[Competition]:
    """
    The started competitions with open attendance data that the user may
    confirm, the earliest first: all for staff members unless `only_own`,
    else those the user is the head referee of.
    """
    competitions = with_attendance_state(
        Competition.objects.filter(start__lte=timezone.now())
    ).filter(open_attendance__gt=0)
    if only_own or not is_staff(user):
        competitions = competitions.filter(head_referee_user=user.pk)
    return competitions.order_by("start", "pk")


def _every_word_somewhere(term: str, fields: list[str]) -> Q:
    """Each word of the term appears in one of the fields, ignoring case."""
    condition = Q()
    for word in term.split():
        anywhere = Q()
        for field in fields:
            anywhere |= Q(**{f"{field}__icontains": word})
        condition &= anywhere
    return condition


def _date(params, name):
    value = params.get(name, "").strip()
    if not value:
        return None
    date = parse_date(value)
    if date is None:
        raise ValidationError({name: [_("Enter a date as YYYY-MM-DD.")]})
    return date


def _categories(params) -> list[int]:
    ids = []
    for value in params.getlist("category"):
        try:
            ids.append(int(value))
        except ValueError:
            raise ValidationError(
                {"category": [_("Unknown category %(value)r.") % {"value": value}]}
            ) from None
    known = set(
        CompetitionCategory.objects.filter(pk__in=ids).values_list("pk", flat=True)
    )
    unknown = [pk for pk in ids if pk not in known]
    if unknown:
        raise ValidationError(
            {"category": [_("Unknown category %(value)r.") % {"value": unknown[0]}]}
        )
    return ids


def attendance_mode(user, params) -> str | None:
    """
    The `attendance` parameter: None, MINE or ALL. Only staff members may
    see the open attendance data of every head referee.
    """
    mode = params.get("attendance", "").strip() or None
    if mode not in (None, MINE, ALL):
        raise ValidationError(
            {"attendance": [_("Unknown value %(value)r.") % {"value": mode}]}
        )
    if mode == ALL and not is_staff(user):
        raise PermissionDenied(
            _("Only members of the commission may see the attendance of all.")
        )
    return mode


def search_past_events(events: QuerySet[Event], user, params) -> QuerySet[Event]:
    """
    The past events matching the query parameters, each with the
    competitions with open attendance data the user may confirm in
    `open_competitions`:

    - `attendance`: `mine` or `all`, see the module docstring.
    - `search`: every word appears in the event, its competitions, their
      categories or its location.
    - `start_after`, `start_before`: the event starts on or after, and on
      or before, the date (YYYY-MM-DD).
    - `location`: every word appears in the location's name, description
      or address.
    - `category`: a competition of the event has one of the categories,
      the parameter may be repeated.
    """
    mode = attendance_mode(user, params)
    competitions = open_competitions(user, only_own=mode == MINE)
    if mode is not None:
        events = events.filter(pk__in=competitions.values("event"))

    start_after = _date(params, "start_after")
    start_before = _date(params, "start_before")
    if start_after and start_before and start_after > start_before:
        raise ValidationError({"start_before": [_("The end lies before the start.")]})
    if start_after:
        events = events.filter(start__date__gte=start_after)
    if start_before:
        events = events.filter(start__date__lte=start_before)
    location = params.get("location", "").strip()
    if location:
        events = events.filter(_every_word_somewhere(location, LOCATION_FIELDS))
    categories = _categories(params)
    if categories:
        events = events.filter(
            pk__in=Competition.objects.filter(category__in=categories).values("event")
        )
    search = params.get("search", "").strip()
    if search:
        # Searching the competitions may find an event more than once.
        events = events.filter(
            pk__in=Event.objects.filter(
                _every_word_somewhere(search, TEXT_FIELDS)
            ).values("pk")
        )
    return events.prefetch_related(
        Prefetch("competitions", queryset=competitions, to_attr="open_competitions")
    )
