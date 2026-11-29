import { FormEvent, useEffect, useState } from "react";
import { Alert, Badge, Button, Form, InputGroup, Table } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import SubmitButton from "../../../components/SubmitButton";
import { useConfirm } from "../../../hooks/useConfirm";
import { useRefereesQuery } from "../../Events/hooks/useEventFormQueries";
import { RefereeOptionType } from "../../Events/utils/EventForm";
import { useUnsavedChangesGuard } from "../../Invitations/hooks/useUnsavedChangesGuard";
import { useSaveAttendanceMutation } from "../hooks/useGradeQueries";
import {
    ATTENDANCE_OPTIONS,
    attendanceErrors,
    AttendanceForm,
    attendanceForm,
    attendancePayload,
    gradesToRemove,
    markAllAttended,
    stepPath,
} from "../utils/Attendance";
import { Attendance, AttendanceOverviewType, errorMessages } from "../utils/Grades";
import AttendancePage from "./AttendancePage";

function AddReferee({
    listed,
    onAdd,
    disabled,
}: {
    listed: Set<number>;
    onAdd: (r: RefereeOptionType) => void;
    disabled: boolean;
}) {
    const query = useRefereesQuery();
    const [selected, setSelected] = useState("");
    const options = ((query.data ?? []) as RefereeOptionType[]).filter((r) => !listed.has(r.id));

    function add() {
        const referee = options.find((r) => String(r.id) === selected);
        if (!referee) return;
        onAdd(referee);
        setSelected("");
    }

    return (
        <Form.Group controlId="attendance-add" className="mb-3" style={{ maxWidth: "32rem" }}>
            <Form.Label>Add a referee who was not invited</Form.Label>
            <InputGroup>
                <Form.Select
                    value={selected}
                    disabled={disabled || query.isLoading}
                    onChange={(e) => setSelected(e.target.value)}
                    aria-describedby="attendance-add-help"
                >
                    <option value="">{query.isError ? "The referees could not be loaded" : "Choose…"}</option>
                    {options.map((r) => (
                        <option key={r.id} value={r.id}>
                            {r.name}
                        </option>
                    ))}
                </Form.Select>
                <Button variant="outline-secondary" onClick={add} disabled={disabled || !selected}>
                    Add as attended
                </Button>
            </InputGroup>
            <Form.Text id="attendance-add-help">They are recorded as referees.</Form.Text>
        </Form.Group>
    );
}

