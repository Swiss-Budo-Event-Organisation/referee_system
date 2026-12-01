import { FormEvent, useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Card, Form, InputGroup, ListGroup } from "react-bootstrap";
import { QRCodeSVG } from "qrcode.react";
import { Trans, useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import CopyButton from "../../../components/CopyButton";
import LoadError from "../../../components/LoadError";
import LoadingIndicator from "../../../components/LoadingIndicator";
import SubmitButton from "../../../components/SubmitButton";
import { ConfirmOptions } from "../../../components/ConfirmModal";
import { useConfirm } from "../../../hooks/useConfirm";
import {
    activateTOTP,
    addWebAuthn,
    Authenticator,
    changePassword,
    deactivateTOTP,
    deleteWebAuthn,
    errorMessage,
    getAuthenticators,
    getRecoveryCodes,
    getTOTP,
    getWebAuthnCreationOptions,
    regenerateRecoveryCodes,
    renameWebAuthn,
} from "../../../lib/allauth";
import { createCredential, webauthnSupported } from "../../../lib/webauthn";
import i18n, { locale } from "../../../i18n";
import { passwordHelp } from "../../Accounts/utils/Accounts";
import { useReauth } from "../hooks/useReauth";

function date(timestamp: number | null): string {
    return timestamp ? new Date(timestamp * 1000).toLocaleDateString(locale()) : i18n.t("auth:security.never");
}

type Reauth = ReturnType<typeof useReauth>["withReauth"];
type Confirm = (options: ConfirmOptions) => Promise<boolean>;

type PasswordErrors = { current?: string; new?: string; repeat?: string; other?: string };

function Password() {
    const { t } = useTranslation(["auth", "common"]);
    const [errors, setErrors] = useState<PasswordErrors>({});
    const [busy, setBusy] = useState(false);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const current = String(data.get("current_password") ?? "");
        const next = String(data.get("new_password") ?? "");
        if (next !== String(data.get("repeat_password") ?? "")) {
            setErrors({ repeat: t("security.password.mismatch") });
            return;
        }
        setBusy(true);
        setErrors({});
        try {
            const res = await changePassword(current, next);
            if (res.status === 200) {
                form.reset();
                toast.success(t("security.password.changed"));
                return;
            }
            const byField = (param: string) =>
                res.errors
                    ?.filter((e) => e.param === param)
                    .map((e) => e.message)
                    .join(" ") || undefined;
            const fieldErrors = { current: byField("current_password"), new: byField("new_password") };
            setErrors({
                ...fieldErrors,
                other:
                    fieldErrors.current || fieldErrors.new
                        ? undefined
                        : errorMessage(res, t("security.password.failed")),
            });
        } catch {
            setErrors({ other: t("security.password.failed") });
        } finally {
            setBusy(false);
        }
    }

    return (
        <Card className="mb-4">
            <Card.Header as="h2" className="h5">
                {t("password")}
            </Card.Header>
            <Card.Body>
                <Form onSubmit={submit} noValidate>
                    {errors.other && <Alert variant="danger">{errors.other}</Alert>}
                    <Form.Group className="mb-3">
                        <Form.Label htmlFor="current-password">{t("security.password.current")}</Form.Label>
                        <Form.Control
                            id="current-password"
                            name="current_password"
                            type="password"
                            autoComplete="current-password"
                            required
                            disabled={busy}
                            isInvalid={Boolean(errors.current)}
                        />
                        <Form.Control.Feedback type="invalid">{errors.current}</Form.Control.Feedback>
                    </Form.Group>
                    <Form.Group className="mb-3">
                        <Form.Label htmlFor="new-password">{t("security.password.new")}</Form.Label>
                        <Form.Control
                            id="new-password"
                            name="new_password"
                            type="password"
                            autoComplete="new-password"
                            required
                            disabled={busy}
                            isInvalid={Boolean(errors.new)}
                            aria-describedby="new-password-help"
                        />
                        <Form.Control.Feedback type="invalid">{errors.new}</Form.Control.Feedback>
                        <Form.Text id="new-password-help" muted>
                            {passwordHelp()}
                        </Form.Text>
                    </Form.Group>
                    <Form.Group className="mb-3">
                        <Form.Label htmlFor="repeat-password">{t("security.password.repeat")}</Form.Label>
                        <Form.Control
                            id="repeat-password"
                            name="repeat_password"
                            type="password"
                            autoComplete="new-password"
                            required
                            disabled={busy}
                            isInvalid={Boolean(errors.repeat)}
                        />
                        <Form.Control.Feedback type="invalid">{errors.repeat}</Form.Control.Feedback>
                    </Form.Group>
                    <p className="small text-body-secondary">{t("security.password.logsOut")}</p>
                    <SubmitButton busy={busy} busyLabel={t("security.password.changing")}>
                        {t("security.password.change")}
                    </SubmitButton>
                </Form>
            </Card.Body>
        </Card>
    );
}

