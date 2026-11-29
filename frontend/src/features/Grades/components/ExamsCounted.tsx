import { useTranslation } from "react-i18next";
import { GradeType } from "../utils/Grades";

/** The exams a grade counts for, if any: an exam at an event shares its grade. */
function ExamsCounted({ grade, className }: { grade: GradeType; className?: string }) {
    const { t } = useTranslation("grades");
    if (grade.examinations.length === 0) return null;
    const exams = grade.examinations.map((exam) => exam.license_name).join(", ");
    return (
        <div className={className}>
            <i className="bi bi-mortarboard me-1" aria-hidden="true" />
            {t("grade.countsFor", { count: grade.examinations.length, exams })}
        </div>
    );
}

export default ExamsCounted;
