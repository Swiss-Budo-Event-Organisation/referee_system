import { useState } from "react";
import { Button, Modal } from "react-bootstrap";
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
    return (
        <Modal show={show} onHide={onHide} aria-labelledby={`grade-${grade.id}-title`}>
            <Modal.Header closeButton>
                <Modal.Title id={`grade-${grade.id}-title`} as="h2" className="h5">
                    Grade for {title}
                </Modal.Title>
            </Modal.Header>
            <Modal.Body>
                <div>
                    Grade: <strong>{grade.grade ?? "none"}</strong>
                    {grade.entered_by_name && (
                        <span className="text-body-secondary small"> (entered by {grade.entered_by_name})</span>
                    )}
                </div>
                <ExamsCounted grade={grade} className="mt-1" />
                {grade.feedback_note && (
                    <div className="mt-2">
                        <span className="fw-semibold">Note from the head referee:</span>{" "}
                        <span style={{ whiteSpace: "pre-line" }}>{grade.feedback_note}</span>
                    </div>
                )}
                {grade.admin_note && (
                    <div className="mt-2">
                        <span className="fw-semibold">Administrative note:</span>{" "}
                        <span style={{ whiteSpace: "pre-line" }}>{grade.admin_note}</span>
                    </div>
                )}
                {grade.can_edit_personal_note && (
                    <GradeNote grade={grade} field="personal_note" label="Personal note" help="Only you can see it." />
                )}
            </Modal.Body>
            <Modal.Footer>
                <Button variant="secondary" onClick={onHide}>
                    Close
                </Button>
            </Modal.Footer>
        </Modal>
    );
}

/** A button opening the user's grade. */
function ShowGrade({ grade, title }: { grade: GradeType; title: string }) {
    const [show, setShow] = useState(false);
    return (
        <>
            <Button variant="outline-primary" onClick={() => setShow(true)}>
                <i className="bi bi-award me-1" aria-hidden="true" /> Show the grade
            </Button>
            <GradeModal grade={grade} title={title} show={show} onHide={() => setShow(false)} />
        </>
    );
}

export default ShowGrade;
