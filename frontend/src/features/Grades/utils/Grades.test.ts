import { describe, expect, it } from "vitest";
import { attendanceForm, attendancePayload, AttendanceOverviewType, AttendanceRowType, gradeError } from "./Grades";

function row(overrides: Partial<AttendanceRowType> = {}): AttendanceRowType {
    return {
        application: 1,
        referee: 1,
        name: "Anna Arm",
        role: "referee",
        role_display: "Referee",
        status: 2,
        status_display: "Invited",
        attended: null,
        attended_other_day: false,
        passed_exam: false,
        can_grade: true,
        grade: null,
        ...overrides,
    };
}

function overview(referees: AttendanceRowType[], canEditAdminNote = false): AttendanceOverviewType {
    return {
        competition: { id: 3, event: 1, event_name: "Swiss Open", start: "", end: "", days: 1 },
        can_edit_admin_note: canEditAdminNote,
        referees,
    };
}

describe("gradeError", () => {
    it("accepts grades from 1 to 10 with up to two decimals", () => {
        for (const value of ["", "1", "10", "8.5", "8.75", "7,25", " 9 "]) {
            expect(gradeError(value), value).toBeNull();
        }
    });

    it("rejects everything else", () => {
        for (const value of ["0.99", "10.01", "8.123", "abc", "-1", "11"]) {
            expect(gradeError(value), value).not.toBeNull();
        }
    });
});

describe("attendancePayload", () => {
    it("sends the grade and note of referees who attended", () => {
        const data = overview([row()]);
        const form = [{ ...attendanceForm(data)[0], attended: true, grade: "8,5", feedbackNote: "Good" }];
        expect(attendancePayload(data, form).referees).toEqual([
            { application: 1, attended: true, grade: "8.5", feedback_note: "Good" },
        ]);
    });

    it("removes the grade of referees who did not attend", () => {
        const data = overview([row()]);
        const form = [{ ...attendanceForm(data)[0], attended: false, grade: "8" }];
        expect(attendancePayload(data, form).referees).toEqual([{ application: 1, attended: false, grade: null }]);
    });

    it("keeps the grade of a referee who attended another day", () => {
        const data = overview([row({ attended_other_day: true })]);
        const form = [{ ...attendanceForm(data)[0], attended: false, grade: "8" }];
        expect(attendancePayload(data, form).referees[0].grade).toBe("8");
    });

    it("sends no grade for exam candidates who passed or referees one may not grade", () => {
        const data = overview([row({ passed_exam: true }), row({ application: 2, can_grade: false })]);
        const form = attendanceForm(data).map((r) => ({ ...r, attended: true, grade: "8" }));
        expect(attendancePayload(data, form).referees).toEqual([
            { application: 1, attended: true },
            { application: 2, attended: true },
        ]);
    });

    it("sends the administrative note only for admins", () => {
        const data = overview([row()], true);
        const form = [{ ...attendanceForm(data)[0], attended: true, grade: "8", adminNote: "Check" }];
        expect(attendancePayload(data, form).referees[0].admin_note).toBe("Check");
        expect(attendancePayload(overview([row()]), form).referees[0].admin_note).toBeUndefined();
    });
});
