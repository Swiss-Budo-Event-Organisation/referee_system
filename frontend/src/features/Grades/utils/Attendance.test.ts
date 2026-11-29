import { describe, expect, it } from "vitest";
import { overview, row, sample } from "../test/fixtures";
import {
    attendanceErrors,
    attendanceForm,
    attendancePayload,
    gradesErrors,
    gradesForm,
    gradesPayload,
    gradesToRemove,
    markAllAttended,
} from "./Attendance";
import { gradeError, GradeType } from "./Grades";

const grade = { grade: "8.00", feedback_note: "", admin_note: "" } as GradeType;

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

describe("attendance step", () => {
    it("marks everyone as attended and adds referees", () => {
        const data = sample();
        const form = { ...markAllAttended(data, attendanceForm(data)), added: [{ referee: 20, name: "Dora Dan" }] };
        expect(attendancePayload(data, form)).toEqual({
            referees: [
                { application: 11, attendance: "attended" },
                { application: 12, attendance: "attended" },
                { application: 10, attendance: "attended" },
            ],
            add: [20],
        });
    });

    it("needs a choice for everyone", () => {
        const data = sample();
        const form = attendanceForm(data);
        expect(attendanceErrors(data, form)).toEqual(["Choose the attendance of Anna Arm, Eva Exam, Hanna Head."]);
        form.choices[11] = "attended";
        form.choices[12] = "no_show";
        form.choices[10] = "cancelled";
        expect(attendanceErrors(data, form)).toEqual([]);
    });

    it("names whose grade or exam goes", () => {
        const data = overview([
            row({ attendance: "attended", grade }),
            row({ application: 12, name: "Ben Bein", attendance: "attended", grade, attended_other_day: true }),
        ]);
        const form = attendanceForm(data);
        form.choices[11] = "no_show";
        form.choices[12] = "no_show";
        // Ben attended another day, so his grade stays.
        expect(gradesToRemove(data, form)).toEqual(["Anna Arm"]);
    });
});

describe("grades step", () => {
    it("lists only those who attended", () => {
        const data = overview([row({ attendance: "attended" }), row({ application: 12, attendance: "no_show" })]);
        expect(gradesForm(data).map((r) => r.application)).toEqual([11]);
    });

    it("sends grades, notes and the exam result", () => {
        const data = sample("attended");
        const form = gradesForm(data).map((entry) => {
            if (entry.application === 11) return { ...entry, grade: "8,5", feedbackNote: "Good" };
            if (entry.application === 12)
                return { ...entry, grade: "7", exam: { ...entry.exam, result: "passed" as const } };
            return entry;
        });
        expect(gradesPayload(data, form).referees).toEqual([
            { application: 11, grade: "8.5", feedback_note: "Good", admin_note: "" },
            {
                application: 12,
                grade: "7",
                feedback_note: "",
                admin_note: "",
                exam: { license: 2, passed: true },
            },
            // The head referee can't grade themselves.
            { application: 10, admin_note: "" },
        ]);
    });

    it("needs the result of every exam candidate", () => {
        const data = sample("attended");
        expect(gradesErrors(data, gradesForm(data))).toEqual(["Enter the exam result of Eva Exam."]);
    });
});

describe("exams for examiners only", () => {
    it("takes the next higher license by default", () => {
        const data = sample("attended");
        data.referees[1].next_license = 4;
        expect(gradesForm(data)[1].exam.license).toBe(4);
    });

    it("sends and asks for the exam only for licenses the user examines", () => {
        const data = sample("attended");
        data.examinable_licenses = [];
        const form = gradesForm(data).map((entry) => ({ ...entry, grade: "7" }));
        expect(gradesErrors(data, form)).toEqual([]);
        expect(gradesPayload(data, form).referees[1]).toEqual({
            application: 12,
            grade: "7",
            feedback_note: "",
            admin_note: "",
        });
    });
});

describe("grades without a value", () => {
    it("send the notes anyway", () => {
        const data = sample("attended");
        const form = gradesForm(data).map((entry) => ({ ...entry, feedbackNote: "Keep going" }));
        expect(gradesPayload(data, form).referees[0]).toEqual({
            application: 11,
            grade: null,
            feedback_note: "Keep going",
            admin_note: "",
        });
    });

    it("start empty", () => {
        const data = sample("attended");
        data.referees[0].grade = { grade: null, feedback_note: "Noted", admin_note: "" } as GradeType;
        expect(gradesForm(data)[0]).toMatchObject({ grade: "", feedbackNote: "Noted" });
    });
});