function AuthenticatorApp({
    active,
    reload,
    withReauth,
    confirm,
}: {
    active?: Authenticator;
    reload: () => void;
    withReauth: Reauth;
    confirm: Confirm;
}) {
    const { t } = useTranslation(["auth", "common"]);
    const [setup, setSetup] = useState<{ secret: string; url: string } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [starting, setStarting] = useState(false);
    const [activating, setActivating] = useState(false);
    const [removing, setRemoving] = useState(false);

    async function start() {
        setStarting(true);
        try {
            const res = await getTOTP();
            const meta = res.meta as { secret?: string; totp_url?: string } | undefined;
            if (res.status === 404 && meta?.secret && meta.totp_url) {
                setSetup({ secret: meta.secret, url: meta.totp_url });
            } else {
                toast.error(errorMessage(res, t("security.app.startFailed")));
            }
        } catch {
            toast.error(t("security.app.startFailed"));
        } finally {
            setStarting(false);
        }
    }

    async function activate(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const code = String(new FormData(event.currentTarget).get("code") ?? "").trim();
        setActivating(true);
        try {
            const res = await withReauth(() => activateTOTP(code));
            if (res.status === 200) {
                setSetup(null);
                setError(null);
                toast.success(t("security.app.added"));
                reload();
            } else {
                setError(errorMessage(res, t("errors.code")));
            }
        } catch {
            setError(t("security.app.checkFailed"));
        } finally {
            setActivating(false);
        }
    }

    async function deactivate() {
        if (
            !(await confirm({
                title: t("security.app.removeTitle"),
                body: t("security.app.removeBody"),
                confirmLabel: t("security.remove"),
            }))
        )
            return;
        setRemoving(true);
        try {
            const res = await withReauth(() => deactivateTOTP());
            if (res.status === 200) {
                toast.success(t("security.app.removed"));
                reload();
            } else {
                toast.error(errorMessage(res));
            }
        } finally {
            setRemoving(false);
        }
    }

    return (
        <Card className="mb-4">
            <Card.Header as="h2" className="h5">
                {t("security.app.title")}
            </Card.Header>
            <Card.Body>
                {active ? (
                    <>
                        <p>
                            {t("security.app.status", {
                                created: date(active.created_at),
                                used: date(active.last_used_at),
                            })}
                        </p>
                        <SubmitButton
                            type="button"
                            variant="outline-danger"
                            busy={removing}
                            busyLabel={t("security.removing")}
                            onClick={deactivate}
                        >
                            {t("security.remove")}
                        </SubmitButton>
                    </>
                ) : setup ? (
                    <Form onSubmit={activate}>
                        <p>{t("security.app.scan")}</p>
                        <div className="bg-white p-3 d-inline-block mb-3">
                            <QRCodeSVG value={setup.url} size={180} title={t("security.app.qr")} />
                        </div>
                        <p className="small mb-2">
                            <Trans
                                t={t}
                                i18nKey="security.app.openLink"
                                // The text of the link comes from the translation.
                                // eslint-disable-next-line jsx-a11y-x/anchor-has-content
                                components={{ anchor: <a href={setup.url} /> }}
                            />
                        </p>
                        <div className="small d-flex flex-wrap align-items-center gap-2 mb-3">
                            <span>
                                {t("security.app.byHand")} <code className="text-break">{setup.secret}</code>
                            </span>
                            <CopyButton text={setup.secret} what={t("security.app.key")} />
                        </div>
                        {error && <Alert variant="danger">{error}</Alert>}
                        <Form.Group className="mb-3">
                            <Form.Label htmlFor="totp-code">{t("security.app.code")}</Form.Label>
                            <Form.Control
                                id="totp-code"
                                name="code"
                                autoComplete="one-time-code"
                                inputMode="numeric"
                                maxLength={6}
                                required
                                disabled={activating}
                            />
                        </Form.Group>
                        <div className="d-flex flex-wrap gap-2">
                            <Button variant="secondary" onClick={() => setSetup(null)} disabled={activating}>
                                {t("common:actions.cancel")}
                            </Button>
                            <SubmitButton
                                variant="outline-primary"
                                busy={activating}
                                busyLabel={t("security.app.activating")}
                            >
                                {t("security.app.activate")}
                            </SubmitButton>
                        </div>
                    </Form>
                ) : (
                    <>
                        <p>{t("security.app.intro")}</p>
                        <SubmitButton
                            type="button"
                            variant="outline-primary"
                            busy={starting}
                            busyLabel={t("security.app.settingUp")}
                            onClick={start}
                        >
                            {t("security.app.setUp")}
                        </SubmitButton>
                    </>
                )}
            </Card.Body>
        </Card>
    );
}

