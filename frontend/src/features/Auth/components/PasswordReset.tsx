import { FormEvent, useState } from "react";
import { Alert, Form, Row } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import FormField from "../../Events/components/FormField";
import SubmitButton from "../../../components/SubmitButton";
import { errorMessage, requestPasswordReset, resetPassword } from "../../../lib/allauth";
import { passwordHelp } from "../../Accounts/utils/Accounts";

/** Asks for a link to reset the password, sent to the user's e-mail address. */
export function ForgotPasswordForm() {
    const { t } = useTranslation(["auth", "common"]);
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
        setBusy(true);
        setError(null);
        try {
            const res = await requestPasswordReset(email);
            if (res.status === 200) setSent(true);
            else setError(errorMessage(res));
        } catch {
            setError(t("common:errors.tryAgain"));
        } finally {
            setBusy(false);
        }
    }

    return (
        <>
            <h1>{t("common:titles.forgotPassword")}</h1>
            {sent ? (
                <Alert variant="success">{t("reset.sent")}</Alert>
            ) : (
                <>
                    <p className="text-body-secondary">{t("reset.intro")}</p>
                    <Form onSubmit={handleSubmit} noValidate className="mt-3">
                        {error && <Alert variant="danger">{error}</Alert>}
                        <Row xs={1} md={2}>
                            <FormField id="reset-email" label={t("common:fields.email")} required>
                                <Form.Control name="email" type="email" autoComplete="email" required disabled={busy} />
                            </FormField>
                        </Row>
                        <SubmitButton busy={busy} busyLabel={t("reset.sending")}>
                            {t("reset.send")}
                        </SubmitButton>
                    </Form>
                </>
            )}
            <p className="mt-4 mb-0">
                <Link to="/login">{t("login.back")}</Link>
            </p>
        </>
    );
}

/** Sets a new password with the key from the link of the e-mail. */
export function ResetPasswordForm({ resetKey }: { resetKey: string | null }) {
    const { t } = useTranslation(["auth", "accounts", "common"]);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const password = String(form.get("password") ?? "");
        if (password !== form.get("password_repeat")) {
            setError(t("accounts:passwordMismatch"));
            return;
        }
        setBusy(true);
        setError(null);
        try {
            const res = await resetPassword(resetKey ?? "", password);
            if (res.status === 200 || res.status === 401) setDone(true);
            else setError(errorMessage(res));
        } catch {
            setError(t("common:errors.tryAgain"));
        } finally {
            setBusy(false);
        }
    }

    let content;
    if (!resetKey) {
        content = (
            <Alert variant="warning">
                {t("reset.invalidLink")} <Link to="/forgot-password">{t("reset.again")}</Link>
            </Alert>
        );
    } else if (done) {
        content = (
            <>
                <Alert variant="success">{t("reset.done")}</Alert>
                <Link to="/login">{t("common:nav.login")}</Link>
            </>
        );
    } else {
        content = (
            <Form onSubmit={handleSubmit} noValidate className="mt-3">
                {error && <Alert variant="danger">{error}</Alert>}
                <Row xs={1} md={2}>
                    <FormField id="reset-password" label={t("security.password.new")} required help={passwordHelp()}>
                        <Form.Control
                            name="password"
                            type="password"
                            autoComplete="new-password"
                            required
                            disabled={busy}
                        />
                    </FormField>
                    <FormField id="reset-password-repeat" label={t("security.password.repeat")} required>
                        <Form.Control
                            name="password_repeat"
                            type="password"
                            autoComplete="new-password"
                            required
                            disabled={busy}
                        />
                    </FormField>
                </Row>
                <SubmitButton busy={busy} busyLabel={t("common:saving")}>
                    {t("reset.submit")}
                </SubmitButton>
            </Form>
        );
    }

    return (
        <>
            <h1>{t("common:titles.resetPassword")}</h1>
            {content}
        </>
    );
}
