"""
Confirming the attendance at a competition and grading those who attended,
in two steps.

1. Attendance: every referee invited in the invitation sent last is listed.
   The head referee or a staff member marks each as attended, no show or
   cancelled (their invitation is cancelled); there is no other choice.
   Referees who were not invited but came anyway are added as attended;
   they count as referees. Referees who no longer attended any day of the
   event lose their grade, and those who didn't attend this competition
   the exam recorded for it.
2. Grades: everyone who attended may get a grade for the event and, from
   the head referee, a note; exam candidates also get an exam result,
   which links to their grade (see referee.models.Examination). Only
   examiners of the license may record exams (see _save_exam); the
   license is the next higher one by default (see next_license).

Both steps list the referees in alphabetical order by surname. Who may do
what with grades and notes is in competition.grades.
"""

from dataclasses import dataclass

from django.db import transaction
from django.utils import timezone

from competition.grades import attended
from competition.grades import can_edit_admin_note
from competition.grades import can_grade
from competition.grades import grade_problem
from competition.invitations import head_referee
from competition.invitations import latest_sent
from competition.models import Application
from competition.models import Competition
from competition.models import Grade
from competition.models import InvitedReferee
from referee.models import Examination
from referee.models import Referee
from referee.models import RefereeLicense
from referee.permissions import can_examine

Status = Application.Status
Role = InvitedReferee.Role

ATTENDED = "attended"
NO_SHOW = "no_show"
CANCELLED = "cancelled"
CHOICES = [
    (ATTENDED, "Attended"),
    (NO_SHOW, "No show"),
    (CANCELLED, "Cancelled"),
]
STATUS_OF = {
    ATTENDED: Status.PARTICIPATED,
    NO_SHOW: Status.NOSHOW,
    CANCELLED: Status.CANCELLED,
}
ATTENDANCE_OF = {status: choice for choice, status in STATUS_OF.items()}

# Referees added to the attendance without an invitation stay listed with
# these statuses; once cancelled they are gone.
ADDED_STATUSES = (Status.PARTICIPATED, Status.NOSHOW)


class AttendanceError(Exception):
    """The attendance or grades can't be saved; `errors` says why."""

    def __init__(self, errors: list[str]):
        super().__init__("; ".join(errors))
        self.errors = errors


@dataclass
class Row:
    """A referee on the attendance list."""

    application: Application
    role: str
    invited: bool

    @property
    def referee(self) -> Referee:
        return self.application.user

    @property
    def attendance(self) -> str | None:
        return ATTENDANCE_OF.get(self.application.status)

    @property
    def role_display(self) -> str:
        return str(Role(self.role).label)


def name_key(referee: Referee):
    """Alphabetical order by surname, then first name."""
    user = referee.user
    return (
        user.last_name.lower(),
        user.first_name.lower(),
        user.username.lower(),
    )


def attendance_rows(competition: Competition) -> list[Row]:
    """
    The referees invited in the invitation sent last and those added to
    the attendance, by surname.
    """
    rows = []
    invitation = latest_sent(competition)
    invited_ids = set()
    if invitation is not None:
        for invited in invitation.invited_referees.select_related(
            "application__user__user"
        ):
            rows.append(Row(invited.application, invited.role, invited=True))
            invited_ids.add(invited.application_id)
    added = (
        competition.applications.filter(status__in=ADDED_STATUSES)
        .exclude(pk__in=invited_ids)
        .select_related("user__user")
    )
    rows += [Row(application, Role.REFEREE, invited=False) for application in added]
    return sorted(rows, key=lambda row: name_key(row.referee))


def competition_exam(competition: Competition, referee: Referee):
    return Examination.objects.filter(
        competition=competition, candidate=referee
    ).first()


@transaction.atomic
def save_attendance(
    competition: Competition,
    entries: list[dict],
    added: list[Referee],
) -> list[str]:
    """
    Step 1: save the attendance of the listed referees (`application` and
    `attendance`, one of CHOICES; those left out stay as they are) and add
    the referees in `added` as attended. Returns the names of the referees
    whose grade or exam was removed because they no longer attended.
    """
    rows = {row.application.pk: row for row in attendance_rows(competition)}
    errors = []
    for entry in entries:
        row = rows.get(entry["application"])
        if row is None:
            raise AttendanceError(["A referee is not on the attendance list."])
        status = STATUS_OF[entry["attendance"]]
        if row.application.status != status:
            row.application.status = status
            row.application.save(update_fields=["status", "modified"])

    listed = {row.referee.pk for row in rows.values()}
    for referee in added:
        if referee.pk in listed:
            errors.append(f"{referee.name} is already on the list.")
            continue
        application, created = Application.objects.get_or_create(
            user=referee,
            competition=competition,
            defaults={"status": Status.PARTICIPATED},
        )
        if not created:
            application.status = Status.PARTICIPATED
            application.save(update_fields=["status", "modified"])
    if errors:
        transaction.set_rollback(True)
        raise AttendanceError(errors)
    return _remove_grades_of_absent(competition, rows.values())


