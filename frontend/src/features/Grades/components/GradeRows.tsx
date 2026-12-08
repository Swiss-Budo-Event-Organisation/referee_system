import { KeyboardEvent } from "react";
import { Badge, Button, Form } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { license } from "../../../lib/helper";
import { LicenseType } from "../../../lib/types";
import { ExamResult, GradeFormRow, isExamCandidate, noteCount } from "../utils/Attendance";
import { AttendanceRowType, gradeError, MAX_GRADE, MIN_GRADE } from "../utils/Grades";

export type RowProps = {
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
                        <strong className="text-body">{row.grade.grade ?? "–"}</strong>{" "}
                        {row.locked ? t("step.lockedShort") : t("step.notSelfShort")}
                    </>
                ) : row.locked ? (
                    t("step.locked")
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
            {/* In the tab order, so the keyboard reaches it; Alt+N in the row's fields opens it too. */}
            <Button
                variant="outline-primary"
                size="sm"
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

export function RefereeRow(props: RowProps) {
    return (
        <tr>
            <NameCell row={props.row} licenses={props.licenses} entry={props.entry} />
            <GradeCell {...props} />
            <NotesCell {...props} />
        </tr>
    );
}

export function CandidateRow(props: RowProps) {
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
