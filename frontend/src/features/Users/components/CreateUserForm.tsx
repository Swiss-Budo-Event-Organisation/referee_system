import { FormEvent, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Alert, Form, Row } from "react-bootstrap";
import { toast } from "react-toastify";
import FormField from "../../Events/components/FormField";
import LoadingIndicator from "../../../components/LoadingIndicator";
import SubmitButton from "../../../components/SubmitButton";
import { useFocusOnError } from "../../../hooks/useFocusOnError";
import { useLicenseQuery } from "../../../hooks/useQueries";
import { LicenseType } from "../../../lib/types";
import HeldExamsFields from "../../Accounts/components/HeldExamsFields";
import { ExamRow, examsIncomplete, heldExaminations } from "../../Accounts/utils/HeldExams";
import { FieldErrors, fieldErrors } from "../../Accounts/utils/Accounts";
import { useHasPermission } from "../../User/hooks/useUserQueries";
import { ADD_USERS, createUser, getCreateUserOptions, NewUserData } from "../utils/Users";

type TextField = Exclude<keyof NewUserData, "examinations">;

const FIELDS: { name: TextField; label: string; type: string; required: boolean; help?: string }[] = [
    { name: "first_name", label: "First name", type: "text", required: true },
    { name: "last_name", label: "Last name", type: "text", required: true },
    {
        name: "email",
        label: "E-mail address",
        type: "email",
        required: true,
        help: "The invitation to set a password is sent here.",
    },
    {
        name: "username",
        label: "Username",
        type: "text",
        required: false,
        help: "Taken from the e-mail address if left empty.",
    },
];

/**
 * Creates a user from the name and e-mail address, for those who may add
 * users. The user is approved at once and gets an e-mail with a link to
 * set their password, then completes their profile on the first login.
 * Examinations they already passed may be recorded with them, for the
 * licenses the creator may record (see the API).
 */
function CreateUserForm() {
    const allowed = useHasPermission(ADD_USERS);
    const [errors, setErrors] = useState<FieldErrors>({});
    const [saving, setSaving] = useState(false);
    const [exams, setExams] = useState<ExamRow[]>([]);
    const formRef = useRef<HTMLFormElement>(null);
    useFocusOnError(formRef, errors, Object.keys(errors).length > 0);
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const options = useQuery({
        queryKey: ["users", "create", "options"],
        queryFn: (obj) => getCreateUserOptions(obj.signal),
        enabled: allowed === true,
    });
    const licenses = useLicenseQuery();
    const examinable = useMemo(() => {
        const ids = options.data?.examinable_licenses;
        return ids && licenses.data ? licenses.data.filter((l: LicenseType) => ids.includes(l.id)) : undefined;
    }, [options.data, licenses.data]);

    if (allowed === undefined) return <LoadingIndicator />;
    if (!allowed) return <Alert variant="warning">You may not create users.</Alert>;

    const incomplete = examsIncomplete(exams);
    // The section is left out for those who may record no examination.
    const showExams = options.isError || licenses.isError || (examinable?.length ?? 0) > 0;

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (incomplete) return;
        const form = new FormData(event.currentTarget);
        const data = {
            ...Object.fromEntries(FIELDS.map(({ name }) => [name, String(form.get(name) ?? "").trim()])),
            examinations: heldExaminations(exams),
        } as NewUserData;
        setSaving(true);
        setErrors({});
        try {
            const created = (await createUser(data)).data;
            queryClient.invalidateQueries({ queryKey: ["profiles"] });
            toast.success(
                `${data.first_name} ${data.last_name} was created as ${created.username} and invited by e-mail.`,
            );
            navigate("/users");
        } catch (error) {
            const found = fieldErrors(error);
            // Examination errors concern the section, not a single field.
            const { examinations, ...rest } = found;
            setErrors(examinations ? { ...rest, general: [...(rest.general ?? []), ...examinations] } : rest);
            setSaving(false);
        }
    }

    return (
        <>
            <p className="text-body-secondary">
                The new user is approved at once. They get an e-mail with a link to set their password and then complete
                their profile themselves.
            </p>
            <Form ref={formRef} onSubmit={handleSubmit} noValidate className="mt-3" aria-label="Add user">
                {errors.general?.map((message) => (
                    <Alert key={message} variant="danger" tabIndex={-1} data-error-summary>
                        {message}
                    </Alert>
                ))}
                <Row xs={1} md={2}>
                    {FIELDS.map(({ name, label, type, required, help }) => (
                        <FormField
                            key={name}
                            id={`new-user-${name}`}
                            label={label}
                            errors={errors[name]}
                            required={required}
                            help={help}
                        >
                            <Form.Control
                                name={name}
                                type={type}
                                autoComplete="off"
                                required={required}
                                isInvalid={Boolean(errors[name])}
                                disabled={saving}
                            />
                        </FormField>
                    ))}
                </Row>
                {showExams && (
                    <fieldset className="mb-4">
                        <legend className="h6">Examinations already passed</legend>
                        <p className="small text-body-secondary">
                            Optional. They are recorded as passed, without a grade.
                        </p>
                        <HeldExamsFields
                            rows={exams}
                            onChange={setExams}
                            licenses={examinable}
                            failed={options.isError || licenses.isError}
                        />
                    </fieldset>
                )}
                <div className="d-flex flex-wrap align-items-center gap-2">
                    <SubmitButton
                        busy={saving}
                        busyLabel="Creating…"
                        disabled={incomplete}
                        aria-describedby={incomplete ? "new-user-exams-hint" : undefined}
                    >
                        Create and invite
                    </SubmitButton>
                    <Link to="/users" className="btn btn-secondary">
                        Cancel
                    </Link>
                    {incomplete && (
                        <Form.Text id="new-user-exams-hint">
                            Choose a license and a date for every examination, or remove it.
                        </Form.Text>
                    )}
                </div>
            </Form>
        </>
    );
}

export default CreateUserForm;