def _remove_grades_of_absent(competition, rows) -> list[str]:
    event = competition.event
    removed = []
    for row in rows:
        referee = row.referee
        changed = False
        if row.application.status != Status.PARTICIPATED:
            changed |= bool(
                Examination.objects.filter(
                    competition=competition, candidate=referee
                ).delete()[0]
            )
        if not attended(referee, event):
            changed |= bool(
                Grade.objects.filter(event=event, referee=referee).delete()[0]
            )
        if changed:
            removed.append(referee.name)
    return sorted(removed)


@transaction.atomic
def save_grades(competition: Competition, entries: list[dict], user) -> None:
    """
    Step 2: save the grades of the referees who attended and the exam
    results of the exam candidates, all or nothing. Each entry has the
    `application` and may have the `grade` (None removes it), the notes and
    the `exam` (None removes it). Keys left out stay as they are.
    """
    event = competition.event
    rows = {row.application.pk: row for row in attendance_rows(competition)}
    may_admin = can_edit_admin_note(user, event)
    errors = []
    for entry in entries:
        row = rows.get(entry["application"])
        if row is None:
            raise AttendanceError(["A referee is not on the attendance list."])
        referee = row.referee
        if row.application.status != Status.PARTICIPATED:
            errors.append(f"{referee.name}: Only referees who attended get a grade.")
            continue
        error = save_grade(event, referee, entry, user, may_admin)
        if error is None and "exam" in entry:
            error = _save_exam(competition, row, entry["exam"], user)
        if error is None:
            # A new or removed grade changes the grade the exam links to.
            _link_exam_grade(competition, referee)
        if error is not None:
            errors.append(f"{referee.name}: {error}")
    if errors:
        transaction.set_rollback(True)
        raise AttendanceError(errors)


def next_license(referee: Referee) -> RefereeLicense | None:
    """
    The license an exam candidate takes by default: the next higher one
    than the highest license they passed, the lowest license if they have
    none, and their own if there is none higher.
    """
    held = [
        exam.license
        for exam in referee.exams.filter(passed=True).select_related("license__parent")
    ]
    if not held:
        # The lowest license is no other license's next higher one.
        return RefereeLicense.objects.filter(child__isnull=True).order_by("pk").first()
    highest = held[0]
    for license in held[1:]:
        if license > highest:
            highest = license
    return highest.parent or highest


def _link_exam_grade(competition, referee) -> None:
    """Link the exam recorded for the competition to the current grade."""
    exam = competition_exam(competition, referee)
    if exam is None:
        return
    grade = Grade.objects.filter(event=competition.event, referee=referee).first()
    if exam.grade_id != (grade.pk if grade is not None else None):
        exam.grade = grade
        exam.save(update_fields=["grade"])


def _unchanged(exam, data) -> bool:
    if exam is None or exam.license_id != data["license"].pk:
        return False
    if exam.passed != data["passed"]:
        return False
    return all(
        getattr(exam, note) == data[note]
        for note in ("note_external", "note_internal")
        if note in data
    )


def _save_exam(competition, row, data, user) -> str | None:
    """
    Save the exam result of an exam candidate. Only examiners of the
    license may record, change or remove it, and nobody their own exam.
    Sending the exam unchanged is always fine.
    """
    referee = row.referee
    exam = competition_exam(competition, referee)
    if row.role != Role.EXAM_CANDIDATE:
        return "Only exam candidates get an exam result." if data else None
    if (data is None and exam is None) or (data is not None and _unchanged(exam, data)):
        return None
    if referee.user_id == user.pk:
        return "You can't record your own exam."
    for license in {exam.license if exam else None, data["license"] if data else None}:
        if license is not None and not can_examine(user, license):
            return f"Only examiners of the {license} license may record this exam."
    if data is None:
        exam.delete()
        return None
    if exam is None:
        head = head_referee(competition)
        exam = Examination(
            competition=competition,
            candidate=referee,
            chief_examiner=head if head != referee else None,
        )
    exam.license = data["license"]
    exam.passed = data["passed"]
    exam.date = timezone.localdate(competition.start)
    exam.grade = Grade.objects.filter(event=competition.event, referee=referee).first()
    for note in ("note_external", "note_internal"):
        if note in data:
            setattr(exam, note, data[note])
    exam.save()
    return None


def save_grade(event, referee, entry, user, may_admin) -> str | None:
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
        return "You may not write the administrative note."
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