function SecurityKey({
    authenticator,
    reload,
    withReauth,
    confirm,
}: {
    authenticator: Authenticator;
    reload: () => void;
    withReauth: Reauth;
    confirm: Confirm;
}) {
    const { t } = useTranslation(["auth", "common"]);
    const [editing, setEditing] = useState(false);
    const [busy, setBusy] = useState<"renaming" | "removing" | null>(null);

    async function rename(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
        setBusy("renaming");
        try {
            const res = await withReauth(() => renameWebAuthn(authenticator.id!, name));
            if (res.status === 200) {
                setEditing(false);
                toast.success(t("security.keys.renamed", { name }));
                reload();
            } else {
                toast.error(errorMessage(res));
            }
        } finally {
            setBusy(null);
        }
    }

    async function remove() {
        if (
            !(await confirm({
                title: t("security.keys.removeTitle", { name: authenticator.name }),
                body: t("security.keys.removeBody"),
                confirmLabel: t("security.remove"),
            }))
        )
            return;
        setBusy("removing");
        try {
            const res = await withReauth(() => deleteWebAuthn([authenticator.id!]));
            if (res.status === 200) {
                toast.success(t("security.keys.removed", { name: authenticator.name }));
                reload();
            } else {
                toast.error(errorMessage(res));
            }
        } finally {
            setBusy(null);
        }
    }

    return (
        <ListGroup.Item>
            {editing ? (
                <Form onSubmit={rename}>
                    <InputGroup>
                        <Form.Control
                            name="name"
                            aria-label={t("security.keys.newName", { name: authenticator.name })}
                            defaultValue={authenticator.name}
                            maxLength={100}
                            required
                            disabled={busy !== null}
                            // Replaces the Rename button that had the focus.
                            // eslint-disable-next-line jsx-a11y-x/no-autofocus
                            autoFocus
                        />
                        <Button variant="secondary" onClick={() => setEditing(false)} disabled={busy !== null}>
                            {t("common:actions.cancel")}
                        </Button>
                        <SubmitButton
                            variant="outline-primary"
                            busy={busy === "renaming"}
                            busyLabel={t("common:saving")}
                        >
                            {t("common:actions.save")}
                        </SubmitButton>
                    </InputGroup>
                </Form>
            ) : (
                <div className="d-flex flex-wrap align-items-center gap-2">
                    <div className="me-auto">
                        <strong>{authenticator.name}</strong>{" "}
                        {authenticator.is_passwordless && (
                            <Badge bg="info" text="dark">
                                {t("security.keys.passkey")}
                            </Badge>
                        )}
                        <div className="small text-body-secondary">
                            {t("security.keys.status", {
                                created: date(authenticator.created_at),
                                used: date(authenticator.last_used_at),
                            })}
                        </div>
                    </div>
                    <Button
                        size="sm"
                        variant="outline-primary"
                        onClick={() => setEditing(true)}
                        aria-label={t("security.keys.renameName", { name: authenticator.name })}
                    >
                        {t("security.keys.rename")}
                    </Button>
                    <SubmitButton
                        type="button"
                        size="sm"
                        variant="outline-danger"
                        busy={busy === "removing"}
                        busyLabel={t("security.removing")}
                        onClick={remove}
                        aria-label={t("security.keys.removeName", { name: authenticator.name })}
                    >
                        {t("security.remove")}
                    </SubmitButton>
                </div>
            )}
        </ListGroup.Item>
    );
}

