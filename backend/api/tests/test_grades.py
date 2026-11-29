from datetime import date
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth.models import Group
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from api.tests.helpers import grant
from api.tests.helpers import make_competition
from api.tests.helpers import make_event
from api.tests.helpers import make_user
from competition.invitations import save_invitation
from competition.invitations import send_invitation
from competition.models import Application
from competition.models import CompetitionCategory
from competition.models import Grade
from competition.models import InvitedReferee
from referee.models import Examination
from referee.models import RefereeLicense

Status = Application.Status
Role = InvitedReferee.Role


def referee(username, first_name, last_name):
    return make_user(username, first_name=first_name, last_name=last_name).referee


class GradeTestCase(APITestCase):
    """
    A two day event that started yesterday. Hanna is the head referee of the
    first day, Ben of the second; Anna, Cleo and Ben referee the first day,
    an exam candidate Eva too.
    """

    def setUp(self):
        start = timezone.now() - timedelta(days=1)
        self.invitor = make_user("invitor")
        self.event = make_event("Swiss Open", start=start, end=start + timedelta(1))
        self.day1 = make_competition(self.event, self.invitor.referee, start=start)
        self.day2 = make_competition(
            self.event, self.invitor.referee, start=start + timedelta(days=1)
        )
        self.hanna = referee("hanna", "Hanna", "Head")
        self.anna = referee("anna", "Anna", "Arm")
        self.ben = referee("ben", "Ben", "Bein")
        self.cleo = referee("cleo", "Cleo", "Clinch")
        self.eva = referee("eva", "Eva", "Exam")
        self.invite(
            self.day1,
            (self.hanna, Role.HEAD_REFEREE),
            self.anna,
            self.ben,
            self.cleo,
            (self.eva, Role.EXAM_CANDIDATE),
        )
        self.invite(self.day2, (self.ben, Role.HEAD_REFEREE), self.anna)
        self.staff = make_user("staff", is_staff=True)
        self.client.force_authenticate(self.hanna.user)

    def invite(self, competition, *referees):
        invitation = save_invitation(competition, referees, "Invitation")
        send_invitation(invitation, self.invitor, email=False)

    def application(self, referee, competition=None):
        return Application.objects.get(
            user=referee, competition=competition or self.day1
        )

    def url(self, competition=None):
        competition = competition or self.day1
        return reverse("competition-attendance", args=[competition.pk])

    def entry(self, referee, attended=True, competition=None, **kwargs):
        return {
            "application": self.application(referee, competition).pk,
            "attended": attended,
            **kwargs,
        }

    def put(self, *entries, competition=None):
        return self.client.put(
            self.url(competition), {"referees": list(entries)}, format="json"
        )

    def grade(self, referee, value="8.50", **kwargs):
        return Grade.objects.create(
            event=self.event,
            referee=referee,
            grade=Decimal(value),
            entered_by=self.hanna.user,
            **kwargs,
        )


