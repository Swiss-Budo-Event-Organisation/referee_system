"""
Attendance and grades of the referees of an event.

Once a competition (tournament day) has started, its head referee and staff
members confirm which of the invited referees attended: their application
becomes participated or no show. A referee who attended any day of the
event may get one grade for the whole event, a decimal number from 1 to 10
with up to two decimal places. Not every referee gets one, and referees who
passed an exam at the event don't get one, as the exam already has its own
grade.

Who may do what with a grade:

- Every logged-in user may read the grades themselves and who entered them.
- Head referees of the event and staff members may enter, change and
  delete them, but nobody may grade themselves.
- The administrative note is for the admins of the event's categories and
  staff members only; they alone may read and change it.
- The note from the head referee may be read by the graded referee, the
  head referees of the event and staff members; those who may grade may
  change it.
- The personal note is the graded referee's own: only they may read and
  change it.
"""

from decimal import Decimal

from django.db import transaction
from django.db.models import QuerySet
from django.utils import timezone

from competition.invitations import head_referee
from competition.invitations import latest_sent
from competition.models import Application
from competition.models import Competition
from competition.models import Event
from competition.models import Grade
from referee.models import Examination
from referee.models import Referee

Status = Application.Status

MIN_GRADE = Decimal("1")
MAX_GRADE = Decimal("10")

# The statuses of invited applications once the attendance is confirmed, or
# before (invited).
ATTENDANCE_STATUSES = frozenset({Status.INVITED, Status.PARTICIPATED, Status.NOSHOW})


def _active(user) -> bool:
    return user.is_authenticated and user.is_active


def is_staff(user) -> bool:
    return _active(user) and (user.is_staff or user.is_superuser)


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


def passed_exam_at(referee: Referee, event: Event) -> Examination | None:
    """An exam the referee passed during the event, if there is one."""
    start = timezone.localdate(event.start)
    end = timezone.localdate(event.end) if event.end is not None else start
    return (
        referee.exams.filter(passed=True, date__gte=start, date__lte=end)
        .order_by("date")
        .first()
    )


def can_grade(user, event: Event, referee: Referee) -> bool:
    """
    May the user enter or change the grade of the referee at the event? Head
    referees of the event and staff members may, but not for themselves.
    """
    if not _active(user) or referee.user_id == user.pk:
        return False
    return is_staff(user) or is_head_referee_of_event(user, event)


def grade_problem(event: Event, referee: Referee) -> str | None:
    """Why the referee can't get a grade for the event, or None if they can."""
    if not attended(referee, event):
        return "Only referees who attended the event can get a grade."
    if passed_exam_at(referee, event) is not None:
        return (
            "The referee passed an exam at this event; only the exam grade is recorded."
        )
    return None


def is_event_admin(user, event: Event) -> bool:
    """Staff members and the admins of one of the event's categories."""
    if not _active(user):
        return False
    return is_staff(user) or user.has_perm("competition.change_event", event)


def can_see_admin_note(user, grade: Grade) -> bool:
    return is_event_admin(user, grade.event)


def can_see_feedback_note(user, grade: Grade) -> bool:
    if not _active(user):
        return False
    return (
        grade.referee.user_id == user.pk
        or is_staff(user)
        or grade.entered_by_id == user.pk
        or is_head_referee_of_event(user, grade.event)
    )


def can_edit_personal_note(user, grade: Grade) -> bool:
    return _active(user) and grade.referee.user_id == user.pk


def visible_grades(user) -> QuerySet[Grade]:
    """The grades the user may read: every grade for a logged-in user."""
    if not _active(user):
        return Grade.objects.none()
    return Grade.objects.select_related(
        "event", "referee__user", "entered_by"
    ).order_by("-event__start", "referee__user__last_name", "pk")


def attendance_rows(competition: Competition):
    """
    The referees invited in the invitation sent last for the competition,
    with their role and application, the head referee first.
    """
    invitation = latest_sent(competition)
    if invitation is None:
        return []
    rows = invitation.invited_referees.select_related(
        "application__user__user"
    ).order_by(
        "application__user__user__last_name", "application__user__user__first_name"
    )
    order = {"head_referee": 0}
    return sorted(rows, key=lambda row: order.get(row.role, 1))


class AttendanceError(Exception):
    """The attendance can't be saved; `errors` says why, by referee."""

    def __init__(self, errors: list[str]):
        super().__init__("; ".join(errors))
        self.errors = errors


def _status(attended: bool | None) -> int:
    if attended is None:
        return Status.INVITED
    return Status.PARTICIPATED if attended else Status.NOSHOW


@transaction.atomic
def save_attendance(competition: Competition, entries: list[dict], user) -> None:
    """
    Save the attendance of the invited referees and their grades for the
    event, all or nothing. See AttendanceEntrySerializer for the entries.
    Who entered a grade changes only when the grade itself changes.
    """
    event = competition.event
    rows = {row.application_id: row for row in attendance_rows(competition)}
    errors = []

    for entry in entries:
        row = rows.get(entry["application"])
        if row is None:
            raise AttendanceError(["A referee was not invited to this competition."])
        application = row.application
        status = _status(entry["attended"])
        if application.status != status:
            application.status = status
            application.save(update_fields=["status", "modified"])

    may_admin = is_event_admin(user, event)
    for entry in entries:
        referee = rows[entry["application"]].application.user
        error = _save_grade(event, referee, entry, user, may_admin)
        if error is not None:
            errors.append(f"{referee.name}: {error}")

    # Referees no longer attending any day of the event lose their grade
    # only if it was removed on purpose.
    for row in rows.values():
        referee = row.application.user
        if (
            not attended(referee, event)
            and event.grades.filter(referee=referee).exists()
        ):
            errors.append(
                f"{referee.name}: Remove the grade of referees who did not attend."
            )

    if errors:
        transaction.set_rollback(True)
        raise AttendanceError(sorted(set(errors)))


def _save_grade(event, referee, entry, user, may_admin) -> str | None:
    """Save the grade of one entry. Returns what's wrong, if anything."""
    if not {"grade", "feedback_note", "admin_note"} & entry.keys():
        return None
    grade = Grade.objects.filter(event=event, referee=referee).first()
    old_value = grade.grade if grade is not None else None
    value = entry.get("grade", old_value)
    may_grade = can_grade(user, event, referee)

    if value is None:
        if grade is None:
            if entry.get("feedback_note") or entry.get("admin_note"):
                return "Enter a grade to add notes."
            return None
        if not may_grade:
            return "You may not grade this referee."
        grade.delete()
        return None

    new_value = grade is None or value != old_value
    feedback = entry.get("feedback_note")
    new_feedback = feedback is not None and feedback != (
        grade.feedback_note if grade is not None else ""
    )
    if (new_value or new_feedback) and not may_grade:
        return "You may not grade this referee."
    admin_note = entry.get("admin_note")
    new_admin_note = admin_note is not None and admin_note != (
        grade.admin_note if grade is not None else ""
    )
    if new_admin_note and not may_admin:
        return "Only admins and staff members may write the administrative note."
    if not (new_value or new_feedback or new_admin_note):
        return None

    if new_value:
        problem = grade_problem(event, referee)
        if problem is not None:
            return problem
    if grade is None:
        grade = Grade(event=event, referee=referee)
    if new_value:
        grade.grade = value
        grade.entered_by = user
    if new_feedback:
        grade.feedback_note = feedback
    if new_admin_note:
        grade.admin_note = admin_note
    grade.save()
    return None
