import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Form, Modal } from "react-bootstrap";
import { toast } from "react-toastify";
import MultiSelectDropdown from "../../../components/MultiSelectDropdown";
import LoadingIndicator from "../../../components/LoadingIndicator";
import SubmitButton from "../../../components/SubmitButton";
import { useLicenseQuery } from "../../../hooks/useQueries";
import { useGroupsQuery } from "../hooks/useAccountQueries";
import { approveAccount, fieldErrors, PendingAccountType } from "../utils/Accounts";
import { ExamRow, examsIncomplete, heldExaminations } from "../utils/HeldExams";
import HeldExamsFields from "./HeldExamsFields";

type Props = { account: PendingAccountType; show: boolean; onHide: () => void };

/**
 * Approve a registration: optionally assign groups and record examinations
 * the person already passed. The person then gets an e-mail with a link.
 */
function ApproveModal({ account, show, onHide }: Props) {
    const groups = useGroupsQuery(show);
    const licenses = useLicenseQuery();
    const queryClient = useQueryClient();
    const [selectedGroups, setSelectedGroups] = useState<number[]>([]);
    const [rows, setRows] = useState<ExamRow[]>([]);
    const [errors, setErrors] = useState<string[]>([]);
    const name = `${account.first_name} ${account.last_name}`.trim() || account.username;

    const mutation = useMutation({
        mutationFn: () =>
            approveAccount(account.id, {
                groups: selectedGroups,
                examinations: heldExaminations(rows),
            }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["accounts", "pending"] });
            toast.success(`The account of ${name} was approved.`);
            onHide();
        },
        onError: (error) => setErrors(Object.values(fieldErrors(error)).flat()),
    });

    const incomplete = examsIncomplete(rows);

    /** The next approval starts afresh. */
    function reset() {
        setRows([]);
        setSelectedGroups([]);
        setErrors([]);
    }

    return (
        <Modal show={show} onHide={onHide} onExited={reset} size="lg" aria-labelledby={`approve-title-${account.id}`}>
            <Modal.Header closeButton>
                <Modal.Title id={`approve-title-${account.id}`}>Approve {name}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {errors.map((message) => (
                    <Alert key={message} variant="danger">
                        {message}
                    </Alert>
                ))}
                <Form.Group className="mb-4">
                    <Form.Label htmlFor={`approve-groups-${account.id}`}>Groups</Form.Label>
                    {groups.isLoading ? (
                        <LoadingIndicator center={false} />
                    ) : groups.isError ? (
                        <Alert variant="warning" className="mb-0">
                            The groups could not be loaded. You can approve the account without groups and add them
                            later.
                        </Alert>
                    ) : (
                        <MultiSelectDropdown
                            id={`approve-groups-${account.id}`}
                            options={(groups.data ?? []).map((g) => ({ value: g.id, label: g.name }))}
                            selected={selectedGroups}
                            onChange={setSelectedGroups}
                            placeholder="No groups"
                        />
                    )}
                </Form.Group>
                <h3 className="h6">Examinations already passed</h3>
                <HeldExamsFields rows={rows} onChange={setRows} licenses={licenses.data} failed={licenses.isError} />
            </Modal.Body>
            <Modal.Footer>
                {incomplete && (
                    <Form.Text id={`approve-hint-${account.id}`} className="me-auto">
                        Choose a license and a date for every examination, or remove it.
                    </Form.Text>
                )}
                <Button variant="secondary" onClick={onHide}>
                    Cancel
                </Button>
                <SubmitButton
                    type="button"
                    variant="success"
                    disabled={incomplete}
                    busy={mutation.isPending}
                    busyLabel="Approving…"
                    onClick={() => mutation.mutate()}
                    aria-describedby={incomplete ? `approve-hint-${account.id}` : undefined}
                >
                    <i className="bi bi-check-lg me-1" aria-hidden="true" /> Approve
                </SubmitButton>
            </Modal.Footer>
        </Modal>
    );
}

export default ApproveModal;
