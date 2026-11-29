import { FormEvent, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Alert, Form, Row } from "react-bootstrap";
import FormField from "../../Events/components/FormField";
import BotCheck from "../../../components/BotCheck";
import Honeypot from "../../../components/Honeypot";
import SubmitButton from "../../../components/SubmitButton";
import { useFocusOnError } from "../../../hooks/useFocusOnError";
import { useFormGuard } from "../../../hooks/useFormGuard";
import { guardFields } from "../../../lib/guard";
import { FieldErrors, fieldErrors, PASSWORD_HELP, register, RegistrationData } from "../utils/Accounts";

const FIELDS: { name: keyof RegistrationData; label: string; type: string; autoComplete: string }[] = [
    { name: "first_name", label: "First name", type: "text", autoComplete: "given-name" },
    { name: "last_name", label: "Last name", type: "text", autoComplete: "family-name" },
    { name: "username", label: "Username", type: "text", autoComplete: "username" },
    { name: "email", label: "E-mail address", type: "email", autoComplete: "email" },
    { name: "password", label: "Password", type: "password", autoComplete: "new-password" },
    { name: "password_repeat", label: "Repeat the password", type: "password", autoComplete: "new-password" },
];

/**
 * Registration of a new account. The user confirms their address with the
 * link we e-mail them; then the account waits for a staff member's
 * approval. The form is guarded against bots (see lib/guard).
 */
function RegisterForm() {
    const [errors, setErrors] = useState<FieldErrors>({});
    const [saving, setSaving] = useState(false);
    const [done, setDone] = useState(false);
    const [solution, setSolution] = useState<string | null>(null);
    const [check, setCheck] = useState(0);
    const formRef = useRef<HTMLFormElement>(null);
    const { token, reload } = useFormGuard("register");
    useFocusOnError(formRef, errors, Object.keys(errors).length > 0);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const data = Object.fromEntries(
            FIELDS.map(({ name }) => [name, String(form.get(name) ?? "")]),
        ) as RegistrationData;
        if (data.password !== data.password_repeat) {
            setErrors({ password_repeat: ["The passwords do not match."] });
            return;
        }
        if (!solution) {
            setErrors({ general: ["The automatic check is still running. Wait a moment and submit again."] });
            return;
        }
        setSaving(true);
        try {
            await register(data, guardFields(form, token, solution));
            setDone(true);
        } catch (error) {
            const found = fieldErrors(error);
            const general = found.general?.join(" ") ?? "";
            // A form that expired, or a check that was not accepted, gets a fresh one.
            if (general.includes("expired")) reload();
            if (general.includes("automatic check")) setCheck((n) => n + 1);
            setErrors(found);
        } finally {
            setSaving(false);
        }
    }

    if (done) {
        return (
            <>
                <h1>Register</h1>
                <Alert variant="success" className="mt-4">
                    <Alert.Heading as="h2" className="h5">
                        Please confirm your e-mail address
                    </Alert.Heading>
                    <p className="mb-0">
                        Check your inbox and confirm your e-mail address within 48 hours. A staff member then reviews
                        your registration, and we will send you another e-mail once your account is approved. Until then
                        you cannot log in.
                    </p>
                </Alert>
                <Link to="/login">Back to log in</Link>
            </>
        );
    }

    return (
        <>
            <h1>Register</h1>
            <p className="text-body-secondary">
                You confirm your e-mail address, then a staff member approves your account before you can log in.
            </p>
            <Form ref={formRef} onSubmit={handleSubmit} noValidate className="mt-3">
                {errors.general?.map((message) => (
                    <Alert key={message} variant="danger" tabIndex={-1} data-error-summary>
                        {message}
                    </Alert>
                ))}
                <Row xs={1} md={2}>
                    {FIELDS.map(({ name, label, type, autoComplete }) => (
                        <FormField
                            key={name}
                            id={`register-${name}`}
                            label={label}
                            errors={errors[name]}
                            required
                            help={name === "password" ? PASSWORD_HELP : undefined}
                        >
                            <Form.Control
                                name={name}
                                type={type}
                                autoComplete={autoComplete}
                                required
                                isInvalid={Boolean(errors[name])}
                                disabled={saving}
                            />
                        </FormField>
                    ))}
                </Row>
                <Honeypot id="register-website" />
                <BotCheck key={check} onSolved={setSolution} />
                <SubmitButton busy={saving} busyLabel="Registering…">
                    Register
                </SubmitButton>
                <p className="mt-4 mb-0">
                    Already have an account? <Link to="/login">Log in</Link>
                </p>
            </Form>
        </>
    );
}

export default RegisterForm;
