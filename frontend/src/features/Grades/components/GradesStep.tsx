import { FormEvent, KeyboardEvent, useState } from "react";
import { Alert, Badge, Button, Form, Table } from "react-bootstrap";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import SubmitButton from "../../../components/SubmitButton";
import { useConfirm } from "../../../hooks/useConfirm";
import { useLicenseQuery } from "../../../hooks/useQueries";
import { license } from "../../../lib/helper";
import { LicenseType } from "../../../lib/types";
import { useUnsavedChangesGuard } from "../../Invitations/hooks/useUnsavedChangesGuard";
import { useSaveGradesMutation } from "../hooks/useGradeQueries";
import {
    attendedRows,
    ExamResult,
    GradeFormRow,
    gradesErrors,
    gradesForm,
    gradesPayload,
    isExamCandidate,
    mayExamine,
    noteCount,
    stepPath,
} from "../utils/Attendance";
import {
    AttendanceOverviewType,
    AttendanceRowType,
    errorMessages,
    gradeError,
    MAX_GRADE,
    MIN_GRADE,
} from "../utils/Grades";
import AttendancePage from "./AttendancePage";
import NotesModal from "./NotesModal";

type RowProps = {
    row: AttendanceRowType;
    /** Whether the user may record the exam for the license chosen. */
    examiner: boolean;
    entry: GradeFormRow;
    licenses: LicenseType[];
    disabled: boolean;
    onChange: (patch: Partial<GradeFormRow>) => void;
    onNotes: () => void;
};

/** Alt+N in a field of a row opens its notes. */
function notesShortcut(onNotes: () => void) {
    return (e: KeyboardEvent) => {
        if (e.altKey && e.key.toLowerCase() === "n") {
            e.preventDefault();
            onNotes();
        }
    };
}

function GradeCell({ row, entry, disabled, onChange, onNotes }: RowProps) {
    const { t } = useTranslation(["grades", "accounts", "common", "user"]);
    if (!row.can_grade) {
        return (
            <td className="text-body-secondary">
                {row.grade ? (
                    <>
                        <strong className="text-body">{row.grade.grade ?? "–"}</strong> {t("step.notSelfShort")}
                    </>
                ) : (
                    t("step.notSelf")
                )}
            </td>
        );
    }
    const error = gradeError(entry.grade);
    return (
        <td>
            <Form.Control
                size="sm"
                inputMode="decimal"
                autoComplete="off"
                className="table-input"
                placeholder={`${MIN_GRADE}–${MAX_GRADE}`}
                aria-label={t("step.gradeOf", { name: row.name })}
                aria-keyshortcuts="Alt+N"
                value={entry.grade}
                isInvalid={error !== null}
                disabled={disabled}
                onKeyDown={notesShortcut(onNotes)}
                onChange={(e) => onChange({ grade: e.target.value })}
            />
            <Form.Control.Feedback type="invalid">{error}</Form.Control.Feedback>
        </td>
    );
}

function NotesCell({ row, entry, onNotes }: RowProps) {
    const { t } = useTranslation(["grades", "accounts", "common", "user"]);
    const count = noteCount(entry);
    return (
        <td className="text-end">
            {/* Out of the tab order so Tab moves from grade to grade; Alt+N opens it. */}
            <Button
                variant="outline-primary"
                size="sm"
                tabIndex={-1}
                onClick={onNotes}
                aria-label={t("step.notesFor", { name: row.name })}
            >
                <i className="bi bi-chat-left-text" aria-hidden="true" /> {t("step.notes")}
                {count > 0 && (
                    <Badge bg="secondary" className="ms-1">
                        {count}
                    </Badge>
                )}
            </Button>
        </td>
    );
}

function NameCell({ row, licenses, entry }: { row: AttendanceRowType; licenses: LicenseType[]; entry: GradeFormRow }) {
    const { t } = useTranslation(["grades", "accounts", "common", "user"]);
    return (
        <td className="text-break">
            {row.name}
            {isExamCandidate(row) && row.can_grade && (
                <div className="small text-body-secondary">
                    {license(entry.exam.license, licenses) ?? t("accounts:exams.license")}
                </div>
            )}
        </td>
    );
}

