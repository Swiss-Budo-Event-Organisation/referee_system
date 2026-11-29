import { useState } from "react";
import { Button, Modal } from "react-bootstrap";
import { Trans, useTranslation } from "react-i18next";
import { GradeType } from "../utils/Grades";
import ExamsCounted from "./ExamsCounted";
import GradeNote from "./GradeNote";

type Props = {
    grade: GradeType;
    /** What the grade is for, e.g. the event's name. */
    title: string;
    show: boolean;
    onHide: () => void;
};

/** The user's grade with the notes they may read, and their personal note to edit. */
export function GradeModal({ grade, title, show, onHide }: Props) {
    const { t } = useTranslation(["grades", "common"]);
    return (
        <Modal show={show} onHide={onHide} aria-labelledby={`grade-${grade.id}-title`}>
            <Modal.Header closeButton>
                <Modal.Title id={`grade-${grade.id}-title`} as="h2" className="h5">
                    {t("grade.title", { title })}
                </Modal.Title>
            </Modal.Header>
            <Modal.Body>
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
                <ExamsCounted grade={grade} className="mt-1" />
                {grade.feedback_note && (
                    <div className="mt-2">
                        <span className="fw-semibold">{t("grade.feedbackNote")}</span>{" "}
                        <span style={{ whiteSpace: "pre-line" }}>{grade.feedback_note}</span>
                    </div>
                )}
                {grade.admin_note && (
                    <div className="mt-2">
                        <span className="fw-semibold">{t("grade.adminNoteLabel")}</span>{" "}
                        <span style={{ whiteSpace: "pre-line" }}>{grade.admin_note}</span>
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
            </Modal.Body>
            <Modal.Footer>
                <Button variant="secondary" onClick={onHide}>
                    {t("common:actions.close")}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}

/** A button opening the user's grade. */
function ShowGrade({ grade, title }: { grade: GradeType; title: string }) {
    const { t } = useTranslation(["grades", "common"]);
    const [show, setShow] = useState(false);
    return (
        <>
            <Button variant="outline-primary" onClick={() => setShow(true)}>
                <i className="bi bi-award me-1" aria-hidden="true" /> {t("grade.show")}
            </Button>
            <GradeModal grade={grade} title={title} show={show} onHide={() => setShow(false)} />
        </>
    );
}

export default ShowGrade;
