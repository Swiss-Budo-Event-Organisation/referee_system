import { license, matchesSearch } from "../../../lib/helper";
import { ExamType, LicenseType } from "../../../lib/types";
import { GradeType } from "./Grades";

/** Which part of the history is shown. */
export type HistoryKind = "all" | "exams" | "grades";

export type HistoryFilter = {
    /** Searched in the event, the license, the result's notes and who entered it. */
    search: string;
    kind: HistoryKind;
    /** A year such as "2030", or "" for every year. */
    year: string;
};

export const NO_HISTORY_FILTER: HistoryFilter = { search: "", kind: "all", year: "" };

export function isFiltered(filter: HistoryFilter): boolean {
    return filter.search.trim() !== "" || filter.kind !== "all" || filter.year !== "";
}

/** The year of an exam, from its date; undefined without one. */
export function examYear(exam: ExamType): string | undefined {
    return exam.date?.slice(0, 4);
}

/** The year of a grade: of its event, or when it was entered for an exam outside an event. */
export function gradeYear(grade: GradeType): string {
    return (grade.event_start ?? grade.created).slice(0, 4);
}

/** The years with an exam or a grade, the latest first. */
export function historyYears(exams: ExamType[], grades: GradeType[]): string[] {
    const years = new Set<string>();
    exams.forEach((exam) => {
        const year = examYear(exam);
        if (year) years.add(year);
    });
    grades.forEach((grade) => years.add(gradeYear(grade)));
    return [...years].sort().reverse();
}

function matchesAny(texts: (string | null | undefined)[], search: string): boolean {
    return search.trim() === "" || texts.some((text) => text && matchesSearch(text, search));
}

/** The exams the filter shows, the latest first. */
export function filterExams(exams: ExamType[], filter: HistoryFilter, licenses?: LicenseType[]): ExamType[] {
    if (filter.kind === "grades") return [];
    return exams
        .filter((exam) => filter.year === "" || examYear(exam) === filter.year)
        .filter((exam) => matchesAny([license(exam.license, licenses), exam.feedback_note], filter.search))
        .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

/** The grades the filter shows, the latest first. */
export function filterGrades(grades: GradeType[], filter: HistoryFilter): GradeType[] {
    if (filter.kind === "exams") return [];
    return grades
        .filter((grade) => filter.year === "" || gradeYear(grade) === filter.year)
        .filter((grade) =>
            matchesAny(
                [
                    grade.event_name,
                    grade.entered_by_name,
                    grade.feedback_note,
                    grade.personal_note,
                    ...grade.examinations.map((exam) => exam.license_name),
                ],
                filter.search,
            ),
        )
        .sort((a, b) => (b.event_start ?? b.created).localeCompare(a.event_start ?? a.created));
}
