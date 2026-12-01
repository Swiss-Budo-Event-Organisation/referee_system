"""
Attendance and grades of the referees of an event.

Once a competition (tournament day) has started, its head referee and staff
members confirm which of the invited referees attended: their application
becomes participated or no show. A referee who attended any day of the
event may get one grade for the whole event, a decimal number from 1 to 10
with up to two decimal places. Not every referee gets one. An exam taken at
the event links to that grade instead of getting one of its own, so only
one grade is recorded; exams held outside an event link to a grade without
an event.

Who may do what with a grade:

- Every logged-in user may read the grades themselves and who entered them.
- Head referees of the event and staff members may enter, change and
  delete them, but nobody may grade themselves. Grades of exams held
  outside an event are for staff members and the examiners of the exam.
- The administrative note may be read and changed by the admins of the
  event's categories, its head referees and staff members.
- The note from the head referee may be read by the graded referee, the
  head referees of the event, the admins of its categories and staff
  members; those who may grade may change it.
- The personal note is the graded referee's own: only they may read and
  change it.
"""

from decimal import Decimal

from django.db.models import QuerySet
from django.utils import timezone
from django.utils.translation import gettext as _

from accounts.permissions import is_privileged
from competition.invitations import head_referee
from competition.models import Application
from competition.models import Competition
from competition.models import Event
from competition.models import Grade
from referee.models import Referee
from referee.permissions import can_examine

Status = Application.Status

MIN_GRADE = Decimal("1")
MAX_GRADE = Decimal("10")


def _active(user) -> bool:
    return user is not None and user.is_authenticated and user.is_active


def is_staff(user) -> bool:
    """Kept for the callers here; see ``accounts.permissions.is_privileged``."""
    return is_privileged(user)


def head_referee_competitions(user, event: Event) -> list[Competition]:
    """The competitions of the event the user is the head referee of."""
    if not _active(user):
        return []
    return [
        competition
        for competition in event.competitions.all()
        if (referee := head_referee(competition)) is not None
        and referee.user_id == user.pk
    ]


def is_head_referee_of_event(user, event: Event) -> bool:
    return bool(head_referee_competitions(user, event))


def can_confirm_attendance(user, competition: Competition) -> bool:
    """
    May the user confirm the attendance at the competition? Its head referee
    and staff members may, once the competition has started.
    """
    if not _active(user) or competition.start > timezone.now():
        return False
    if is_staff(user):
        return True
    referee = head_referee(competition)
    return referee is not None and referee.user_id == user.pk


def attended(referee: Referee, event: Event) -> bool:
    """Did the referee attend at least one day of the event?"""
    return Application.objects.filter(
        user=referee, competition__event=event, status=Status.PARTICIPATED
    ).exists()


def can_grade(user, event: Event, referee: Referee) -> bool:
    """
    May the user enter or change the grade of the referee at the event? Head
    referees of the event and staff members may, but not for themselves.
    """
    if not _active(user) or referee.user_id == user.pk:
        return False
    return is_staff(user) or is_head_referee_of_event(user, event)


def can_change_grade(user, grade: Grade) -> bool:
    """
    May the user change or delete the grade? See can_grade for grades of an
    event; grades of exams outside an event are for staff members and the
    examiners of the exam's license.
    """
    if grade.event is not None:
        return can_grade(user, grade.event, grade.referee)
    if not _active(user) or grade.referee.user_id == user.pk:
        return False
    return is_staff(user) or any(
        can_examine(user, exam.license) for exam in grade.examinations.all()
    )


def grade_problem(event: Event, referee: Referee) -> str | None:
    """Why the referee can't get a grade for the event, or None if they can."""
    if not attended(referee, event):
        return _("Only referees who attended the event can get a grade.")
    return None


def is_event_admin(user, event: Event | None) -> bool:
    """Staff members and the admins of one of the event's categories."""
    if not _active(user):
        return False
    if is_staff(user):
        return True
    return event is not None and user.has_perm("competition.change_event", event)


def can_edit_admin_note(user, event: Event | None) -> bool:
    """The admins of the event, its head referees and staff members."""
    if is_event_admin(user, event):
        return True
    return event is not None and is_head_referee_of_event(user, event)


def can_see_admin_note(user, grade: Grade) -> bool:
    return can_edit_admin_note(user, grade.event)


def can_see_feedback_note(user, grade: Grade) -> bool:
    if not _active(user):
        return False
    return (
        grade.referee.user_id == user.pk
        or grade.entered_by_id == user.pk
        or can_edit_admin_note(user, grade.event)
    )


def can_edit_personal_note(user, grade: Grade) -> bool:
    return _active(user) and grade.referee.user_id == user.pk


def visible_grades(user) -> QuerySet[Grade]:
    """The grades the user may read: every grade for a logged-in user."""
    if not _active(user):
        return Grade.objects.none()
    return (
        Grade.objects.select_related("event", "referee__user", "entered_by")
        .prefetch_related("examinations__license")
        .order_by("-event__start", "referee__user__last_name", "pk")
    )