function SecurityKeys({
    keys,
    reload,
    withReauth,
    confirm,
}: {
    keys: Authenticator[];
    reload: () => void;
    withReauth: Reauth;
    confirm: Confirm;
}) {
    const { t } = useTranslation(["auth", "common"]);
    const [busy, setBusy] = useState(false);
    const supported = webauthnSupported();

    async function add(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const name = String(data.get("name") ?? "").trim();
        const passwordless = data.get("passwordless") === "on";
        setBusy(true);
        try {
            const options = await withReauth(() => getWebAuthnCreationOptions(passwordless));
            if (options.status !== 200) {
                toast.error(errorMessage(options));
                return;
            }
            const credential = await createCredential(options.data.creation_options);
            const res = await withReauth(() => addWebAuthn(name, credential));
            if (res.status !== 200) {
                toast.error(errorMessage(res, t("security.keys.addFailed")));
                return;
            }
            form.reset();
            toast.success(
                res.meta?.recovery_codes_generated ? t("security.keys.addedWithCodes") : t("security.keys.added"),
            );
            reload();
        } catch {
            toast.error(t("security.keys.addFailed"));
        } finally {
            setBusy(false);
        }
    }

    return (
        <Card className="mb-4">
            <Card.Header as="h2" className="h5">
                {t("security.keys.title")}
            </Card.Header>
            <Card.Body>
                <p>{t("security.keys.intro")}</p>
                {keys.length > 0 && (
                    <ListGroup className="mb-3">
                        {keys.map((key) => (
                            <SecurityKey
                                key={key.id}
                                authenticator={key}
                                reload={reload}
                                withReauth={withReauth}
                                confirm={confirm}
                            />
                        ))}
                    </ListGroup>
                )}
                {supported ? (
                    <Form onSubmit={add}>
                        <Form.Label htmlFor="new-key-name">{t("security.keys.name")}</Form.Label>
                        <InputGroup className="mb-2">
                            <Form.Control
                                id="new-key-name"
                                name="name"
                                placeholder={t("security.keys.namePlaceholder")}
                                maxLength={100}
                                disabled={busy}
                            />
                            <SubmitButton variant="outline-primary" busy={busy} busyLabel={t("security.keys.adding")}>
                                {t("security.keys.add")}
                            </SubmitButton>
                        </InputGroup>
                        <Form.Check
                            id="passwordless"
                            name="passwordless"
                            defaultChecked
                            disabled={busy}
                            label={t("security.keys.asPasskey")}
                        />
                    </Form>
                ) : (
                    <Alert variant="secondary" className="mb-0">
                        {t("security.keys.unsupported")}
                    </Alert>
                )}
            </Card.Body>
        </Card>
    );
}

/** The codes as a text file to download, one per line. */
function codesFile(codes: string[]): string {
    return `data:text/plain;charset=utf-8,${encodeURIComponent(`${codes.join("\n")}\n`)}`;
}

