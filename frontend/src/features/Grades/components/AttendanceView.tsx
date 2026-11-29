import { FormEvent, useState } from "react";
import { Alert, Badge, Card, Form } from "react-bootstrap";
import { Link } from "react-router-dom";
import { isAxiosError } from "axios";
import { toast } from "react-toastify";
import { extractDay } from "../../../lib/helper";
import LoadingIndicator from "../../../components/LoadingIndicator";
import SubmitButton from "../../../components/SubmitButton";
import { useConfirm } from "../../../hooks/useConfirm";
import StatusBadge from "../../Events/components/StatusBadge";
import { useUnsavedChangesGuard } from "../../Invitations/hooks/useUnsavedChangesGuard";
import NotFound from "../../../pages/NotFound";
import { useAttendanceQuery, useSaveAttendanceMutation } from "../hooks/useGradeQueries";
import {
    AttendanceFormRow,
    attendanceForm,
    AttendanceOverviewType,
    attendancePayload,
    AttendanceRowType,
    errorMessages,
    gradeError,
    MAX_GRADE,
    mayBeGraded,
    MIN_GRADE,
} from "../utils/Grades";

const ATTENDANCE_OPTIONS: { value: boolean | null; label: string }[] = [
    { value: true, label: "Attended" },
    { value: false, label: "Did not attend" },
    { value: null, label: "Not confirmed" },
];

type RowProps = {
    row: AttendanceRowType;
    form: AttendanceFormRow;
    canEditAdminNote: boolean;
    disabled: boolean;
    onChange: (patch: Partial<AttendanceFormRow>) => void;
};

function GradeFields({ row, form, canEditAdminNote, disabled, onChange }: RowProps) {
    const id = (field: string) => `attendance-${row.application}-${field}`;
    const error = gradeError(form.grade);
    const hasGrade = form.grade.trim() !== "";

    if (row.passed_exam) {
        return (
            <p className="text-body-secondary mb-0">Passed an exam at this event: only the exam grade is recorded.</p>
        );
    }
    if (!row.can_grade) {
        return row.grade ? (
            <p className="mb-0">
                Grade: <strong>{row.grade.grade}</strong>
            </p>
        ) : (
            <p className="text-body-secondary mb-0">You can't grade yourself.</p>
        );
    }
    if (!mayBeGraded(row, form)) {
        return <p className="text-body-secondary mb-0">Only referees who attended can get a grade.</p>;
    }
    return (
        <>
            <Form.Group controlId={id("grade")} className="mb-2" style={{ maxWidth: "12rem" }}>
                <Form.Label>Grade (optional)</Form.Label>
                <Form.Control
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={`${MIN_GRADE}–${MAX_GRADE}`}
                    value={form.grade}
                    isInvalid={error !== null}
                    disabled={disabled}
                    aria-describedby={id("grade-help")}
                    onChange={(e) => onChange({ grade: e.target.value })}
                />
                <Form.Control.Feedback type="invalid">{error}</Form.Control.Feedback>
                <Form.Text id={id("grade-help")}>
                    From {MIN_GRADE} to {MAX_GRADE}, up to two decimal places.
                </Form.Text>
            </Form.Group>
            {hasGrade && (
                <Form.Group controlId={id("feedback")} className="mb-2">
                    <Form.Label>Note to {row.name}</Form.Label>
                    <Form.Control
                        as="textarea"
                        rows={2}
                        value={form.feedbackNote}
                        disabled={disabled}
                        aria-describedby={id("feedback-help")}
                        onChange={(e) => onChange({ feedbackNote: e.target.value })}
                    />
                    <Form.Text id={id("feedback-help")}>
                        The referee, the head referees and staff members can read it.
                    </Form.Text>
                </Form.Group>
            )}
            {hasGrade && canEditAdminNote && (
                <Form.Group controlId={id("admin")} className="mb-2">
                    <Form.Label>Administrative note</Form.Label>
                    <Form.Control
                        as="textarea"
                        rows={2}
                        value={form.adminNote}
                        disabled={disabled}
                        aria-describedby={id("admin-help")}
                        onChange={(e) => onChange({ adminNote: e.target.value })}
                    />
                    <Form.Text id={id("admin-help")}>Only admins and staff members can read it.</Form.Text>
                </Form.Group>
            )}
            {row.grade?.entered_by_name && (
                <p className="small text-body-secondary mb-0">Entered by {row.grade.entered_by_name}</p>
            )}
        </>
    );
}

