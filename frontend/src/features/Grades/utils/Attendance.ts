import i18n from "../../../i18n";
import {
    Attendance,
    AttendanceOverviewType,
    AttendanceRowType,
    EXAM_CANDIDATE,
    gradeError,
    normalizeGrade,
} from "./Grades";

export type Step = "attendance" | "grades";

export const STEPS: { step: Step; label: string; path: string }[] = [
    {
        step: "attendance",
        get label() {
            return i18n.t("common:titles.attendance");
        },
        path: "attendance",
    },
    {
        step: "grades",
        get label() {
            return i18n.t("common:titles.grades");
        },
        path: "attendance/grades",
    },
];

export function stepPath(competition: number, step: Step): string {
    return `/competitions/${competition}/${STEPS.find((s) => s.step === step)!.path}`;
}

// Step 1: who attended.

/** A referee added on the page, not saved yet. */
export type AddedReferee = { referee: number; name: string };

export type AttendanceForm = {
    /** The attendance by application; null until chosen. */
    choices: Record<number, Attendance | null>;
    added: AddedReferee[];
};

export type AttendancePayload = {
    referees: { application: number; attendance: Attendance }[];
    add: number[];
};

/** The only choices: every referee on the list gets one of them. */
export const ATTENDANCE_OPTIONS: { value: Attendance; label: string }[] = [
    {
        value: "attended",
        get label() {
            return i18n.t("grades:attendance.attended");
        },
    },
    {
        value: "no_show",
        get label() {
            return i18n.t("grades:attendance.no_show");
        },
    },
    {
        value: "cancelled",
        get label() {
            return i18n.t("grades:attendance.cancelled");
        },
    },
];

export function attendanceForm(data: AttendanceOverviewType): AttendanceForm {
    return {
        choices: Object.fromEntries(data.referees.map((row) => [row.application, row.attendance])),
        added: [],
    };
}

export function markAllAttended(data: AttendanceOverviewType, form: AttendanceForm): AttendanceForm {
    return {
        ...form,
        choices: Object.fromEntries(data.referees.map((row) => [row.application, "attended" as Attendance])),
    };
}

/** Problems to fix before saving the attendance: everyone needs a choice. */
export function attendanceErrors(data: AttendanceOverviewType, form: AttendanceForm): string[] {
    const missing = data.referees.filter((row) => !form.choices[row.application]).map((row) => row.name);
    return missing.length ? [i18n.t("grades:attendance.missing", { names: missing.join(", ") })] : [];
}

/** The payload, once attendanceErrors finds nothing missing. */
export function attendancePayload(data: AttendanceOverviewType, form: AttendanceForm): AttendancePayload {
    return {
        referees: data.referees
            .filter((row) => form.choices[row.application])
            .map((row) => ({ application: row.application, attendance: form.choices[row.application]! })),
        add: form.added.map((a) => a.referee),
    };
}

/**
 * The referees whose grade or exam saving the attendance removes: the
 * exam goes for those who no longer attended this competition, the grade
 * for those who attended no other day of the event either.
 */
export function gradesToRemove(data: AttendanceOverviewType, form: AttendanceForm): string[] {
    return data.referees
        .filter((row) => {
            if (form.choices[row.application] === "attended") return false;
            return row.exam !== null || (row.grade !== null && !row.attended_other_day);
        })
        .map((row) => row.name);
}

// Step 2: grades of those who attended.

export type ExamResult = "" | "passed" | "failed";

export type GradeFormRow = {
    application: number;
    /** As typed; empty for no grade. */
    grade: string;
    feedbackNote: string;
    adminNote: string;
    exam: {
        result: ExamResult;
        license: number;
    };
};

export type GradesPayload = {
    referees: {
        application: number;
        grade?: string | null;
        feedback_note?: string;
        admin_note?: string;
        exam?: { license: number; passed: boolean } | null;
    }[];
};

export function isExamCandidate(row: AttendanceRowType): boolean {
    return row.role === EXAM_CANDIDATE;
}

/**
 * May the user record the row's exam for the license? Only examiners of
 * the license may, and nobody their own exam (whom they can't grade).
 */
export function mayExamine(data: AttendanceOverviewType, row: AttendanceRowType, license: number): boolean {
    return isExamCandidate(row) && row.can_grade && data.examinable_licenses.includes(license);
}

/** The referees of step 2: those who attended, by surname. */
export function attendedRows(data: AttendanceOverviewType): AttendanceRowType[] {
    return data.referees.filter((row) => row.attendance === "attended");
}

export function gradesForm(data: AttendanceOverviewType): GradeFormRow[] {
    return attendedRows(data).map((row) => ({
        application: row.application,
        grade: row.grade?.grade ?? "",
        feedbackNote: row.grade?.feedback_note ?? "",
        adminNote: row.grade?.admin_note ?? "",
        exam: {
            result: row.exam ? (row.exam.passed ? "passed" : "failed") : "",
            license: row.exam?.license ?? row.next_license ?? data.competition.desired_level,
        },
    }));
}

/**
 * The payload of step 2. Grades and exams are only sent for the referees
 * the user may grade, the administrative note only if the user may write
 * it.
 */
export function gradesPayload(data: AttendanceOverviewType, form: GradeFormRow[]): GradesPayload {
    const rows = new Map(data.referees.map((row) => [row.application, row]));
    return {
        referees: form.map((entry) => {
            const row = rows.get(entry.application)!;
            const payload: GradesPayload["referees"][number] = { application: entry.application };
            if (row.can_grade) {
                // Without a value the grade still holds the notes; without both it goes.
                payload.grade = normalizeGrade(entry.grade);
                payload.feedback_note = entry.feedbackNote;
                // Exams are sent only by their examiners; the server keeps them otherwise.
                if (mayExamine(data, row, entry.exam.license)) {
                    payload.exam = entry.exam.result
                        ? {
                              license: entry.exam.license,
                              passed: entry.exam.result === "passed",
                          }
                        : null;
                }
            }
            if (data.can_edit_admin_note) payload.admin_note = entry.adminNote;
            return payload;
        }),
    };
}

/** Problems to fix before saving the grades. */
export function gradesErrors(data: AttendanceOverviewType, form: GradeFormRow[]): string[] {
    const rows = new Map(data.referees.map((row) => [row.application, row]));
    const errors: string[] = [];
    if (form.some((entry) => gradeError(entry.grade) !== null)) {
        errors.push(i18n.t("grades:grades.correct"));
    }
    for (const entry of form) {
        const row = rows.get(entry.application)!;
        if (mayExamine(data, row, entry.exam.license) && !entry.exam.result) {
            errors.push(i18n.t("grades:grades.examResult", { name: row.name }));
        }
    }
    return errors;
}

/** How many notes of a row are filled in, for the button opening them. */
export function noteCount(entry: GradeFormRow): number {
    return [entry.feedbackNote, entry.adminNote].filter((note) => note.trim() !== "").length;
}
