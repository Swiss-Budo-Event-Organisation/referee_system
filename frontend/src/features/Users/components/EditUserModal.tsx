import { FormEvent, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Col, Form, Modal, Row } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import type { Language } from "../../../i18n";
import { toast } from "react-toastify";
import LoadingIndicator from "../../../components/LoadingIndicator";
import SubmitButton from "../../../components/SubmitButton";
import { useConfirm } from "../../../hooks/useConfirm";
import { useFocusOnError } from "../../../hooks/useFocusOnError";
import { FieldErrors, fieldErrors } from "../../Accounts/utils/Accounts";
import { useUnsavedChangesGuard } from "../../Invitations/hooks/useUnsavedChangesGuard";
import { useManagedUserQuery } from "../hooks/useUserProfilesQuery";
import LanguageOptions from "./LanguageOptions";
import SecuritySection from "./SecuritySection";
import { ManagedUserData, ManagedUserType, updateManagedUser, UserProfileType } from "../utils/Users";

type FieldProps = {
    name: Exclude<keyof ManagedUserData, "language">;
    type?: string;
    required?: boolean;
    md?: number;
};

const FIELDS: FieldProps[] = [
    { name: "first_name", md: 6 },
    { name: "last_name", md: 6 },
    { name: "username", required: true, md: 6 },
    { name: "email", type: "email", required: true, md: 6 },
    { name: "phone", type: "tel", md: 6 },
    { name: "mobile", type: "tel", md: 6 },
    { name: "dob", type: "date", md: 6 },
];

function initial(user: ManagedUserType): ManagedUserData {
    const { username, first_name, last_name, email, phone, mobile, dob, language } = user;
    return { username, first_name, last_name, email, phone, mobile, dob, language: language ?? "" };
}

function EditUserForm({ user, onDone }: { user: ManagedUserType; onDone: () => void }) {
    const { t } = useTranslation(["users", "common"]);
    const [data, setData] = useState<ManagedUserData>(() => initial(user));
    const [errors, setErrors] = useState<FieldErrors>({});
    const formRef = useRef<HTMLFormElement>(null);
    useFocusOnError(formRef, errors, Object.keys(errors).length > 0);
    const queryClient = useQueryClient();
    // Asks before leaving the page, e.g. with the browser's back button, with changes.
    const { confirm, dialog } = useConfirm();
    useUnsavedChangesGuard(JSON.stringify(data) !== JSON.stringify(initial(user)), confirm);
    const mutation = useMutation({
        mutationFn: () => updateManagedUser(user.id, { ...data, dob: data.dob || null }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["profiles"] });
            queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
            toast.success(t("edit.done", { name: data.first_name || data.username }));
            onDone();
        },
        onError: (error) => setErrors(fieldErrors(error)),
    });

    function submit(e: FormEvent) {
        e.preventDefault();
        const missing = FIELDS.filter(({ name, required }) => required && !String(data[name] ?? "").trim());
        setErrors(Object.fromEntries(missing.map(({ name }) => [name, [t("common:form.fieldRequired")]])));
        if (missing.length === 0) mutation.mutate();
    }

    const general = errors.general ?? [];
    return (
        <Form ref={formRef} onSubmit={submit} noValidate aria-label={t("edit.label")}>
            <Modal.Body>
                <p className="small text-body-secondary">{t("edit.intro")}</p>
                {general.length > 0 && (
                    <Alert variant="danger" tabIndex={-1} data-error-summary>
                        {general.join(" ")}
                    </Alert>
                )}
                <Row className="g-3">
                    {FIELDS.map(({ name, type = "text", required, md }) => {
                        const id = `edit-user-${user.id}-${name}`;
                        const fieldErrors = errors[name] ?? [];
                        return (
                            <Form.Group as={Col} md={md} key={name} controlId={id}>
                                <Form.Label>
                                    {t(`common:fields.${name}`)}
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
                    <Form.Group as={Col} md={6} controlId={`edit-user-${user.id}-language`}>
                        <Form.Label>{t("common:fields.language")}</Form.Label>
                        <Form.Select
                            value={data.language}
                            isInvalid={(errors.language ?? []).length > 0}
                            aria-describedby={`edit-user-${user.id}-language-help`}
                            onChange={(e) =>
                                setData((current) => ({ ...current, language: e.target.value as Language }))
                            }
                        >
                            <LanguageOptions unset={data.language === "" ? t("edit.languageUnset") : undefined} />
                        </Form.Select>
                        <Form.Text id={`edit-user-${user.id}-language-help`}>{t("edit.languageHelp")}</Form.Text>
                        <Form.Control.Feedback type="invalid">
                            {(errors.language ?? []).join(" ")}
                        </Form.Control.Feedback>
                    </Form.Group>
                </Row>
                {user.security && <SecuritySection user={user} security={user.security} />}
                {dialog}
            </Modal.Body>
            <Modal.Footer>
                <Button variant="secondary" onClick={onDone}>
                    {t("common:actions.cancel")}
                </Button>
                <SubmitButton busy={mutation.isPending} busyLabel={t("common:saving")}>
                    {t("common:actions.save")}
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
    const { t } = useTranslation(["users", "common"]);
    const query = useManagedUserQuery(user.id, show);
    const titleId = `edit-user-title-${user.id}`;
    return (
        <Modal show={show} onHide={onHide} aria-labelledby={titleId} size="lg">
            <Modal.Header closeButton>
                <Modal.Title id={titleId} as="h2" className="h5">
                    {t("edit.title", { name: user.name })}
                </Modal.Title>
            </Modal.Header>
            {query.isError && (
                <Modal.Body>
                    <Alert variant="danger" className="d-flex flex-wrap align-items-center gap-2 mb-0">
                        <span className="me-auto">{t("edit.loadFailed")}</span>
                        <Button variant="outline-danger" size="sm" onClick={() => query.refetch()}>
                            {t("common:actions.tryAgain")}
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
