import { isAxiosError } from "axios";
import { getRequest } from "../../../lib/api";

/**
 * A grade as the user may see it. The notes the user may not read are left
 * out by the server.
 */
/** An exam a grade counts for. */
export type GradeExamType = {
    id: number;
    license: number;
    license_name: string;
    date: string;
    passed: boolean;
};

export type GradeType = {
    id: number;
    /** Null for the grade of an exam held outside an event. */
    event: number | null;
    event_name: string | null;
    event_start: string | null;
    referee: number;
    referee_name: string;
    /** A decimal number from 1 to 10, e.g. "8.50". */
    grade: string;
    entered_by: number | null;
    entered_by_name: string | null;
    /** The exams this grade counts for: an exam at an event shares its grade. */
    examinations: GradeExamType[];
    created: string;
    modified: string;
    /** For the admins and head referees of the event and staff members. */
    admin_note?: string;
    /** Also for the graded referee. */
    feedback_note?: string;
    /** For the graded referee only. */
    personal_note?: string;
    can_edit_grade: boolean;
    can_edit_admin_note: boolean;
    can_edit_personal_note: boolean;
};

export type AttendanceRowType = {
    application: number;
    referee: number;
    name: string;
    role: string;
    role_display: string;
    status: number;
    status_display: string;
    /** Null while the attendance is not confirmed. */
    attended: boolean | null;
    /** Attended another day of the event, so they may be graded anyway. */
    attended_other_day: boolean;
    can_grade: boolean;
    grade: GradeType | null;
};

export type AttendanceOverviewType = {
    competition: {
        id: number;
        event: number;
        event_name: string;
        start: string;
        end: string;
        days: number;
    };
    can_edit_admin_note: boolean;
    referees: AttendanceRowType[];
};

export type AttendanceFormRow = {
    application: number;
    attended: boolean | null;
    /** As typed; empty for no grade. */
    grade: string;
    feedbackNote: string;
    adminNote: string;
};

export type AttendancePayload = {
    referees: {
        application: number;
        attended: boolean | null;
        grade?: string | null;
        feedback_note?: string;
        admin_note?: string;
    }[];
};

export const MIN_GRADE = 1;
export const MAX_GRADE = 10;

export function attendanceForm(data: AttendanceOverviewType): AttendanceFormRow[] {
    return data.referees.map((row) => ({
        application: row.application,
        attended: row.attended,
        grade: row.grade ? row.grade.grade : "",
        feedbackNote: row.grade?.feedback_note ?? "",
        adminNote: row.grade?.admin_note ?? "",
    }));
}

/** Whether the row's referee may get a grade with the attendance as entered. */
export function mayBeGraded(row: AttendanceRowType, form: AttendanceFormRow): boolean {
    return row.can_grade && (form.attended === true || row.attended_other_day);
}

/** The grade as the server takes it, or null for an empty field. */
export function normalizeGrade(value: string): string | null {
    const trimmed = value.trim().replace(",", ".");
    return trimmed === "" ? null : trimmed;
}

/** What's wrong with a typed grade, or null if it is fine (or empty). */
export function gradeError(value: string): string | null {
    const grade = normalizeGrade(value);
    if (grade === null) return null;
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(grade)) {
        return "Enter a number with up to two decimal places.";
    }
    const number = Number(grade);
    if (number < MIN_GRADE || number > MAX_GRADE) {
        return `Enter a grade from ${MIN_GRADE} to ${MAX_GRADE}.`;
    }
    return null;
}

/**
 * The payload of the form. Grades are only sent for the referees the user
 * may grade, the administrative note only if the user may write it.
 */
export function attendancePayload(data: AttendanceOverviewType, form: AttendanceFormRow[]): AttendancePayload {
    const rows = new Map(data.referees.map((row) => [row.application, row]));
    return {
        referees: form.map((entry) => {
            const row = rows.get(entry.application)!;
            const payload: AttendancePayload["referees"][number] = {
                application: entry.application,
                attended: entry.attended,
            };
            if (row.can_grade) {
                const graded = mayBeGraded(row, entry);
                payload.grade = graded ? normalizeGrade(entry.grade) : null;
                // A referee without a grade has no notes either.
                if (payload.grade !== null) payload.feedback_note = entry.feedbackNote;
            }
            if (data.can_edit_admin_note && (row.grade || payload.grade)) {
                payload.admin_note = entry.adminNote;
            }
            return payload;
        }),
    };
}

export function errorMessages(error: unknown, fallback: string): string[] {
    if (isAxiosError(error) && error.response?.data && typeof error.response.data === "object") {
        return flatten(error.response.data);
    }
    return [fallback];
}

function flatten(value: unknown): string[] {
    if (Array.isArray(value)) return value.flatMap(flatten);
    if (value && typeof value === "object") return Object.values(value).flatMap(flatten);
    return [String(value)];
}

export async function getAttendance(competition: number, signal: AbortSignal): Promise<AttendanceOverviewType> {
    return getRequest(`/api/competition/${competition}/attendance/`, signal);
}

export async function getEventGrades(event: number, signal: AbortSignal): Promise<GradeType[]> {
    return getRequest(`/api/events/${event}/grades/`, signal);
}

export async function getOwnGrades(signal: AbortSignal): Promise<GradeType[]> {
    return getRequest("/api/grades/user/", signal);
}
