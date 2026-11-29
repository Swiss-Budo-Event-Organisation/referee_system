import { FormEvent, useState } from "react";
import { Alert, Button, Form, Modal } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import {
    AllauthResponse,
    errorMessage,
    Flow,
    mfaReauthenticate,
    reauthenticate,
    webauthnReauthenticate,
} from "../../../lib/allauth";
import { webauthnSupported } from "../../../lib/webauthn";

type Props = {
    flows: Flow[];
    onDone: (confirmed: boolean) => void;
};

/**
 * Asks the user to confirm it is them before a sensitive change: with the
 * password or a second factor, whichever allauth offers.
 */
function ReauthModal({ flows, onDone }: Props) {
    const { t } = useTranslation(["auth", "common"]);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const byPassword = flows.some((flow) => flow.id === "reauthenticate");
    const mfaTypes = flows.find((flow) => flow.id === "mfa_reauthenticate")?.types ?? [];
    const byCode = mfaTypes.includes("totp") || mfaTypes.includes("recovery_codes");
    // Like the login: recovery codes always work, the app only once it is set up.
    const byApp = mfaTypes.includes("totp");
    const codeLabel = byPassword
        ? byApp
            ? t("code.orAppOrRecovery")
            : t("code.orRecovery")
        : byApp
          ? t("code.appOrRecovery")
          : t("code.recovery");
    const byKey = mfaTypes.includes("webauthn") && webauthnSupported();

    async function confirm(action: () => Promise<AllauthResponse>, fallback: string) {
        setBusy(true);
        setError(null);
        try {
            const res = await action();
            if (res.status === 200) onDone(true);
            else setError(errorMessage(res, fallback));
        } catch {
            setError(fallback);
        } finally {
            setBusy(false);
        }
    }

    function field(event: FormEvent<HTMLFormElement>, name: string): string {
        event.preventDefault();
        return String(new FormData(event.currentTarget).get(name) ?? "");
    }

    return (
        <Modal show onHide={() => onDone(false)} centered aria-labelledby="reauth-title">
            <Modal.Header closeButton>
                <Modal.Title id="reauth-title">{t("reauth.title")}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {error && <Alert variant="danger">{error}</Alert>}
                {byPassword && (
                    <Form
                        onSubmit={(e) => {
                            const value = field(e, "password");
                            confirm(() => reauthenticate(value), t("errors.password"));
                        }}
                    >
                        <Form.Group className="mb-3">
                            <Form.Label htmlFor="reauth-password">{t("password")}</Form.Label>
                            <Form.Control
                                id="reauth-password"
                                name="password"
                                type="password"
                                autoComplete="current-password"
                                disabled={busy}
                                // The first field of a dialog the user's action opened.
                                // eslint-disable-next-line jsx-a11y-x/no-autofocus
                                autoFocus
                            />
                        </Form.Group>
                        <Button type="submit" disabled={busy}>
                            {t("reauth.confirm")}
                        </Button>
                    </Form>
                )}
                {byCode && (
                    <Form
                        className={byPassword ? "mt-4" : ""}
                        onSubmit={(e) => {
                            const value = field(e, "code").trim();
                            confirm(() => mfaReauthenticate(value), t("errors.code"));
                        }}
                    >
                        <Form.Group className="mb-3">
                            <Form.Label htmlFor="reauth-code">{codeLabel}</Form.Label>
                            <Form.Control
                                id="reauth-code"
                                name="code"
                                autoComplete="one-time-code"
                                inputMode="numeric"
                                disabled={busy}
                            />
                        </Form.Group>
                        <Button type="submit" variant="outline-primary" disabled={busy}>
                            {t("reauth.confirmWithCode")}
                        </Button>
                    </Form>
                )}
                {byKey && (
                    <Button
                        variant="outline-primary"
                        className="mt-4"
                        disabled={busy}
                        onClick={() => confirm(webauthnReauthenticate, t("errors.securityKey"))}
                    >
                        {t("useKey")}
                    </Button>
                )}
            </Modal.Body>
            <Modal.Footer>
                <Button variant="secondary" onClick={() => onDone(false)} disabled={busy}>
                    {t("common:actions.cancel")}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}

export default ReauthModal;
