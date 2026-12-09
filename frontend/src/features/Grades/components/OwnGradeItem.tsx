import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { GradeType } from "../utils/Grades";
import GradeSummary from "./GradeSummary";

/** One of the user's own grades, with the notes they may read and their personal note. */
function OwnGradeItem({ grade }: { grade: GradeType }) {
    const { t } = useTranslation(["grades", "user"]);
    const title = grade.event_name ?? t("user:exams.examinationTitle");
    return (
        <li className="border-bottom py-2">
            <GradeSummary
                grade={grade}
                title={title}
                showDate
                heading={
                    grade.event !== null ? (
                        <Link to={`/events/${grade.event}`} className="fw-semibold">
                            {grade.event_name}
                        </Link>
                    ) : (
                        <span className="fw-semibold">{title}</span>
                    )
                }
            />
        </li>
    );
}

export default OwnGradeItem;
