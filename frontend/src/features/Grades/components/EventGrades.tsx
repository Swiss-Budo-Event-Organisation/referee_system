import { Card } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import LoadError from "../../../components/LoadError";
import LoadingIndicator from "../../../components/LoadingIndicator";
import { useEventGradesQuery } from "../hooks/useGradeQueries";
import { GradeType } from "../utils/Grades";
import DeleteGradeButton from "./DeleteGradeButton";
import ExamsCounted from "./ExamsCounted";
import GradeNote from "./GradeNote";

function EventGrade({ grade }: { grade: GradeType }) {
    const { t } = useTranslation(["grades", "common"]);
    return (
        <li className="border-bottom py-2">
            <div className="d-flex flex-wrap align-items-baseline column-gap-2">
                <span className="me-auto text-break">{grade.referee_name}</span>
                <strong>{grade.grade ?? t("grade.noGrade")}</strong>
                {grade.can_delete && <DeleteGradeButton grade={grade} />}
            </div>
            {grade.entered_by_name && (
                <div className="small text-body-secondary">{t("grade.enteredBy", { name: grade.entered_by_name })}</div>
            )}
            <ExamsCounted grade={grade} className="small" />
            {grade.feedback_note && (
                <div className="small mt-1">
                    <span className="fw-semibold">{t("grade.feedbackNote")}</span>{" "}
                    <span className="text-pre-line">{grade.feedback_note}</span>
                </div>
            )}
            {grade.personal_note !== undefined && grade.personal_note !== "" && (
                <div className="small mt-1">
                    <span className="fw-semibold">{t("grade.yourPersonalNote")}</span>{" "}
                    <span className="text-pre-line">{grade.personal_note}</span>
                </div>
            )}
            {grade.can_edit_admin_note && (
                <GradeNote
                    grade={grade}
                    field="admin_note"
                    label={t("grade.adminNote")}
                    help={t("grade.adminNoteHelp")}
                />
            )}
        </li>
    );
}

/** The grades given at an event; shown once there are any. */
function EventGrades({ event }: { event: number }) {
    const { t } = useTranslation(["grades", "common"]);
    const query = useEventGradesQuery(event);
    if (query.isPending) return <LoadingIndicator size="md" />;
    if (query.isError) {
        return <LoadError className="mt-4" message={t("event.loadFailed")} onRetry={() => query.refetch()} />;
    }
    // Shown once there are grades; before the event there are none to show.
    if (query.data.length === 0) return null;
    return (
        <Card className="mt-4">
            <Card.Header as="h2" className="h6 mb-0 py-2">
                {t("common:titles.grades")}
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
