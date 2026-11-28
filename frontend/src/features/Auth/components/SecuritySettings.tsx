import { FormEvent, useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Card, Form, InputGroup, ListGroup } from "react-bootstrap";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "react-toastify";
import CopyButton from "../../../components/CopyButton";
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
import { PASSWORD_HELP } from "../../Accounts/utils/Accounts";
import { useReauth } from "../hooks/useReauth";

function date(timestamp: number | null): string {
    return timestamp ? new Date(timestamp * 1000).toLocaleDateString() : "never";
}

type Reauth = ReturnType<typeof useReauth>["withReauth"];
type Confirm = (options: ConfirmOptions) => Promise<boolean>;

type PasswordErrors = { current?: string; new?: string; repeat?: string; other?: string };

function Password() {
    const [errors, setErrors] = useState<PasswordErrors>({});
    const [busy, setBusy] = useState(false);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const current = String(data.get("current_password") ?? "");
        const next = String(data.get("new_password") ?? "");
        if (next !== String(data.get("repeat_password") ?? "")) {
            setErrors({ repeat: "The new passwords do not match." });
            return;
        }
        setBusy(true);
        setErrors({});
        try {
            const res = await changePassword(current, next);
            if (res.status === 200) {
                form.reset();
                toast.success("Your password was changed. Other devices were logged out.");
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
                        : errorMessage(res, "The password could not be changed."),
            });
        } catch {
            setErrors({ other: "The password could not be changed." });
        } finally {
            setBusy(false);
        }
    }

    return (
        <Card className="mb-4">
            <Card.Header as="h2" className="h5">
                Password
            </Card.Header>
            <Card.Body>
                <Form onSubmit={submit} noValidate>
                    {errors.other && <Alert variant="danger">{errors.other}</Alert>}
                    <Form.Group className="mb-3">
                        <Form.Label htmlFor="current-password">Current password</Form.Label>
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
                        <Form.Label htmlFor="new-password">New password</Form.Label>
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
                            {PASSWORD_HELP}
                        </Form.Text>
                    </Form.Group>
                    <Form.Group className="mb-3">
                        <Form.Label htmlFor="repeat-password">Repeat the new password</Form.Label>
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
                    <p className="small text-body-secondary">
                        Changing the password logs you out on all other devices.
                    </p>
                    <SubmitButton busy={busy} busyLabel="Changing…">
                        Change password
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
    const [setup, setSetup] = useState<{ secret: string; url: string } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [starting, setStarting] = useState(false);
    const [activating, setActivating] = useState(false);

    async function start() {
        setStarting(true);
        try {
            const res = await getTOTP();
            const meta = res.meta as { secret?: string; totp_url?: string } | undefined;
            if (res.status === 404 && meta?.secret && meta.totp_url) {
                setSetup({ secret: meta.secret, url: meta.totp_url });
            } else {
                toast.error(errorMessage(res, "The setup could not be started."));
            }
        } catch {
            toast.error("The setup could not be started.");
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
                toast.success("The authenticator app is set up.");
                reload();
            } else {
                setError(errorMessage(res, "The code is wrong."));
            }
        } catch {
            setError("The code could not be checked.");
        } finally {
            setActivating(false);
        }
    }

    async function deactivate() {
        if (
            !(await confirm({
                title: "Remove the authenticator app?",
                body: "Its codes stop working. You can set it up again later.",
                confirmLabel: "Remove",
            }))
        )
            return;
        const res = await withReauth(() => deactivateTOTP());
        if (res.status === 200) {
            toast.success("The authenticator app was removed.");
            reload();
        } else {
            toast.error(errorMessage(res));
        }
    }

    return (
        <Card className="mb-4">
            <Card.Header as="h2" className="h5">
                Authenticator app
            </Card.Header>
            <Card.Body>
                {active ? (
                    <>
                        <p>
                            Set up on {date(active.created_at)}, last used {date(active.last_used_at)}.
                        </p>
                        <Button variant="outline-danger" onClick={deactivate}>
                            Remove
                        </Button>
                    </>
                ) : setup ? (
                    <Form onSubmit={activate}>
                        <p>Scan the code with an authenticator app, then enter the code it shows.</p>
                        <div className="bg-white p-3 d-inline-block mb-3">
                            <QRCodeSVG value={setup.url} size={180} title="QR code for the authenticator app" />
                        </div>
                        <p className="small mb-2">
                            On this device, you can <a href={setup.url}>open the setup in your authenticator app</a>.
                        </p>
                        <div className="small d-flex flex-wrap align-items-center gap-2 mb-3">
                            <span>
                                Or enter this key by hand: <code className="text-break">{setup.secret}</code>
                            </span>
                            <CopyButton text={setup.secret} what="key" />
                        </div>
                        {error && <Alert variant="danger">{error}</Alert>}
                        <Form.Group className="mb-3">
                            <Form.Label htmlFor="totp-code">Code</Form.Label>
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
                            <SubmitButton busy={activating} busyLabel="Activating…">
                                Activate
                            </SubmitButton>
                            <Button variant="outline-secondary" onClick={() => setSetup(null)} disabled={activating}>
                                Cancel
                            </Button>
                        </div>
                    </Form>
                ) : (
                    <>
                        <p>Log in with a code from an app such as a password manager or an authenticator app.</p>
                        <SubmitButton
                            type="button"
                            variant="outline-primary"
                            busy={starting}
                            busyLabel="Setting up…"
                            onClick={start}
                        >
                            Set up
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
    const [editing, setEditing] = useState(false);

    async function rename(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
        const res = await withReauth(() => renameWebAuthn(authenticator.id!, name));
        if (res.status === 200) {
            setEditing(false);
            reload();
        } else {
            toast.error(errorMessage(res));
        }
    }

    async function remove() {
        if (
            !(await confirm({
                title: `Remove “${authenticator.name}”?`,
                body: "You can no longer log in with it.",
                confirmLabel: "Remove",
            }))
        )
            return;
        const res = await withReauth(() => deleteWebAuthn([authenticator.id!]));
        if (res.status === 200) {
            toast.success(`"${authenticator.name}" was removed.`);
            reload();
        } else {
            toast.error(errorMessage(res));
        }
    }

    return (
        <ListGroup.Item>
            {editing ? (
                <Form onSubmit={rename}>
                    <InputGroup>
                        <Form.Control
                            name="name"
                            aria-label={`New name of ${authenticator.name}`}
                            defaultValue={authenticator.name}
                            maxLength={100}
                            required
                            // Replaces the Rename button that had the focus.
                            // eslint-disable-next-line jsx-a11y-x/no-autofocus
                            autoFocus
                        />
                        <Button type="submit">Save</Button>
                        <Button variant="outline-secondary" onClick={() => setEditing(false)}>
                            Cancel
                        </Button>
                    </InputGroup>
                </Form>
            ) : (
                <div className="d-flex flex-wrap align-items-center gap-2">
                    <div className="me-auto">
                        <strong>{authenticator.name}</strong>{" "}
                        {authenticator.is_passwordless && <Badge bg="info">Passkey</Badge>}
                        <div className="small text-body-secondary">
                            Added {date(authenticator.created_at)}, last used {date(authenticator.last_used_at)}
                        </div>
                    </div>
                    <Button
                        size="sm"
                        variant="outline-secondary"
                        onClick={() => setEditing(true)}
                        aria-label={`Rename ${authenticator.name}`}
                    >
                        Rename
                    </Button>
                    <Button
                        size="sm"
                        variant="outline-danger"
                        onClick={remove}
                        aria-label={`Remove ${authenticator.name}`}
                    >
                        Remove
                    </Button>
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
                toast.error(errorMessage(res, "The key could not be added."));
                return;
            }
            form.reset();
            toast.success(
                res.meta?.recovery_codes_generated
                    ? "The key was added. Save your recovery codes below."
                    : "The key was added.",
            );
            reload();
        } catch {
            toast.error("The key could not be added.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <Card className="mb-4">
            <Card.Header as="h2" className="h5">
                Passkeys and security keys
            </Card.Header>
            <Card.Body>
                <p>
                    A passkey logs you in without a password. A security key can also serve as the second step after
                    your password. Add more than one, in case you lose a device.
                </p>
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
                        <Form.Label htmlFor="new-key-name">Name of the new key</Form.Label>
                        <InputGroup className="mb-2">
                            <Form.Control
                                id="new-key-name"
                                name="name"
                                placeholder="e.g. Laptop"
                                maxLength={100}
                                disabled={busy}
                            />
                            <Button type="submit" disabled={busy}>
                                Add key
                            </Button>
                        </InputGroup>
                        <Form.Check
                            id="passwordless"
                            name="passwordless"
                            defaultChecked
                            disabled={busy}
                            label="Use it as a passkey, to log in without a password"
                        />
                    </Form>
                ) : (
                    <Alert variant="secondary" className="mb-0">
                        This browser does not support passkeys.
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
    const [codes, setCodes] = useState<string[] | null>(null);

    async function show() {
        const res = await withReauth(() => getRecoveryCodes());
        if (res.status === 200) setCodes(res.data?.unused_codes ?? []);
        else toast.error(errorMessage(res));
    }

    async function regenerate() {
        if (
            !(await confirm({
                title: "Create new recovery codes?",
                body: "The old codes stop working.",
                confirmLabel: "Create new codes",
            }))
        )
            return;
        const res = await withReauth(() => regenerateRecoveryCodes());
        if (res.status === 200) {
            setCodes(res.data?.unused_codes ?? []);
            toast.success("New recovery codes were created.");
        } else {
            toast.error(errorMessage(res));
        }
    }

    return (
        <Card className="mb-4">
            <Card.Header as="h2" className="h5">
                Recovery codes
            </Card.Header>
            <Card.Body>
                {!summary ? (
                    <p className="mb-0">Created with your first authenticator app or security key.</p>
                ) : (
                    <>
                        <p>
                            Each code logs you in once if you lose your other factors. Keep them somewhere safe.{" "}
                            {summary.unused_code_count} of {summary.total_code_count} are unused.
                        </p>
                        {codes && (
                            <>
                                <ul
                                    className="list-unstyled font-monospace row row-cols-2 row-cols-sm-5 mb-2"
                                    aria-label="Recovery codes"
                                >
                                    {codes.map((code) => (
                                        <li key={code} className="col text-break">
                                            {code}
                                        </li>
                                    ))}
                                </ul>
                                <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                                    <CopyButton text={codes.join("\n")} what="recovery codes" />
                                    <a
                                        className="btn btn-sm btn-outline-secondary"
                                        href={codesFile(codes)}
                                        download="recovery-codes.txt"
                                    >
                                        <i className="bi bi-download" aria-hidden="true" /> Download{" "}
                                        <span className="visually-hidden">recovery codes</span>
                                    </a>
                                </div>
                            </>
                        )}
                        <div className="d-flex flex-wrap gap-2">
                            {!codes && (
                                <Button variant="outline-primary" onClick={show}>
                                    Show codes
                                </Button>
                            )}
                            <Button variant="outline-secondary" onClick={regenerate}>
                                Create new codes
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

    if (failed) return <Alert variant="danger">The security settings could not be loaded.</Alert>;
    if (authenticators === null) return <LoadingIndicator />;

    const totp = authenticators.find((a) => a.type === "totp");
    const keys = authenticators.filter((a) => a.type === "webauthn");
    const recovery = authenticators.find((a) => a.type === "recovery_codes");
    const factors = keys.length + (totp ? 1 : 0);

    return (
        <>
            {factors === 1 && (
                <Alert variant="warning">
                    You have one second factor. Add another one or save your recovery codes, so you can still log in if
                    you lose it.
                </Alert>
            )}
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