function RefereeRow(props: RowProps) {
    return (
        <tr>
            <NameCell row={props.row} licenses={props.licenses} entry={props.entry} />
            <GradeCell {...props} />
            <NotesCell {...props} />
        </tr>
    );
}

function CandidateRow(props: RowProps) {
    const { t } = useTranslation(["grades", "accounts", "common", "user"]);
    const { row, entry, examiner, disabled, onChange, onNotes } = props;
    return (
        <tr>
            <NameCell row={row} licenses={props.licenses} entry={entry} />
            <GradeCell {...props} />
            <td>
                {examiner ? (
                    <Form.Select
                        size="sm"
                        className="table-select"
                        aria-label={t("step.examResultOf", { name: row.name })}
                        aria-keyshortcuts="Alt+N"
                        value={entry.exam.result}
                        disabled={disabled}
                        onKeyDown={notesShortcut(onNotes)}
                        onChange={(e) => onChange({ exam: { ...entry.exam, result: e.target.value as ExamResult } })}
                    >
                        <option value="">{t("common:select.choose")}</option>
                        <option value="passed">{t("user:exams.passed")}</option>
                        <option value="failed">{t("user:exams.failed")}</option>
                    </Form.Select>
                ) : (
                    <span className="text-body-secondary">
                        {row.exam ? (row.exam.passed ? t("user:exams.passed") : t("user:exams.failed")) : "–"}
                        {row.can_grade && (
                            <span className="d-block small">
                                {t("step.onlyExaminers", {
                                    license: license(entry.exam.license, props.licenses) ?? t("step.theLicense"),
                                })}
                            </span>
                        )}
                    </span>
                )}
            </td>
            <NotesCell {...props} />
        </tr>
    );
}

