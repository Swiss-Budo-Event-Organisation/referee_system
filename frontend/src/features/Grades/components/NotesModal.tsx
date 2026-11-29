import { useState } from "react";
import { Button, Form, Modal } from "react-bootstrap";
import { LicenseType } from "../../../lib/types";
import { GradeFormRow, isExamCandidate } from "../utils/Attendance";
import { AttendanceRowType } from "../utils/Grades";

type Props = {
    row: AttendanceRowType;
    entry: GradeFormRow;
    canEditAdminNote: boolean;
    licenses: LicenseType[];
    /** The licenses whose exams the user may record. */
    examinable: number[];
    onApply: (entry: GradeFormRow) => void;
    onHide: () => void;
};

/**
 * The optional notes of one referee: the note from the head referee, the
 * administrative note and, for exam candidates, the exam's license and
 * notes. They are saved with the grades.
 */
function NotesModal({ row, entry, canEditAdminNote, licenses, examinable, onApply, onHide }: Props) {
    const [draft, setDraft] = useState(entry);
    const id = (field: string) => `notes-${row.application}-${field}`;
    const titleId = id("title");
    // Examiners of any license may choose among the licenses they examine.
    const exam = isExamCandidate(row) && row.can_grade && examinable.length > 0;
    const examiner = examinable.includes(draft.exam.license);
    const choices = licenses.filter((l) => examinable.includes(l.id) || l.id === draft.exam.license);
    const noGrade = draft.grade.trim() === "";
    const setExam = (patch: Partial<GradeFormRow["exam"]>) => setDraft({ ...draft, exam: { ...draft.exam, ...patch } });

    return (
        <Modal show onHide={onHide} aria-labelledby={titleId}>
            <Form
                onSubmit={(e) => {
                    e.preventDefault();
                    onApply(draft);
                }}
            >
                <Modal.Header closeButton>
                    <Modal.Title id={titleId}>Notes for {row.name}</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    {row.grade?.entered_by_name && (
                        <p className="small text-body-secondary">Grade entered by {row.grade.entered_by_name}</p>
                    )}
                    {row.can_grade && (
                        <Form.Group controlId={id("feedback")} className="mb-3">
                            <Form.Label>Note to {row.name}</Form.Label>
                            <Form.Control
                                as="textarea"
                                rows={3}
                                value={draft.feedbackNote}
                                aria-describedby={id("feedback-help")}
                                onChange={(e) => setDraft({ ...draft, feedbackNote: e.target.value })}
                            />
                            <Form.Text id={id("feedback-help")}>
                                The referee, the head referees, the admins and staff members can read it.
                                {noGrade && " It is saved only with a grade."}
                            </Form.Text>
                        </Form.Group>
                    )}
                    {canEditAdminNote && (
                        <Form.Group controlId={id("admin")} className="mb-3">
                            <Form.Label>Administrative note</Form.Label>
                            <Form.Control
                                as="textarea"
                                rows={3}
                                value={draft.adminNote}
                                aria-describedby={id("admin-help")}
                                onChange={(e) => setDraft({ ...draft, adminNote: e.target.value })}
                            />
                            <Form.Text id={id("admin-help")}>
                                Only admins, head referees and staff members can read it.
                                {noGrade && " It is saved only with a grade."}
                            </Form.Text>
                        </Form.Group>
                    )}
                    {exam && (
                        <fieldset>
                            <legend className="fs-6 fw-semibold">Exam</legend>
                            <Form.Group controlId={id("license")} className="mb-3">
                                <Form.Label>License</Form.Label>
                                <Form.Select
                                    value={draft.exam.license}
                                    aria-describedby={id("license-help")}
                                    onChange={(e) => setExam({ license: Number(e.target.value) })}
                                >
                                    {choices.map((l) => (
                                        <option key={l.id} value={l.id} disabled={!examinable.includes(l.id)}>
                                            {l.name}
                                        </option>
                                    ))}
                                </Form.Select>
                                <Form.Text id={id("license-help")}>
                                    {examiner
                                        ? "The next higher license by default. You can choose among those you examine."
                                        : "Only examiners of this license can record the exam."}
                                </Form.Text>
                            </Form.Group>
                            <Form.Group controlId={id("exam-external")} className="mb-3">
                                <Form.Label>Note to the candidate</Form.Label>
                                <Form.Control
                                    as="textarea"
                                    rows={2}
                                    value={draft.exam.noteExternal}
                                    disabled={!examiner}
                                    onChange={(e) => setExam({ noteExternal: e.target.value })}
                                />
                            </Form.Group>
                            <Form.Group controlId={id("exam-internal")}>
                                <Form.Label>Internal note</Form.Label>
                                <Form.Control
                                    as="textarea"
                                    rows={2}
                                    value={draft.exam.noteInternal}
                                    disabled={!examiner}
                                    aria-describedby={id("exam-internal-help")}
                                    onChange={(e) => setExam({ noteInternal: e.target.value })}
                                />
                                <Form.Text id={id("exam-internal-help")}>
                                    For the examination committee; the candidate can't read it.
                                </Form.Text>
                            </Form.Group>
                        </fieldset>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="outline-secondary" onClick={onHide}>
                        Cancel
                    </Button>
                    <Button type="submit">Apply</Button>
                </Modal.Footer>
            </Form>
        </Modal>
    );
}

export default NotesModal;
