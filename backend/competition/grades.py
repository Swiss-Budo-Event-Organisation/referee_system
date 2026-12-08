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
- Head referees of the event and staff members may enter and change
  them, but nobody may grade themselves. Grades of exams held
  outside an event are for staff members and the examiners of the exam.
- The administrative note may be read and changed by the admins of the
  event's categories, its head referees and staff members.
- The note from the head referee may be read by the graded referee, the
  head referees of the event, the admins of its categories and staff
  members; those who may grade may change it.
- The personal note is the graded referee's own: only they may read and
  change it.
- Grades and exams can be changed for EDIT_WINDOW after they were
  recorded. After that, only staff members may change them; the personal
  note can always be changed.
- Only users with Django's delete permission (competition.delete_grade)
  may delete a grade. Deleting only marks it deleted (see
  helper.models.SoftDeleteModel); superusers restore it in the Django
  admin.
"""

from datetime import timedelta
from decimal import Decimal

from django.db.models import Exists
from django.db.models import OuterRef
from django.db.models import QuerySet
from django.utils import timezone
from django.utils.translation import gettext as _

from accounts.permissions import is_privileged
from competition.invitations import head_referee_user_id
from competition.invitations import with_head_referee_user
from competition.models import Application
from competition.models import Competition
from competition.models import CompetitionCategory
from competition.models import Event
from competition.models import Grade
from referee.models import Referee
from referee.permissions import can_examine

Status = Application.Status

MIN_GRADE = Decimal("1")
MAX_GRADE = Decimal("10")

# How long after they were recorded others than staff may change grades and
# exams.
EDIT_WINDOW = timedelta(weeks=4)


def _active(user) -> bool:
    return user is not None and user.is_authenticated and user.is_active


def is_staff(user) -> bool:
    """Kept for the callers here; see ``accounts.permissions.is_privileged``."""
    return is_privileged(user)


def is_locked(user, recorded) -> bool:
    """
    Is the grade or exam `recorded` read-only for the user? It is once
    EDIT_WINDOW has passed since it was created, except for staff members.
    None (nothing recorded yet) is never locked.
    """
    if recorded is None or recorded.created is None:
        return False
    return recorded.created <= timezone.now() - EDIT_WINDOW and not is_staff(user)


def head_referee_competitions(user, event: Event) -> list[Competition]:
    """The competitions of the event the user is the head referee of."""
    if not _active(user):
        return []
    return [
        competition
        for competition in event.competitions.all()
        if head_referee_user_id(competition) == user.pk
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
    return head_referee_user_id(competition) == user.pk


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
    May the user change the grade? See can_grade for grades of an event;
    grades of exams outside an event are for staff members and the
    examiners of the exam's license. See is_locked for older grades.
    """
    if is_locked(user, grade):
        return False
    if grade.event is not None:
        if not _active(user) or grade.referee.user_id == user.pk:
            return False
        return is_staff(user) or _heads_event_of(user, grade)
    if not _active(user) or grade.referee.user_id == user.pk:
        return False
    return is_staff(user) or any(
        can_examine(user, exam.license) for exam in grade.examinations.all()
    )


def can_delete_grade(user, grade: Grade) -> bool:
    """See the module docstring: Django's delete permission."""
    return _active(user) and user.has_perm("competition.delete_grade")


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


def _heads_event_of(user, grade: Grade) -> bool:
    """Is the user a head referee of the grade's event? See with_user_roles."""
    if hasattr(grade, "user_heads_event"):
        return grade.user_heads_event
    return grade.event is not None and is_head_referee_of_event(user, grade.event)


def _admins_event_of(user, grade: Grade) -> bool:
    """is_event_admin for the grade's event. See with_user_roles."""
    if not hasattr(grade, "user_admins_event"):
        return is_event_admin(user, grade.event)
    if not _active(user):
        return False
    return is_staff(user) or (
        grade.user_admins_event and user.has_perm("competition.change_event")
    )


def can_see_admin_note(user, grade: Grade) -> bool:
    """See can_edit_admin_note."""
    if _admins_event_of(user, grade):
        return True
    return grade.event is not None and _active(user) and _heads_event_of(user, grade)


def can_change_admin_note(user, grade: Grade) -> bool:
    """See can_edit_admin_note and is_locked."""
    return can_see_admin_note(user, grade) and not is_locked(user, grade)


def can_see_feedback_note(user, grade: Grade) -> bool:
    if not _active(user):
        return False
    return (
        grade.referee.user_id == user.pk
        or grade.entered_by_id == user.pk
        or can_see_admin_note(user, grade)
    )


def can_edit_personal_note(user, grade: Grade) -> bool:
    return _active(user) and grade.referee.user_id == user.pk


def with_user_roles(grades: QuerySet[Grade], user) -> QuerySet[Grade]:
    """
    Annotate whether the user is a head referee of the grade's event
    (`user_heads_event`) and in the admin group of one of its categories
    (`user_admins_event`), in the same query, so the checks above need no
    query per grade. They are only true for this user.
    """
    if not _active(user):
        return grades
    heads = with_head_referee_user(
        Competition.objects.filter(event=OuterRef("event"))
    ).filter(head_referee_user=user.pk)
    admins = CompetitionCategory.objects.filter(
        competition__event=OuterRef("event"), admins__in=user.groups.all()
    )
    return grades.annotate(
        user_heads_event=Exists(heads), user_admins_event=Exists(admins)
    )


def visible_grades(user) -> QuerySet[Grade]:
    """The grades the user may read: every grade for a logged-in user."""
    if not _active(user):
        return Grade.objects.none()
    grades = (
        Grade.objects.select_related("event", "referee__user", "entered_by")
        .prefetch_related("examinations__license")
        .order_by("-event__start", "referee__user__last_name", "pk")
    )
    return with_user_roles(grades, user)