function RecoveryCodes({
    summary,
    withReauth,
    confirm,
}: {
    summary?: Authenticator;
    withReauth: Reauth;
    confirm: Confirm;
}) {
    const { t } = useTranslation(["auth", "common"]);
    const [codes, setCodes] = useState<string[] | null>(null);

    async function show() {
        const res = await withReauth(() => getRecoveryCodes());
        if (res.status === 200) setCodes(res.data?.unused_codes ?? []);
        else toast.error(errorMessage(res));
    }

    async function regenerate() {
        if (
            !(await confirm({
                title: t("security.codes.regenerateTitle"),
                body: t("security.codes.regenerateBody"),
                confirmLabel: t("security.codes.regenerate"),
            }))
        )
            return;
        const res = await withReauth(() => regenerateRecoveryCodes());
        if (res.status === 200) {
            setCodes(res.data?.unused_codes ?? []);
            toast.success(t("security.codes.regenerated"));
        } else {
            toast.error(errorMessage(res));
        }
    }

    return (
        <Card className="mb-4">
            <Card.Header as="h2" className="h5">
                {t("security.codes.title")}
            </Card.Header>
            <Card.Body>
                {!summary ? (
                    <p className="mb-0">{t("security.codes.none")}</p>
                ) : (
                    <>
                        <p>
                            {t("security.codes.intro")}{" "}
                            {t("security.codes.unused", {
                                count: summary.unused_code_count,
                                total: summary.total_code_count,
                            })}
                        </p>
                        {codes && (
                            <>
                                <ul
                                    className="list-unstyled font-monospace row row-cols-2 row-cols-sm-5 mb-2"
                                    aria-label={t("security.codes.title")}
                                >
                                    {codes.map((code) => (
                                        <li key={code} className="col text-break">
                                            {code}
                                        </li>
                                    ))}
                                </ul>
                                <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                                    <CopyButton text={codes.join("\n")} what={t("security.codes.what")} />
                                    <a
                                        className="btn btn-sm btn-outline-secondary"
                                        href={codesFile(codes)}
                                        download="recovery-codes.txt"
                                    >
                                        <i className="bi bi-download" aria-hidden="true" />{" "}
                                        {t("security.codes.download")}{" "}
                                        <span className="visually-hidden">{t("security.codes.what")}</span>
                                    </a>
                                </div>
                            </>
                        )}
                        <div className="d-flex flex-wrap gap-2">
                            {!codes && (
                                <Button variant="outline-primary" onClick={show}>
                                    {t("security.codes.show")}
                                </Button>
                            )}
                            <Button variant="outline-danger" onClick={regenerate}>
                                {t("security.codes.regenerate")}
                            </Button>
                        </div>
                    </>
                )}
            </Card.Body>
        </Card>
    );
}

/** The password and second factors of the logged-in user. */
function SecuritySettings() {
    const { t } = useTranslation(["auth", "common"]);
    const [authenticators, setAuthenticators] = useState<Authenticator[] | null>(null);
    const [failed, setFailed] = useState(false);
    const { withReauth, dialog } = useReauth();
    const { confirm, dialog: confirmDialog } = useConfirm();

    const reload = useCallback(() => {
        getAuthenticators()
            .then((res) => {
                if (res.status === 200) setAuthenticators(res.data ?? []);
                else setFailed(true);
            })
            .catch(() => setFailed(true));
    }, []);

    useEffect(reload, [reload]);

    if (failed) {
        return (
            <LoadError
                message={t("security.loadFailed")}
                onRetry={() => {
                    setFailed(false);
                    reload();
                }}
            />
        );
    }
    if (authenticators === null) return <LoadingIndicator />;

    const totp = authenticators.find((a) => a.type === "totp");
    const keys = authenticators.filter((a) => a.type === "webauthn");
    const recovery = authenticators.find((a) => a.type === "recovery_codes");
    const factors = keys.length + (totp ? 1 : 0);

    return (
        <>
            {factors === 1 && <Alert variant="warning">{t("security.oneFactor")}</Alert>}
            <Password />
            <SecurityKeys keys={keys} reload={reload} withReauth={withReauth} confirm={confirm} />
            <AuthenticatorApp active={totp} reload={reload} withReauth={withReauth} confirm={confirm} />
            <RecoveryCodes summary={recovery} withReauth={withReauth} confirm={confirm} />
            {confirmDialog}
            {dialog}
        </>
    );
}

export default SecuritySettings;
