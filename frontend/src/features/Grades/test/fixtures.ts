import { AttendanceOverviewType, AttendanceRowType } from "../utils/Grades";

export function row(overrides: Partial<AttendanceRowType> = {}): AttendanceRowType {
    return {
        application: 11,
        referee: 8,
        name: "Anna Arm",
        role: "referee",
        role_display: "Referee",
        invited: true,
        status: 2,
        status_display: "Invited",
        attendance: null,
        attended_other_day: false,
        can_grade: true,
        grade: null,
        exam: null,
        next_license: null,
        ...overrides,
    };
}

export function overview(referees: AttendanceRowType[], overrides: Partial<AttendanceOverviewType> = {}) {
    return {
        competition: {
            id: 3,
            event: 1,
            event_name: "Swiss Open",
            start: "2030-12-01T09:00",
            end: "2030-12-01T17:00",
            days: 1,
            desired_level: 2,
        },
        can_edit_admin_note: true,
        examinable_licenses: [2],
        referees,
        ...overrides,
    } as AttendanceOverviewType;
}

/** Anna, Eva (exam candidate) and Hanna (head referee, the user), by surname. */
export function sample(attendance: AttendanceRowType["attendance"] = null) {
    return overview([
        row({ attendance }),
        row({
            application: 12,
            referee: 9,
            name: "Eva Exam",
            role: "exam_candidate",
            role_display: "Exam candidate",
            attendance,
            next_license: 2,
        }),
        row({
            application: 10,
            referee: 7,
            name: "Hanna Head",
            role: "head_referee",
            role_display: "Head referee",
            attendance,
            can_grade: false,
        }),
    ]);
}