function AttendanceContent({ data }: { data: AttendanceOverviewType }) {
    const navigate = useNavigate();
    const competition = data.competition;
    const [form, setForm] = useState<AttendanceForm>(() => attendanceForm(data));
    const [errors, setErrors] = useState<string[]>([]);
    const [next, setNext] = useState(false);
    // Marks the referees without a choice once saving was tried.
    const [showMissing, setShowMissing] = useState(false);
    const { confirm, choose, dialog } = useConfirm();
    const snapshot = (value: AttendanceForm) => JSON.stringify(attendancePayload(data, value));
    const [saved, setSaved] = useState(() => snapshot(form));
    const dirty = snapshot(form) !== saved;
    const mutation = useSaveAttendanceMutation(competition.id, competition.event);
    useUnsavedChangesGuard(dirty, confirm, {
        choose,
        label: (pathname) =>
            pathname === stepPath(competition.id, "grades") ? "Save and open grades" : "Save and leave",
        save: persist,
    });
    const listed = new Set([...data.referees.map((r) => r.referee), ...form.added.map((a) => a.referee)]);

    // Continue once the saved form no longer counts as changed.
    useEffect(() => {
        if (next && !dirty) navigate(stepPath(competition.id, "grades"));
    }, [next, dirty, navigate, competition.id]);

    function setChoice(application: number, value: Attendance) {
        setForm((current) => ({ ...current, choices: { ...current.choices, [application]: value } }));
    }

    async function save(e: FormEvent) {
        e.preventDefault();
        if (await persist()) setNext(true);
    }

    /** Save the attendance; tells whether it was saved. */
    async function persist(): Promise<boolean> {
        const problems = attendanceErrors(data, form);
        if (problems.length) {
            setErrors(problems);
            setShowMissing(true);
            return false;
        }
        const removed = gradesToRemove(data, form);
        if (removed.length) {
            const confirmed = await confirm({
                title: "Remove grades?",
                body: `Saving removes the grade or exam of those who no longer attended: ${removed.join(", ")}.`,
                confirmLabel: "Save and remove",
            });
            if (!confirmed) return false;
        }
        try {
            const result = await mutation.mutateAsync(attendancePayload(data, form));
            setErrors([]);
            const fresh = attendanceForm(result);
            setForm(fresh);
            setSaved(JSON.stringify(attendancePayload(result, fresh)));
            toast.success("The attendance was saved.");
            if (result.removed_grades?.length) {
                toast.info(`Grades or exams removed: ${result.removed_grades.join(", ")}.`);
            }
            return true;
        } catch (error) {
            setErrors(errorMessages(error, "The attendance could not be saved."));
            return false;
        }
    }

    const busy = mutation.isPending;
    return (
        <Form onSubmit={save} noValidate>
            {dialog}
            <p className="text-body-secondary">
                Mark everyone as attended, no show or cancelled (the invitation is cancelled). The grades follow in the
                next step.
            </p>
            <div className="d-flex flex-wrap gap-2 mb-2">
                <Button
                    variant="outline-primary"
                    onClick={() => setForm(markAllAttended(data, form))}
                    disabled={busy || data.referees.length === 0}
                >
                    <i className="bi bi-check2-all" aria-hidden="true" /> Mark all as attended
                </Button>
            </div>
            {data.referees.length === 0 && form.added.length === 0 ? (
                <p className="text-body-secondary">No referees were invited to this competition.</p>
            ) : (
                <Table size="sm" hover responsive className="align-middle mb-3">
                    <thead>
                        <tr>
                            <th>Referee</th>
                            <th>Role</th>
                            <th>Attendance</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data.referees.map((row) => (
                            <tr key={row.application}>
                                <td className="text-break">
                                    {row.name}
                                    {!row.invited && (
                                        <Badge bg="body-tertiary" className="border text-body fw-normal ms-2">
                                            not invited
                                        </Badge>
                                    )}
                                </td>
                                <td>{row.role_display}</td>
                                <td>
                                    <Form.Select
                                        size="sm"
                                        style={{ minWidth: "9rem" }}
                                        aria-label={`Attendance of ${row.name}`}
                                        value={form.choices[row.application] ?? ""}
                                        isInvalid={showMissing && !form.choices[row.application]}
                                        disabled={busy}
                                        onChange={(e) => setChoice(row.application, e.target.value as Attendance)}
                                    >
                                        {!form.choices[row.application] && (
                                            <option value="" disabled>
                                                Choose…
                                            </option>
                                        )}
                                        {ATTENDANCE_OPTIONS.map((o) => (
                                            <option key={o.value} value={o.value}>
                                                {o.label}
                                            </option>
                                        ))}
                                    </Form.Select>
                                </td>
                            </tr>
                        ))}
                        {form.added.map((added) => (
                            <tr key={`added-${added.referee}`}>
                                <td className="text-break">
                                    {added.name}
                                    <Badge bg="info" text="dark" className="fw-normal ms-2">
                                        added
                                    </Badge>
                                </td>
                                <td>Referee</td>
                                <td>
                                    Attended
                                    <Button
                                        variant="link"
                                        size="sm"
                                        className="px-2 py-1 ms-1 lh-1 text-body-secondary"
                                        aria-label={`Remove ${added.name}`}
                                        disabled={busy}
                                        onClick={() =>
                                            setForm((current) => ({
                                                ...current,
                                                added: current.added.filter((a) => a.referee !== added.referee),
                                            }))
                                        }
                                    >
                                        <i className="bi bi-x-lg" aria-hidden="true" />
                                    </Button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </Table>
            )}
            <AddReferee
                listed={listed}
                disabled={busy}
                onAdd={(r) =>
                    setForm((current) => ({ ...current, added: [...current.added, { referee: r.id, name: r.name }] }))
                }
            />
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
            <SubmitButton busy={busy} busyLabel="Saving…">
                Save and continue to grades
            </SubmitButton>
        </Form>
    );
}

/** Step 1: who of the invited referees attended, and who else came. */
function AttendanceStep({ pk }: { pk: number }) {
    return (
        <AttendancePage pk={pk} step="attendance">
            {(data) => <AttendanceContent key={data.competition.id} data={data} />}
        </AttendancePage>
    );
}

export default AttendanceStep;
