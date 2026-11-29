import { Card } from "react-bootstrap";
import { useEventGradesQuery } from "../hooks/useGradeQueries";
import { GradeType } from "../utils/Grades";
import ExamsCounted from "./ExamsCounted";
import GradeNote from "./GradeNote";

function EventGrade({ grade }: { grade: GradeType }) {
    return (
        <li className="border-bottom py-2">
            <div className="d-flex flex-wrap align-items-baseline column-gap-2">
                <span className="me-auto text-break">{grade.referee_name}</span>
                <strong>{grade.grade ?? "No grade"}</strong>
            </div>
            {grade.entered_by_name && (
                <div className="small text-body-secondary">Entered by {grade.entered_by_name}</div>
            )}
            <ExamsCounted grade={grade} className="small" />
            {grade.feedback_note && (
                <div className="small mt-1">
                    <span className="fw-semibold">Note from the head referee:</span>{" "}
                    <span style={{ whiteSpace: "pre-line" }}>{grade.feedback_note}</span>
                </div>
            )}
            {grade.personal_note !== undefined && grade.personal_note !== "" && (
                <div className="small mt-1">
                    <span className="fw-semibold">Your personal note:</span>{" "}
                    <span style={{ whiteSpace: "pre-line" }}>{grade.personal_note}</span>
                </div>
            )}
            {grade.can_edit_admin_note && (
                <GradeNote
                    grade={grade}
                    field="admin_note"
                    label="Administrative note"
                    help="Only admins, head referees and staff members can read it."
                />
            )}
        </li>
    );
}

/** The grades given at an event; shown once there are any. */
function EventGrades({ event }: { event: number }) {
    const query = useEventGradesQuery(event);
    if (!query.data || query.data.length === 0) return null;
    return (
        <Card className="mt-4">
            <Card.Header as="h2" className="h6 mb-0 py-2">
                Grades
            </Card.Header>
            <Card.Body className="py-1">
                <ul className="list-unstyled mb-0">
                    {query.data.map((grade) => (
                        <EventGrade key={grade.id} grade={grade} />
                    ))}
                </ul>
            </Card.Body>
        </Card>
    );
}

export default EventGrades;