function RefereeRow(props: RowProps) {
    const { row, form, disabled, onChange } = props;
    return (
        <Card as="li" className="mb-2">
            <Card.Body>
                <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                    <h2 className="h6 mb-0 me-auto text-break">{row.name}</h2>
                    <Badge bg="body-tertiary" className="border text-body fw-normal">
                        {row.role_display}
                    </Badge>
                    <StatusBadge status={row.status} label={row.status_display} />
                </div>
                <fieldset className="mb-2">
                    <legend className="fs-6 mb-1">
                        Attendance <span className="visually-hidden">of {row.name}</span>
                    </legend>
                    {ATTENDANCE_OPTIONS.map((option) => (
                        <Form.Check
                            key={String(option.value)}
                            inline
                            type="radio"
                            id={`attendance-${row.application}-${String(option.value)}`}
                            name={`attendance-${row.application}`}
                            label={option.label}
                            checked={form.attended === option.value}
                            disabled={disabled}
                            onChange={() => onChange({ attended: option.value })}
                        />
                    ))}
                    {row.attended_other_day && (
                        <div className="small text-body-secondary">Attended another day of the event.</div>
                    )}
                </fieldset>
                <GradeFields {...props} />
            </Card.Body>
        </Card>
    );
}

function AttendanceContent({ data }: { data: AttendanceOverviewType }) {
    const competition = data.competition;
    const [form, setForm] = useState(() => attendanceForm(data));
    const [errors, setErrors] = useState<string[]>([]);
    const { confirm, dialog } = useConfirm();
    const snapshot = (rows: AttendanceFormRow[]) => JSON.stringify(attendancePayload(data, rows));
    const [saved, setSaved] = useState(() => snapshot(form));
    const dirty = snapshot(form) !== saved;
    useUnsavedChangesGuard(dirty, confirm);
    const mutation = useSaveAttendanceMutation(competition.id, competition.event);
    const rows = new Map(data.referees.map((row) => [row.application, row]));
    const invalid = form.some((entry) => {
        const row = rows.get(entry.application)!;
        return row.can_grade && mayBeGraded(row, entry) && gradeError(entry.grade) !== null;
    });

    function change(application: number, patch: Partial<AttendanceFormRow>) {
        setForm((current) => current.map((r) => (r.application === application ? { ...r, ...patch } : r)));
    }

    function save(e: FormEvent) {
        e.preventDefault();
        if (invalid) {
            setErrors(["Correct the grades marked in red."]);
            return;
        }
        mutation.mutate(attendancePayload(data, form), {
            onSuccess: (result) => {
                setErrors([]);
                const next = attendanceForm(result);
                setForm(next);
                setSaved(JSON.stringify(attendancePayload(result, next)));
                toast.success("The attendance and grades were saved.");
            },
            onError: (error) => setErrors(errorMessages(error, "The attendance could not be saved.")),
        });
    }

    return (
        <Form onSubmit={save} noValidate>
            {dialog}
            <p className="text-body-secondary">
                Confirm who attended and, if you like, grade them. Not every referee needs a grade.
                {competition.days > 1 &&
                    ` The event lasts ${competition.days} days, but each referee gets only one grade for all of it.`}
            </p>
            {data.referees.length === 0 ? (
                <p className="text-body-secondary">No referees were invited to this competition.</p>
            ) : (
                <ul className="list-unstyled mb-3">
                    {data.referees.map((row) => (
                        <RefereeRow
                            key={row.application}
                            row={row}
                            form={form.find((r) => r.application === row.application)!}
                            canEditAdminNote={data.can_edit_admin_note}
                            disabled={mutation.isPending}
                            onChange={(patch) => change(row.application, patch)}
                        />
                    ))}
                </ul>
            )}
            {errors.length > 0 && (
                <Alert variant="danger" role="alert">
                    {errors.length === 1 ? (
                        errors[0]
                    ) : (
                        <ul className="mb-0">
                            {errors.map((message) => (
                                <li key={message}>{message}</li>
                            ))}
                        </ul>
                    )}
                </Alert>
            )}
            {data.referees.length > 0 && (
                <SubmitButton busy={mutation.isPending} busyLabel="Saving…">
                    Save
                </SubmitButton>
            )}
        </Form>
    );
}

/** The attendance and grades of a competition, for its head referee and staff. */
function AttendanceView({ pk }: { pk: number }) {
    const query = useAttendanceQuery(pk);
    if (query.isLoading) return <LoadingIndicator />;
    if (query.isError || !query.data) {
        const status = isAxiosError(query.error) ? query.error.response?.status : undefined;
        if (status === 404) return <NotFound />;
        return (
            <Alert variant="warning" className="mt-4">
                {status === 403
                    ? "Only the head referee and staff members can confirm the attendance, once the competition has started."
                    : "The attendance could not be loaded. Please reload the page."}
            </Alert>
        );
    }
    const competition = query.data.competition;
    return (
        <>
            <Link to={`/events/${competition.event}`} className="d-inline-block mb-2">
                <i className="bi bi-arrow-left" aria-hidden="true" /> Back to event
            </Link>
            <h1 className="mb-1">Attendance and grades</h1>
            <p className="mb-3">
                {competition.event_name}, {extractDay(competition.start)}
            </p>
            <AttendanceContent key={competition.id} data={query.data} />
        </>
    );
}

export default AttendanceView;
