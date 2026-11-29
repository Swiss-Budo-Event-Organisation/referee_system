import { FormEvent, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Col, Form, Modal, Row } from "react-bootstrap";
import { toast } from "react-toastify";
import LoadingIndicator from "../../../components/LoadingIndicator";
import SubmitButton from "../../../components/SubmitButton";
import { useFocusOnError } from "../../../hooks/useFocusOnError";
import { FieldErrors, fieldErrors } from "../../Accounts/utils/Accounts";
import { useManagedUserQuery } from "../hooks/useUserProfilesQuery";
import SecuritySection from "./SecuritySection";
import { ManagedUserData, ManagedUserType, updateManagedUser, UserProfileType } from "../utils/Users";

type FieldProps = {
    name: keyof ManagedUserData;
    label: string;
    type?: string;
    required?: boolean;
    md?: number;
};

const FIELDS: FieldProps[] = [
    { name: "first_name", label: "First name", md: 6 },
    { name: "last_name", label: "Last name", md: 6 },
    { name: "username", label: "Username", required: true, md: 6 },
    { name: "email", label: "E-mail address", type: "email", md: 6 },
    { name: "phone", label: "Phone number", type: "tel", md: 6 },
    { name: "mobile", label: "Mobile phone number", type: "tel", md: 6 },
    { name: "dob", label: "Date of birth", type: "date", md: 6 },
];

function initial(user: ManagedUserType): ManagedUserData {
    const { username, first_name, last_name, email, phone, mobile, dob } = user;
    return { username, first_name, last_name, email, phone, mobile, dob };
}

function EditUserForm({ user, onDone }: { user: ManagedUserType; onDone: () => void }) {
    const [data, setData] = useState<ManagedUserData>(() => initial(user));
    const [errors, setErrors] = useState<FieldErrors>({});
    const formRef = useRef<HTMLFormElement>(null);
    useFocusOnError(formRef, errors, Object.keys(errors).length > 0);
    const queryClient = useQueryClient();
    const mutation = useMutation({
        mutationFn: () => updateManagedUser(user.id, { ...data, dob: data.dob || null }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["profiles"] });
            queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
            toast.success(`The details of ${data.first_name || data.username} were saved.`);
            onDone();
        },
        onError: (error) => setErrors(fieldErrors(error)),
    });

    function submit(e: FormEvent) {
        e.preventDefault();
        setErrors({});
        mutation.mutate();
    }

    const general = errors.general ?? [];
    return (
        <Form ref={formRef} onSubmit={submit} noValidate aria-label="Edit user">
            <Modal.Body>
                <p className="small text-body-secondary">
                    These details are shown to others only if the user shares them on their profile.
                </p>
                {general.length > 0 && (
                    <Alert variant="danger" tabIndex={-1} data-error-summary>
                        {general.join(" ")}
                    </Alert>
                )}
                <Row className="g-3">
                    {FIELDS.map(({ name, label, type = "text", required, md }) => {
                        const id = `edit-user-${user.id}-${name}`;
                        const fieldErrors = errors[name] ?? [];
                        return (
                            <Form.Group as={Col} md={md} key={name} controlId={id}>
                                <Form.Label>
                                    {label}
                                    {required && <span aria-hidden="true"> *</span>}
                                </Form.Label>
                                <Form.Control
                                    type={type}
                                    value={data[name] ?? ""}
                                    required={required}
                                    isInvalid={fieldErrors.length > 0}
                                    aria-invalid={fieldErrors.length > 0 || undefined}
                                    aria-describedby={fieldErrors.length > 0 ? `${id}-error` : undefined}
                                    onChange={(e) => setData((current) => ({ ...current, [name]: e.target.value }))}
                                />
                                <Form.Control.Feedback type="invalid" id={`${id}-error`}>
                                    {fieldErrors.join(" ")}
                                </Form.Control.Feedback>
                            </Form.Group>
                        );
                    })}
                </Row>
                {user.security && <SecuritySection user={user} security={user.security} />}
            </Modal.Body>
            <Modal.Footer>
                <Button variant="secondary" onClick={onDone}>
                    Cancel
                </Button>
                <SubmitButton busy={mutation.isPending} busyLabel="Saving…">
                    Save
                </SubmitButton>
            </Modal.Footer>
        </Form>
    );
}

/**
 * Edits another user's name, username and contact details, for those who
 * may change users. Staff members can also reset the user's login security.
 */
function EditUserModal({ user, show, onHide }: { user: UserProfileType; show: boolean; onHide: () => void }) {
    const query = useManagedUserQuery(user.id, show);
    const titleId = `edit-user-title-${user.id}`;
    return (
        <Modal show={show} onHide={onHide} aria-labelledby={titleId} size="lg">
            <Modal.Header closeButton>
                <Modal.Title id={titleId}>Edit {user.name}</Modal.Title>
            </Modal.Header>
            {query.isError && (
                <Modal.Body>
                    <Alert variant="danger" className="d-flex flex-wrap align-items-center gap-2 mb-0">
                        <span className="me-auto">The user could not be loaded.</span>
                        <Button variant="outline-danger" size="sm" onClick={() => query.refetch()}>
                            Try again
                        </Button>
                    </Alert>
                </Modal.Body>
            )}
            {query.isPending && !query.isError && (
                <Modal.Body>
                    <LoadingIndicator />
                </Modal.Body>
            )}
            {query.data && <EditUserForm user={query.data} onDone={onHide} />}
        </Modal>
    );
}

export default EditUserModal;