function GradesContent({ data }: { data: AttendanceOverviewType }) {
    const { t } = useTranslation(["grades", "accounts", "common", "user"]);
    const competition = data.competition;
    const licenseQuery = useLicenseQuery();
    const licenses = (licenseQuery.data ?? []) as LicenseType[];
    const [form, setForm] = useState(() => gradesForm(data));
    const [errors, setErrors] = useState<string[]>([]);
    const [notesFor, setNotesFor] = useState<number | null>(null);
    const { confirm, choose, dialog } = useConfirm();
    const snapshot = (rows: GradeFormRow[]) => JSON.stringify(gradesPayload(data, rows));
    const [saved, setSaved] = useState(() => snapshot(form));
    const dirty = snapshot(form) !== saved;
    const mutation = useSaveGradesMutation(competition.id, competition.event);
    useUnsavedChangesGuard(dirty, confirm, {
        choose,
        label: (pathname) =>
            pathname === stepPath(competition.id, "attendance")
                ? t("step.saveAndOpen")
                : t("common:unsaved.saveAndLeave"),
        save: persist,
    });

    const rows = attendedRows(data);
    const referees = rows.filter((row) => !isExamCandidate(row));
    const candidates = rows.filter(isExamCandidate);
    const entryOf = (application: number) => form.find((entry) => entry.application === application)!;
    const busy = mutation.isPending;

    function change(application: number, patch: Partial<GradeFormRow>) {
        setForm((current) => current.map((r) => (r.application === application ? { ...r, ...patch } : r)));
    }

    function rowProps(row: AttendanceRowType): RowProps {
        return {
            row,
            entry: entryOf(row.application),
            examiner: mayExamine(data, row, entryOf(row.application).exam.license),
            licenses,
            disabled: busy,
            onChange: (patch) => change(row.application, patch),
            onNotes: () => setNotesFor(row.application),
        };
    }

    function save(e: FormEvent) {
        e.preventDefault();
        persist();
    }

    /** Save the grades; tells whether they were saved. */
    async function persist(): Promise<boolean> {
        const problems = gradesErrors(data, form);
        if (problems.length) {
            setErrors(problems);
            return false;
        }
        try {
            const result = await mutation.mutateAsync(gradesPayload(data, form));
            setErrors([]);
            const fresh = gradesForm(result);
            setForm(fresh);
            setSaved(JSON.stringify(gradesPayload(result, fresh)));
            toast.success(t("step.saved"));
            return true;
        } catch (error) {
            setErrors(errorMessages(error, t("step.saveFailed")));
            return false;
        }
    }

    if (rows.length === 0) {
        return (
            <p className="text-body-secondary">
                {t("step.nobody")} <Link to={stepPath(competition.id, "attendance")}>{t("step.confirmFirst")}</Link>
            </p>
        );
    }

    const notesRow = notesFor !== null ? rows.find((r) => r.application === notesFor) : undefined;
    return (
        <>
            <Form onSubmit={save} noValidate>
                {dialog}
                {licenseQuery.isError && (
                    <Alert variant="warning" className="d-flex flex-wrap align-items-center gap-2">
                        <span className="me-auto">{t("step.licensesFailed")}</span>
                        <Button variant="outline-danger" size="sm" onClick={() => licenseQuery.refetch()}>
                            {t("common:actions.tryAgain")}
                        </Button>
                    </Alert>
                )}
                <p className="text-body-secondary" id="grades-help">
                    {t("step.help", { min: MIN_GRADE, max: MAX_GRADE })}
                    {competition.days > 1 && ` ${t("step.helpDays", { count: competition.days })}`} {t("step.helpKeys")}
                </p>
                {referees.length > 0 && (
                    <section aria-labelledby="grades-referees" className="mb-4">
                        <h2 id="grades-referees" className="h5">
                            {t("step.referees")}
                        </h2>
                        <Table size="sm" hover responsive className="align-middle mb-0">
                            <thead>
                                <tr>
                                    <th>{t("attendanceStep.referee")}</th>
                                    <th>{t("user:exams.grade")}</th>
                                    <th className="text-end">{t("step.notes")}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {referees.map((row) => (
                                    <RefereeRow key={row.application} {...rowProps(row)} />
                                ))}
                            </tbody>
                        </Table>
                    </section>
                )}
                {candidates.length > 0 && (
                    <section aria-labelledby="grades-candidates" className="mb-4">
                        <h2 id="grades-candidates" className="h5">
                            {t("step.candidates")}
                        </h2>
                        <Table size="sm" hover responsive className="align-middle mb-0">
                            <thead>
                                <tr>
                                    <th>{t("step.candidate")}</th>
                                    <th>{t("user:exams.grade")}</th>
                                    <th>{t("step.examResult")}</th>
                                    <th className="text-end">{t("step.notes")}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {candidates.map((row) => (
                                    <CandidateRow key={row.application} {...rowProps(row)} />
                                ))}
                            </tbody>
                        </Table>
                    </section>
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
                <div className="d-flex flex-wrap gap-2">
                    <Link to={stepPath(competition.id, "attendance")} className="btn btn-outline-secondary">
                        {t("step.back")}
                    </Link>
                    <SubmitButton busy={busy} busyLabel={t("common:saving")}>
                        {t("step.submit")}
                    </SubmitButton>
                </div>
            </Form>
            {/* Outside the form: the modal's own form would submit it too. */}
            {notesRow && (
                <NotesModal
                    row={notesRow}
                    entry={entryOf(notesRow.application)}
                    canEditAdminNote={data.can_edit_admin_note}
                    licenses={licenses}
                    examinable={data.examinable_licenses}
                    onHide={() => setNotesFor(null)}
                    onApply={(entry) => {
                        change(notesRow.application, entry);
                        setNotesFor(null);
                    }}
                />
            )}
        </>
    );
}

/** Step 2: the grades of those who attended and the exam results. */
function GradesStep({ pk }: { pk: number }) {
    return (
        <AttendancePage pk={pk} step="grades">
            {(data) => <GradesContent key={data.competition.id} data={data} />}
        </AttendancePage>
    );
}

export default GradesStep;
