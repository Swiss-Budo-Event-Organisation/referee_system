import { useState } from "react";
import { Button } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { formatDate } from "../../../lib/helper";
import { GradeType } from "../utils/Grades";
import ExamsCounted from "./ExamsCounted";
import PersonalNoteModal from "./PersonalNoteModal";

/**
 * One of the user's own grades in a compact, read-only form: the grade if
 * there is one, the note from the head referee and, next to it, the
 * personal note, which is edited in a modal.
 */
function OwnGradeItem({ grade }: { grade: GradeType }) {
    const { t } = useTranslation(["grades", "common", "user"]);
    const [editing, setEditing] = useState(false);
    const title = grade.event_name ?? t("user:exams.examinationTitle");
    const personalNote = grade.personal_note ?? "";
    const showPersonal = personalNote !== "" || grade.can_edit_personal_note;
    const meta = [
        grade.event_start ? formatDate(new Date(grade.event_start)) : null,
        grade.entered_by_name ? t("grade.enteredBy", { name: grade.entered_by_name }) : null,
    ].filter(Boolean);

    return (
        <li className="border-bottom py-2">
            <div className="d-flex align-items-baseline column-gap-3">
                <div className="me-auto">
                    {grade.event !== null ? (
                        <Link to={`/events/${grade.event}`} className="fw-semibold">
                            {grade.event_name}
                        </Link>
                    ) : (
                        <span className="fw-semibold">{t("user:exams.examinationTitle")}</span>
                    )}
                    {meta.length > 0 && <span className="text-body-secondary small ms-2">{meta.join(" · ")}</span>}
                </div>
                {grade.grade !== null && (
                    <span className="text-nowrap">
                        <span className="text-body-secondary small">{t("grade.label")}</span>{" "}
                        <strong className="fs-5">{grade.grade}</strong>
                    </span>
                )}
            </div>
            <ExamsCounted grade={grade} className="small text-body-secondary" />
            {(grade.feedback_note || showPersonal) && (
                <div className="row g-2 mt-0 small">
                    {grade.feedback_note && (
                        <div className="col-md">
                            <i className="bi bi-chat-left-quote me-1 text-body-secondary" aria-hidden="true" />
                            <span className="fw-semibold">{t("grade.feedbackNote")}</span>{" "}
                            <span className="text-pre-line">{grade.feedback_note}</span>
                        </div>
                    )}
                    {showPersonal && (
                        <div className="col-md">
                            {personalNote !== "" && (
                                <>
                                    <i className="bi bi-lock me-1 text-body-secondary" aria-hidden="true" />
                                    <span className="fw-semibold">{t("grade.yourPersonalNote")}</span>{" "}
                                    <span className="text-pre-line">{personalNote}</span>{" "}
                                </>
                            )}
                            {grade.can_edit_personal_note && (
                                <Button
                                    variant="link"
                                    size="sm"
                                    className={`p-0 align-baseline text-nowrap${personalNote !== "" ? "" : " link-secondary"}`}
                                    onClick={() => setEditing(true)}
                                    aria-label={t(
                                        personalNote !== "" ? "grade.editPersonalNoteFor" : "grade.addPersonalNoteFor",
                                        { title },
                                    )}
                                >
                                    {personalNote !== "" ? (
                                        <>
                                            <i className="bi bi-pencil me-1" aria-hidden="true" />
                                            {t("common:actions.edit")}
                                        </>
                                    ) : (
                                        <>
                                            <i className="bi bi-plus-lg me-1" aria-hidden="true" />
                                            {t("grade.addPersonalNote")}
                                        </>
                                    )}
                                </Button>
                            )}
                        </div>
                    )}
                </div>
            )}
            {editing && <PersonalNoteModal grade={grade} title={title} onHide={() => setEditing(false)} />}
        </li>
    );
}

export default OwnGradeItem;
