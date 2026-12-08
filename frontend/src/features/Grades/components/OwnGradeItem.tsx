import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { formatDate } from "../../../lib/helper";
import { GradeType } from "../utils/Grades";
import ExamsCounted from "./ExamsCounted";
import GradeNote from "./GradeNote";

/** One of the user's own grades, with the notes they may read and their personal note. */
function OwnGradeItem({ grade }: { grade: GradeType }) {
    const { t } = useTranslation(["grades", "common", "user"]);
    return (
        <li className="border-bottom pb-3 mb-3">
            <div className="d-flex flex-wrap align-items-baseline column-gap-2">
                {grade.event !== null ? (
                    <>
                        <Link to={`/events/${grade.event}`} className="me-auto">
                            {grade.event_name}
                        </Link>
                        {grade.event_start && (
                            <span className="text-body-secondary small">{formatDate(new Date(grade.event_start))}</span>
                        )}
                    </>
                ) : (
                    <span className="me-auto">{t("user:exams.examinationTitle")}</span>
                )}
            </div>
            <div>
                <Trans
                    t={t}
                    i18nKey="grade.value"
                    values={{ grade: grade.grade ?? t("grade.none") }}
                    components={{ strong: <strong /> }}
                />
                {grade.entered_by_name && (
                    <span className="text-body-secondary small">
                        {" "}
                        {t("grade.enteredByShort", { name: grade.entered_by_name })}
                    </span>
                )}
            </div>
            <ExamsCounted grade={grade} />
            {grade.feedback_note && (
                <div className="mt-1">
                    <span className="fw-semibold">{t("grade.feedbackNote")}</span>{" "}
                    <span className="text-pre-line">{grade.feedback_note}</span>
                </div>
            )}
            {grade.can_edit_personal_note && (
                <GradeNote
                    grade={grade}
                    field="personal_note"
                    label={t("grade.personalNote")}
                    help={t("grade.personalNoteHelp")}
                />
            )}
        </li>
    );
}

export default OwnGradeItem;