class TestAttendanceAccess(GradeTestCase):
    def test_head_referee_sees_the_invited_referees(self):
        response = self.client.get(self.url())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        names = [row["name"] for row in response.data["referees"]]
        self.assertEqual(names[0], "Hanna Head")
        self.assertCountEqual(
            names, ["Hanna Head", "Anna Arm", "Ben Bein", "Cleo Clinch", "Eva Exam"]
        )
        self.assertEqual(response.data["competition"]["days"], 2)

    def test_staff_may_confirm_attendance(self):
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.get(self.url()).status_code, status.HTTP_200_OK)

    def test_others_may_not(self):
        for user in (self.anna.user, self.invitor, self.ben.user):
            self.client.force_authenticate(user)
            self.assertEqual(
                self.client.get(self.url()).status_code, status.HTTP_403_FORBIDDEN
            )
            self.assertEqual(
                self.put(self.entry(self.anna)).status_code,
                status.HTTP_403_FORBIDDEN,
            )

    def test_not_before_the_competition_started(self):
        self.day2.start = timezone.now() + timedelta(hours=1)
        self.day2.save()
        self.client.force_authenticate(self.ben.user)
        self.assertEqual(
            self.client.get(self.url(self.day2)).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_competition_flag(self):
        response = self.client.get(reverse("event-list"))
        event = next(e for e in response.data if e["id"] == self.event.pk)
        flags = {c["id"]: c["can_confirm_attendance"] for c in event["competitions"]}
        self.assertEqual(flags, {self.day1.pk: True, self.day2.pk: False})


class TestConfirmAttendance(GradeTestCase):
    def test_sets_the_status(self):
        response = self.put(
            self.entry(self.anna), self.entry(self.cleo, attended=False)
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(self.application(self.anna).status, Status.PARTICIPATED)
        self.assertEqual(self.application(self.cleo).status, Status.NOSHOW)
        self.assertEqual(self.application(self.ben).status, Status.INVITED)

    def test_unknown_attendance_resets_to_invited(self):
        self.put(self.entry(self.anna))
        self.put(self.entry(self.anna, attended=None))
        self.assertEqual(self.application(self.anna).status, Status.INVITED)

    def test_only_invited_referees(self):
        response = self.put(self.entry(self.anna, competition=self.day2))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class TestEnterGrades(GradeTestCase):
    def test_head_referee_enters_a_grade(self):
        response = self.put(
            self.entry(self.anna, grade="8.75", feedback_note="Well done.")
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        grade = Grade.objects.get(referee=self.anna)
        self.assertEqual(grade.grade, Decimal("8.75"))
        self.assertEqual(grade.event, self.event)
        self.assertEqual(grade.entered_by, self.hanna.user)
        self.assertEqual(grade.feedback_note, "Well done.")
        row = next(r for r in response.data["referees"] if r["name"] == "Anna Arm")
        self.assertEqual(row["grade"]["entered_by_name"], "Hanna Head")

    def test_not_every_referee_needs_a_grade(self):
        response = self.put(self.entry(self.anna), self.entry(self.cleo, grade=None))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(Grade.objects.exists())

    def test_grade_range_and_decimals(self):
        for value in ("0.99", "10.01", "8.123", "abc"):
            response = self.put(self.entry(self.anna, grade=value))
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, value)
        for value in ("1", "10", "7.5"):
            response = self.put(self.entry(self.anna, grade=value))
            self.assertEqual(response.status_code, status.HTTP_200_OK, value)

    def test_only_referees_who_attended(self):
        response = self.put(self.entry(self.cleo, attended=False, grade="7"))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Cleo Clinch", str(response.data))
        self.assertFalse(Grade.objects.exists())
        # Nothing is saved when one entry fails.
        self.assertEqual(self.application(self.cleo).status, Status.INVITED)

    def test_one_grade_for_a_multi_day_event(self):
        self.put(self.entry(self.anna, grade="8"))
        self.client.force_authenticate(self.ben.user)
        response = self.put(
            self.entry(self.anna, competition=self.day2, grade="9"),
            competition=self.day2,
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        grade = Grade.objects.get(referee=self.anna)
        self.assertEqual(grade.grade, Decimal("9"))
        self.assertEqual(grade.entered_by, self.ben.user)

    def test_attended_another_day(self):
        self.put(self.entry(self.anna, grade="8"))
        self.client.force_authenticate(self.ben.user)
        # Missing the second day keeps the grade of the event.
        response = self.put(
            self.entry(self.anna, competition=self.day2, attended=False),
            competition=self.day2,
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        row = response.data["referees"][1]
        self.assertTrue(row["attended_other_day"])
        self.assertEqual(Grade.objects.get(referee=self.anna).grade, 8)

    def test_no_show_keeps_no_grade(self):
        self.put(self.entry(self.anna, grade="8"))
        response = self.put(self.entry(self.anna, attended=False))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        response = self.put(self.entry(self.anna, attended=False, grade=None))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(Grade.objects.exists())

    def test_exam_candidates_are_graded_like_everyone(self):
        response = self.put(self.entry(self.eva, grade="7.5"))
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(Grade.objects.get().referee, self.eva)

    def test_nobody_grades_themselves(self):
        response = self.put(self.entry(self.hanna, grade="10"))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Grade.objects.exists())

    def test_staff_enters_grades(self):
        self.client.force_authenticate(self.staff)
        response = self.put(self.entry(self.hanna, grade="9.25"))
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(Grade.objects.get().entered_by, self.staff)

    def test_unchanged_grade_keeps_who_entered_it(self):
        self.put(self.entry(self.anna, grade="8"))
        self.client.force_authenticate(self.staff)
        self.put(self.entry(self.anna, grade="8.00", admin_note="Check again."))
        grade = Grade.objects.get()
        self.assertEqual(grade.entered_by, self.hanna.user)
        self.assertEqual(grade.admin_note, "Check again.")

    def test_head_referee_writes_the_admin_note(self):
        response = self.put(self.entry(self.anna, grade="8", admin_note="Ask Anna"))
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(Grade.objects.get().admin_note, "Ask Anna")
        self.assertTrue(response.data["can_edit_admin_note"])


class TestGradeVisibility(GradeTestCase):
    def setUp(self):
        super().setUp()
        self.put(self.entry(self.anna), self.entry(self.cleo))
        self.anna_grade = self.grade(
            self.anna,
            admin_note="Admin only",
            feedback_note="Feedback",
            personal_note="Mine",
        )
        self.category_admin = make_user("admin")
        self.category_admin.groups.add(
            CompetitionCategory.objects.get(name="National").admins
        )

    def read(self, user):
        self.client.force_authenticate(user)
        response = self.client.get(reverse("event-grades", args=[self.event.pk]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        (grade,) = response.data
        self.assertEqual(grade["grade"], "8.50")
        self.assertEqual(grade["entered_by_name"], "Hanna Head")
        return grade

    def test_anyone_reads_the_grade_without_notes(self):
        grade = self.read(self.cleo.user)
        for note in ("admin_note", "feedback_note", "personal_note"):
            self.assertNotIn(note, grade)

    def test_referee_sees_feedback_and_personal_note(self):
        grade = self.read(self.anna.user)
        self.assertEqual(grade["feedback_note"], "Feedback")
        self.assertEqual(grade["personal_note"], "Mine")
        self.assertNotIn("admin_note", grade)
        self.assertTrue(grade["can_edit_personal_note"])
        self.assertFalse(grade["can_edit_grade"])

    def test_head_referee_sees_feedback_and_admin_note(self):
        for user in (self.hanna.user, self.ben.user):
            grade = self.read(user)
            self.assertEqual(grade["feedback_note"], "Feedback")
            self.assertEqual(grade["admin_note"], "Admin only")
            self.assertTrue(grade["can_edit_admin_note"])
            self.assertNotIn("personal_note", grade)

    def test_staff_sees_admin_note_and_feedback(self):
        grade = self.read(self.staff)
        self.assertEqual(grade["admin_note"], "Admin only")
        self.assertEqual(grade["feedback_note"], "Feedback")
        self.assertNotIn("personal_note", grade)

    def test_category_admin_sees_admin_note_and_feedback(self):
        grade = self.read(self.category_admin)
        self.assertEqual(grade["admin_note"], "Admin only")
        self.assertEqual(grade["feedback_note"], "Feedback")
        self.assertTrue(grade["can_edit_admin_note"])
        self.assertFalse(grade["can_edit_grade"])
        self.assertNotIn("personal_note", grade)

    def test_own_grades(self):
        self.client.force_authenticate(self.anna.user)
        response = self.client.get(reverse("grades-user"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        (grade,) = response.data
        self.assertEqual(grade["event_name"], "Swiss Open")
        self.assertEqual(grade["personal_note"], "Mine")

    def test_requires_login(self):
        self.client.force_authenticate(None)
        response = self.client.get(reverse("event-grades", args=[self.event.pk]))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class TestChangeGrade(GradeTestCase):
    def setUp(self):
        super().setUp()
        self.put(self.entry(self.anna), self.entry(self.cleo))
        self.anna_grade = self.grade(self.anna)
        self.category_admin = make_user("admin")
        self.category_admin.groups.add(
            CompetitionCategory.objects.get(name="National").admins
        )

    def patch(self, user, **data):
        self.client.force_authenticate(user)
        return self.client.patch(
            reverse("grade-detail", args=[self.anna_grade.pk]), data, format="json"
        )

    def test_referee_edits_only_the_personal_note(self):
        response = self.patch(self.anna.user, personal_note="Work on footwork")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["personal_note"], "Work on footwork")
        for field, value in (
            ("grade", "10"),
            ("feedback_note", "x"),
            ("admin_note", "x"),
        ):
            response = self.patch(self.anna.user, **{field: value})
            self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN, field)

    def test_nobody_else_edits_the_personal_note(self):
        for user in (self.hanna.user, self.staff, self.category_admin):
            response = self.patch(user, personal_note="x")
            self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_other_referees_change_nothing(self):
        response = self.patch(self.cleo.user, grade="1")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.client.force_authenticate(self.cleo.user)
        response = self.client.delete(
            reverse("grade-detail", args=[self.anna_grade.pk])
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_head_referee_changes_grade_and_feedback(self):
        response = self.patch(self.ben.user, grade="9.5", feedback_note="Great")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.anna_grade.refresh_from_db()
        self.assertEqual(self.anna_grade.grade, Decimal("9.5"))
        self.assertEqual(self.anna_grade.entered_by, self.ben.user)

    def test_grade_range(self):
        response = self.patch(self.hanna.user, grade="11")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_admin_note_for_admins_head_referees_and_staff(self):
        for user in (self.category_admin, self.staff, self.hanna.user, self.ben.user):
            response = self.patch(user, admin_note="Noted")
            self.assertEqual(response.status_code, status.HTTP_200_OK)
        for user in (self.cleo.user, self.anna.user):
            response = self.patch(user, admin_note="x")
            self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_category_admin_only_reads_the_feedback(self):
        for field, value in (("grade", "5"), ("feedback_note", "x")):
            response = self.patch(self.category_admin, **{field: value})
            self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN, field)

    def test_staff_deletes_a_grade(self):
        self.client.force_authenticate(self.staff)
        response = self.client.delete(
            reverse("grade-detail", args=[self.anna_grade.pk])
        )
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Grade.objects.exists())


class TestExamGrade(GradeTestCase):
    """Exams link to a grade instead of holding a number."""

    def setUp(self):
        super().setUp()
        self.regional = RefereeLicense.objects.get(name="Regional")
        self.regional.examiners = Group.objects.create(name="Regional examiners")
        self.regional.save()
        examiner = make_user("examiner")
        examiner.groups.add(self.regional.examiners)
        self.examiner = grant(examiner, "add_examination")
        self.exam_day = timezone.localdate(self.event.start)

    def create_exam(self, day=None, **data):
        self.client.force_authenticate(self.examiner)
        return self.client.post(
            reverse("examination-create"),
            {
                "candidate": self.eva.pk,
                "license": self.regional.pk,
                "date": str(day or self.exam_day),
                **data,
            },
            format="json",
        )

    def grade_eva(self):
        self.client.force_authenticate(self.hanna.user)
        self.put(self.entry(self.eva, grade="7.5"))
        return Grade.objects.get(referee=self.eva)

    def test_exam_has_no_grade_by_default(self):
        self.grade_eva()
        response = self.create_exam()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertIsNone(Examination.objects.get().grade)
        self.assertIsNone(response.data["grade"])
        self.assertIsNone(response.data["grade_value"])

    def test_exam_at_the_event_links_its_grade(self):
        grade = self.grade_eva()
        response = self.create_exam(grade=grade.pk)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(Examination.objects.get().grade, grade)
        self.assertEqual(response.data["grade_value"], "7.50")
        self.assertEqual(Grade.objects.count(), 1)

    def test_exam_links_a_grade_of_the_candidate_only(self):
        grade = self.grade_eva()
        response = self.create_exam(day=date(2000, 1, 1), grade=grade.pk)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(Examination.objects.get().grade, grade)
        anna = self.grade(self.anna)
        response = self.create_exam(grade=anna.pk)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_grade_value_is_read_only(self):
        response = self.create_exam(grade_value="6")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertIsNone(Examination.objects.get().grade)
        self.assertFalse(Grade.objects.exists())

    def test_exam_on_another_day_may_link_the_grade(self):
        grade = self.grade_eva()
        response = self.create_exam(day=date(2000, 1, 1), grade=grade.pk)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_grade_outside_an_event_is_for_examiners_and_staff(self):
        grade = self.grade_eva()
        self.create_exam(grade=grade.pk)
        Grade.objects.filter(pk=grade.pk).update(event=None)
        url = reverse("grade-detail", args=[grade.pk])
        for user, expected in (
            (self.examiner, status.HTTP_200_OK),
            (self.staff, status.HTTP_200_OK),
            (self.hanna.user, status.HTTP_403_FORBIDDEN),
            (self.eva.user, status.HTTP_403_FORBIDDEN),
        ):
            self.client.force_authenticate(user)
            response = self.client.patch(url, {"grade": "7"}, format="json")
            self.assertEqual(response.status_code, expected, user)

    def test_grade_lists_its_exams(self):
        self.create_exam(grade=self.grade_eva().pk)
        self.client.force_authenticate(self.eva.user)
        (grade,) = self.client.get(reverse("grades-user")).data
        (exam,) = grade["examinations"]
        self.assertEqual(exam["license_name"], "Regional")

    def test_own_examinations_show_the_grade(self):
        self.create_exam(grade=self.grade_eva().pk)
        self.client.force_authenticate(self.eva.user)
        (exam,) = self.client.get(reverse("examinations-user")).data
        self.assertEqual(exam["grade_value"], "7.50")
