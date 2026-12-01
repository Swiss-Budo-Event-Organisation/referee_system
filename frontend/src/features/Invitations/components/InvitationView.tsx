import { FormEvent, useState } from "react";
import { Alert, Badge, Button, ButtonGroup, Card, Col, Dropdown, Form, InputGroup, Row, Table } from "react-bootstrap";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import api from "../../../lib/api";
import { extractDay, formatDateTime, formatTimeRange } from "../../../lib/helper";
import LoadError from "../../../components/LoadError";
import LoadingIndicator from "../../../components/LoadingIndicator";
import NotFound from "../../../components/NotFound";
import { useConfirm } from "../../../hooks/useConfirm";
import FormField from "../../../components/FormField";
import StatusBadge from "../../../components/StatusBadge";
import { useRefereesQuery } from "../../../hooks/useQueries";
import { RefereeOptionType } from "../../../lib/types";
import { useInvitationEmailMutation, useInvitationQuery, useMarkSentMutation } from "../hooks/useInvitationQueries";
import { useUnsavedChangesGuard } from "../../../hooks/useUnsavedChangesGuard";
import EmailModal, { EmailState } from "./EmailModal";
import {
    addCopyEmail,
    headReferee,
    InvitationApplicationType,
    InvitationForm,
    invitationForm,
    InvitationOverviewType,
    InvitationPayload,
    invitationPayload,
    invitedGroups,
    isInvited,
    payloadSnapshot,
    Role,
    RoleOption,
    roleOf,
    setRole,
    toggleReferee,
} from "../utils/Invitation";
import { errorMessages } from "../../../lib/errors";

/** Application.Status.CANCELLED in the backend. */
const CANCELLED = -2;

/** A row of the referee table: an application, or a referee added without one. */
type Row = {
    referee: number;
    name: string;
    application?: InvitationApplicationType;
};

type TableProps = {
    rows: Row[];
    roles: RoleOption[];
    form: InvitationForm;
    setForm: (form: InvitationForm) => void;
    disabled: boolean;
    onRemove: (referee: number) => void;
};

function RefereeTable({ rows, roles, form, setForm, disabled, onRemove }: TableProps) {
    const { t } = useTranslation(["invitations", "common", "grades"]);
    if (rows.length === 0) {
        return <p className="text-body-secondary">{t("table.none")}</p>;
    }
    return (
        <Table size="sm" hover responsive className="align-middle mb-3">
            <thead>
                <tr>
                    <th>{t("table.invite")}</th>
                    <th>{t("table.referee")}</th>
                    <th>{t("table.status")}</th>
                    <th>{t("table.role")}</th>
                    {/* Left out on phones, where the role needs the room. */}
                    <th className="text-end d-none d-sm-table-cell">{t("table.applied")}</th>
                </tr>
            </thead>
            <tbody>
                {rows.map(({ referee, name, application }) => {
                    const selectable = application?.selectable ?? true;
                    const selected = isInvited(form, referee);
                    return (
                        <tr key={referee} className={selectable ? undefined : "text-body-secondary"}>
                            <td>
                                <Form.Check
                                    id={`invite-${referee}`}
                                    aria-label={t("table.inviteName", { name })}
                                    checked={selected}
                                    disabled={disabled || !selectable}
                                    onChange={() => setForm(toggleReferee(form, referee))}
                                />
                            </td>
                            <td className="text-break">
                                <label htmlFor={`invite-${referee}`} className="mb-0">
                                    {name}
                                </label>
                                {application && !application.has_email && (
                                    <Badge
                                        bg="warning"
                                        text="dark"
                                        className="ms-2 fw-normal"
                                        title={t("table.noEmailTitle")}
                                    >
                                        <i className="bi bi-exclamation-triangle" aria-hidden="true" />{" "}
                                        {t("table.noEmail")}
                                    </Badge>
                                )}
                            </td>
                            <td>
                                {application ? (
                                    <StatusBadge status={application.status} label={application.status_display} />
                                ) : (
                                    <>
                                        <Badge bg="body-tertiary" className="border text-body fw-normal">
                                            {t("table.notApplied")}
                                        </Badge>
                                        <Button
                                            variant="link"
                                            size="sm"
                                            className="px-2 py-1 ms-1 lh-1 text-body-secondary"
                                            aria-label={t("table.remove", { name })}
                                            onClick={() => onRemove(referee)}
                                            disabled={disabled}
                                        >
                                            <i className="bi bi-x-lg" aria-hidden="true" />
                                        </Button>
                                    </>
                                )}
                            </td>
                            <td>
                                {selected ? (
                                    <Form.Select
                                        size="sm"
                                        className="table-select-wide"
                                        aria-label={t("table.roleOf", { name })}
                                        value={roleOf(form, referee) ?? "referee"}
                                        disabled={disabled || !selectable}
                                        onChange={(e) => setForm(setRole(form, referee, e.target.value as Role))}
                                    >
                                        {roles.map((r) => (
                                            <option key={r.value} value={r.value}>
                                                {r.label}
                                            </option>
                                        ))}
                                    </Form.Select>
                                ) : (
                                    <span className="text-body-secondary">–</span>
                                )}
                            </td>
                            <td className="text-end text-body-secondary d-none d-sm-table-cell">
                                {application ? extractDay(application.created) : "–"}
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </Table>
    );
}

type AddProps = { options: RefereeOptionType[]; onAdd: (referee: number) => void; disabled: boolean };

/** Add a referee who did not apply. */
function AddReferee({ options, onAdd, disabled }: AddProps) {
    const { t } = useTranslation(["invitations", "common", "grades"]);
    const [referee, setReferee] = useState("");
    function add() {
        if (!referee) return;
        onAdd(Number(referee));
        setReferee("");
    }
    return (
        <Form.Group>
            <Form.Label htmlFor="add-referee">{t("add.label")}</Form.Label>
            <InputGroup>
                <Form.Select
                    id="add-referee"
                    value={referee}
                    onChange={(e) => setReferee(e.target.value)}
                    disabled={disabled}
                >
                    <option value="">{t("add.choose")}</option>
                    {options.map((r) => (
                        <option key={r.id} value={r.id}>
                            {r.name}
                        </option>
                    ))}
                </Form.Select>
                <Button variant="outline-primary" onClick={add} disabled={disabled || !referee}>
                    <i className="bi bi-person-plus" aria-hidden="true" /> {t("add.add")}
                </Button>
            </InputGroup>
        </Form.Group>
    );
}

type RecipientsProps = {
    form: InvitationForm;
    setForm: (form: InvitationForm) => void;
    referees: RefereeOptionType[];
    disabled: boolean;
};

/** Users and e-mail addresses that get a copy of the e-mail. */
function FurtherRecipients({ form, setForm, referees, disabled }: RecipientsProps) {
    const { t } = useTranslation(["invitations", "common", "grades"]);
    const [user, setUser] = useState("");
    const [email, setEmail] = useState("");
    const [emailError, setEmailError] = useState<string | null>(null);
    const users = new Map(referees.filter((r) => r.user !== undefined).map((r) => [r.user as number, r.name]));
    const options = [...users].filter(([id]) => !form.copyUsers.includes(id));

    function addUser() {
        if (!user) return;
        setForm({ ...form, copyUsers: [...form.copyUsers, Number(user)] });
        setUser("");
    }

    function addEmail() {
        const result = addCopyEmail(form, email);
        if (typeof result === "string") {
            setEmailError(result);
            return;
        }
        setForm(result);
        setEmail("");
        setEmailError(null);
    }

    const recipients = [
        ...form.copyUsers.map((id) => ({
            key: `user-${id}`,
            label: users.get(id) ?? t("recipients.unknownUser"),
            icon: "bi-person",
            remove: () => setForm({ ...form, copyUsers: form.copyUsers.filter((u) => u !== id) }),
        })),
        ...form.copyEmails.map((address) => ({
            key: `email-${address}`,
            label: address,
            icon: "bi-at",
            remove: () => setForm({ ...form, copyEmails: form.copyEmails.filter((e) => e !== address) }),
        })),
    ];

    return (
        <fieldset className="mb-3">
            <legend className="form-label fs-6 mb-1">{t("recipients.title")}</legend>
            {recipients.length > 0 && (
                <ul className="list-unstyled d-flex flex-wrap gap-2 mb-2" aria-label={t("recipients.title")}>
                    {recipients.map((r) => (
                        <li key={r.key}>
                            <Badge
                                bg="body-tertiary"
                                className="border text-body fw-normal d-inline-flex align-items-center gap-1 text-break text-wrap pe-0"
                            >
                                <i className={`bi ${r.icon}`} aria-hidden="true" /> {r.label}
                                <Button
                                    variant="link"
                                    size="sm"
                                    className="px-2 py-1 lh-1 text-body-secondary"
                                    aria-label={t("table.remove", { name: r.label })}
                                    onClick={r.remove}
                                    disabled={disabled}
                                >
                                    <i className="bi bi-x-lg" aria-hidden="true" />
                                </Button>
                            </Badge>
                        </li>
                    ))}
                </ul>
            )}
            <InputGroup size="sm" className="mb-2">
                <Form.Select
                    aria-label={t("recipients.addUserLabel")}
                    value={user}
                    onChange={(e) => setUser(e.target.value)}
                    disabled={disabled}
                >
                    <option value="">{t("recipients.chooseUser")}</option>
                    {options.map(([id, name]) => (
                        <option key={id} value={id}>
                            {name}
                        </option>
                    ))}
                </Form.Select>
                <Button variant="outline-primary" onClick={addUser} disabled={disabled || !user}>
                    {t("recipients.addUser")}
                </Button>
            </InputGroup>
            <InputGroup size="sm" hasValidation>
                <Form.Control
                    type="email"
                    aria-label={t("recipients.addEmailLabel")}
                    placeholder="name@example.ch"
                    value={email}
                    isInvalid={emailError !== null}
                    disabled={disabled}
                    onChange={(e) => {
                        setEmail(e.target.value);
                        setEmailError(null);
                    }}
                    onKeyDown={(e) => {
                        // Enter adds the address instead of saving the invitation.
                        if (e.key === "Enter") {
                            e.preventDefault();
                            addEmail();
                        }
                    }}
                />
                <Button variant="outline-primary" onClick={addEmail} disabled={disabled || !email.trim()}>
                    {t("recipients.addEmail")}
                </Button>
                <Form.Control.Feedback type="invalid">{emailError}</Form.Control.Feedback>
            </InputGroup>
            <Form.Text>{t("recipients.help")}</Form.Text>
        </fieldset>
    );
}

function Preview({ form, names }: { form: InvitationForm; names: Map<number, string> }) {
    const { t } = useTranslation(["invitations", "common", "grades"]);
    const groups = invitedGroups(form, names);
    const count = groups.reduce((sum, group) => sum + group.referees.length, 0);
    return (
        <div className="border rounded p-3 bg-body-tertiary small" role="region" aria-label={t("preview.label")}>
            <strong>{t("preview.invited", { count })}</strong>
            {groups.length === 0 ? (
                <div className="text-body-secondary">{t("preview.none")}</div>
            ) : (
                groups.map((group) => (
                    <div key={group.role} className="mt-2">
                        <div id={`preview-${group.role}`} className="fw-semibold">
                            {group.label}
                        </div>
                        <ul className="mb-0 ps-3" aria-labelledby={`preview-${group.role}`}>
                            {group.referees.map((r) => (
                                <li key={r.id}>{r.name}</li>
                            ))}
                        </ul>
                    </div>
                ))
            )}
        </div>
    );
}

type ContentProps = {
    data: InvitationOverviewType;
    referees: RefereeOptionType[];
    /** Show the e-mail of the form, to send it yourself. */
    onCopyEmail: (payload: InvitationPayload) => void;
    /** Show the e-mail returned after marking the invitation as sent. */
    onShowEmail: (state: EmailState) => void;
};

function InvitationContent({ data, referees, onCopyEmail, onShowEmail }: ContentProps) {
    const { t } = useTranslation(["invitations", "common", "grades"]);
    const queryClient = useQueryClient();
    const [form, setForm] = useState<InvitationForm>(() => invitationForm(data));
    const [errors, setErrors] = useState<string[]>([]);
    const { confirm, dialog } = useConfirm();
    // What was loaded or last saved, to ask before leaving with changes.
    const [saved, setSaved] = useState(() => payloadSnapshot(invitationPayload(form)));
    const dirty = payloadSnapshot(invitationPayload(form)) !== saved;
    useUnsavedChangesGuard(dirty, confirm);
    const competition = data.competition;
    const applied = new Set(data.applications.map((a) => a.user));
    const names = new Map(referees.map((r) => [r.id, r.name]));
    data.applications.forEach((a) => names.set(a.user, a.name));

    // Referees selected without an application come after the applications.
    const [added, setAdded] = useState<number[]>(() =>
        form.referees.map((r) => r.referee).filter((r) => !applied.has(r)),
    );
    const rows: Row[] = [
        ...data.applications.map((a) => ({ referee: a.user, name: a.name, application: a })),
        ...added.filter((r) => !applied.has(r)).map((r) => ({ referee: r, name: names.get(r) ?? t("unknownReferee") })),
    ];
    const listed = new Set(rows.map((r) => r.referee));
    const options = referees.filter((r) => !listed.has(r.id));

    const url = `/api/competition/${competition.id}/invitation/`;
    const mutation = useMutation({
        mutationFn: async ({ send, payload }: { send: boolean; payload: InvitationPayload }) => {
            const response = send ? await api.post(`${url}send/`, payload) : await api.put(url, payload);
            return response.data as InvitationOverviewType;
        },
        onSuccess: (result, { send, payload }) => {
            setErrors([]);
            setSaved(payloadSnapshot(payload));
            queryClient.setQueryData(["competition", competition.id, "invitation"], result);
            queryClient.invalidateQueries({ queryKey: ["event", competition.event] });
            // The new data gives the form a new key, so it starts from what was saved.
            toast.success(send ? t("view.sent") : t("view.saved"));
            if (result.missing_email?.length) {
                toast.warning(t("view.missingEmail", { names: result.missing_email.join(", ") }));
            }
        },
        onError: (error) => setErrors(errorMessages(error, t("view.saveFailed"))),
    });
    const markSent = useMarkSentMutation(competition.id, competition.event, {
        onSuccess: (result) => {
            setErrors([]);
            toast.success(t("view.markedSent"));
            if (result.email) onShowEmail({ email: result.email });
        },
        onError: (error) => setErrors(errorMessages(error, t("view.markFailed"))),
    });

    function save(e: FormEvent) {
        e.preventDefault();
        mutation.mutate({ send: false, payload: invitationPayload(form) });
    }

    async function send() {
        const count = invitationPayload(form).referees.length;
        const copies = form.copyUsers.length + form.copyEmails.length;
        const to = copies
            ? t("view.sendToWithCopies", { referees: t("view.referees", { count }), count: copies })
            : t("view.sendTo", { referees: t("view.referees", { count }) });
        const confirmed = await confirm({
            title: data.last_sent ? t("view.sendUpdateTitle") : t("view.sendTitle"),
            body: `${to} ${t("view.noCallBack")}`,
            confirmLabel: data.last_sent ? t("view.sendUpdate") : t("view.send"),
            variant: "primary",
        });
        if (confirmed) mutation.mutate({ send: true, payload: invitationPayload(form) });
    }

    async function markAsSent() {
        const confirmed = await confirm({
            title: t("view.markTitle"),
            body: t("view.markBody"),
            confirmLabel: t("view.mark"),
            variant: "primary",
        });
        if (!confirmed) return;
        const payload = invitationPayload(form);
        markSent.mutate(payload, { onSuccess: () => setSaved(payloadSnapshot(payload)) });
    }

    const selected = invitationPayload(form).referees.length;
    const needed = competition.referees;
    const disabled = mutation.isPending || markSent.isPending;
    const missing = [
        selected === 0 && t("view.missing.referee"),
        headReferee(form) === null && t("view.missing.head"),
        form.subject.trim() === "" && t("view.missing.subject"),
    ].filter(Boolean) as string[];
    const canSend = missing.length === 0;

    return (
        <Form onSubmit={save}>
            {data.last_sent && (
                <Alert variant="info">
                    {data.last_sent.emailed === false
                        ? t("view.lastMarked", { date: formatDateTime(data.last_sent.sent as string) })
                        : t("view.lastSent", { date: formatDateTime(data.last_sent.sent as string) })}{" "}
                    {data.invitation.id === null ? t("view.goesAsUpdate") : t("view.notSentYet")}
                </Alert>
            )}
            {!data.last_sent && data.invitation.id !== null && data.invitation.modified && (
                <Alert variant="secondary">{t("view.draft", { date: formatDateTime(data.invitation.modified) })}</Alert>
            )}
            {errors.length > 0 && (
                <Alert variant="danger">
                    {errors.map((m) => (
                        <div key={m}>{m}</div>
                    ))}
                </Alert>
            )}
            <Row className="g-4">
                <Col lg={7}>
                    <Card className="shadow-sm">
                        <Card.Header className="d-flex justify-content-between align-items-center">
                            <h2 className="h6 mb-0 fw-bold">{t("groups.referee")}</h2>
                            <span className="small">
                                {needed ? t("view.selectedOf", { selected, needed }) : t("view.selected", { selected })}
                            </span>
                        </Card.Header>
                        <Card.Body>
                            <RefereeTable
                                rows={rows}
                                roles={data.roles}
                                form={form}
                                setForm={setForm}
                                disabled={disabled}
                                onRemove={(r) => {
                                    setAdded(added.filter((a) => a !== r));
                                    if (isInvited(form, r)) setForm(toggleReferee(form, r));
                                }}
                            />
                            <AddReferee
                                options={options}
                                disabled={disabled}
                                onAdd={(r) => {
                                    setAdded([...added, r]);
                                    if (!isInvited(form, r)) setForm(toggleReferee(form, r));
                                }}
                            />
                            <Form.Text className="d-block mb-1">{t("view.rolesHelp")}</Form.Text>
                            <Form.Text>{t("view.statusHelp")}</Form.Text>
                            {data.applications.some((a) => a.status === CANCELLED && a.selectable) && (
                                <Form.Text className="d-block mt-1">
                                    <i className="bi bi-shield-lock" aria-hidden="true" /> {t("view.staffHelp")}
                                </Form.Text>
                            )}
                        </Card.Body>
                    </Card>
                </Col>
                <Col lg={5}>
                    <Card className="shadow-sm">
                        <Card.Header>
                            <h2 className="h6 mb-0 fw-bold">{t("view.email")}</h2>
                        </Card.Header>
                        <Card.Body>
                            <FormField id="invitation-subject" label={t("email.subject")} required>
                                <Form.Control
                                    value={form.subject}
                                    maxLength={240}
                                    required
                                    disabled={disabled}
                                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                                />
                            </FormField>
                            <Form.Group className="mb-3" controlId="invitation-message">
                                <Form.Label>{t("view.message")}</Form.Label>
                                <Form.Control
                                    as="textarea"
                                    rows={7}
                                    value={form.message}
                                    disabled={disabled}
                                    placeholder={t("view.messagePlaceholder")}
                                    aria-describedby="invitation-greeting-note"
                                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                                />
                                <Form.Text id="invitation-greeting-note" className="d-block">
                                    <i className="bi bi-info-circle" aria-hidden="true" /> {t("view.greetingHelp")}
                                </Form.Text>
                                <Form.Text>{t("view.contentHelp")}</Form.Text>
                            </Form.Group>
                            <FurtherRecipients form={form} setForm={setForm} referees={referees} disabled={disabled} />
                            <Preview form={form} names={names} />
                        </Card.Body>
                        <Card.Footer className="d-flex flex-wrap justify-content-end align-items-center gap-2">
                            {!canSend && (
                                <span id="invitation-send-missing" className="small text-body-secondary me-auto">
                                    {t("view.toSend", { missing: missing.join(", ") })}
                                </span>
                            )}
                            <Button type="submit" variant="outline-primary" disabled={disabled}>
                                <i className="bi bi-save" aria-hidden="true" /> {t("common:actions.save")}
                            </Button>
                            <Button
                                variant="primary"
                                onClick={send}
                                disabled={disabled || !canSend}
                                aria-describedby={canSend ? undefined : "invitation-send-missing"}
                            >
                                <i className="bi bi-send" aria-hidden="true" />{" "}
                                {data.last_sent ? t("view.sendUpdate") : t("view.send")}
                            </Button>
                            <Dropdown as={ButtonGroup} align="end">
                                <Dropdown.Toggle
                                    variant="outline-secondary"
                                    aria-label={t("view.more")}
                                    title={t("view.more")}
                                    disabled={disabled}
                                >
                                    <i className="bi bi-three-dots" aria-hidden="true" />
                                </Dropdown.Toggle>
                                <Dropdown.Menu>
                                    <Dropdown.Item
                                        as="button"
                                        type="button"
                                        onClick={() => onCopyEmail(invitationPayload(form))}
                                    >
                                        <i className="bi bi-clipboard" aria-hidden="true" /> {t("view.copyEmail")}
                                    </Dropdown.Item>
                                    <Dropdown.Item as="button" type="button" onClick={markAsSent} disabled={!canSend}>
                                        <i className="bi bi-check2-square" aria-hidden="true" /> {t("view.markMenu")}
                                    </Dropdown.Item>
                                </Dropdown.Menu>
                            </Dropdown>
                        </Card.Footer>
                    </Card>
                </Col>
            </Row>
            {dialog}
        </Form>
    );
}

/** Prepare, save and send the invitation of a competition, for its invitor. */
function InvitationView({ pk }: { pk: number }) {
    const { t } = useTranslation(["invitations", "common", "grades"]);
    const query = useInvitationQuery(pk);
    const referees = useRefereesQuery();
    const [email, setEmail] = useState<EmailState | null>(null);
    const emailMutation = useInvitationEmailMutation(pk);

    function copyEmail(payload: InvitationPayload) {
        setEmail({ loading: true });
        emailMutation.mutate(payload, {
            onSuccess: (result) => setEmail({ email: result }),
            onError: (error) => setEmail({ errors: errorMessages(error, t("view.emailFailed")) }),
        });
    }

    if (query.isLoading || referees.isLoading) return <LoadingIndicator />;
    if (query.isError || !query.data || referees.isError) {
        const status = isAxiosError(query.error) ? query.error.response?.status : undefined;
        if (status === 404) return <NotFound />;
        return (
            <>
                <h1>{t("common:titles.invitation")}</h1>
                {status === 403 ? (
                    <Alert variant="warning">{t("view.forbidden")}</Alert>
                ) : query.isError || !query.data ? (
                    <LoadError message={t("view.loadFailed")} onRetry={() => query.refetch()} />
                ) : (
                    <LoadError message={t("view.refereesFailed")} onRetry={() => referees.refetch()} />
                )}
            </>
        );
    }
    const { competition } = query.data;

    return (
        <div className="mb-5">
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
                <div>
                    <h1 className="mb-1">{t("common:titles.invitation")}</h1>
                    <div className="text-body-secondary">
                        <strong className="text-body">{competition.event_name}</strong>
                        <span className="mx-2" aria-hidden="true">
                            ·
                        </span>
                        <i className="bi bi-calendar-event" aria-hidden="true" /> {extractDay(competition.start)},{" "}
                        {formatTimeRange(competition.start, competition.end)}
                        <span className="mx-2" aria-hidden="true">
                            ·
                        </span>
                        <i className="bi bi-geo-alt" aria-hidden="true" /> {competition.location}
                        {competition.info && (
                            <>
                                <span className="mx-2" aria-hidden="true">
                                    ·
                                </span>
                                {competition.info}
                            </>
                        )}
                    </div>
                </div>
                <Link to={`/events/${competition.event}`} className="btn btn-outline-secondary">
                    <i className="bi bi-arrow-left" aria-hidden="true" /> {t("grades:page.back")}
                </Link>
            </div>
            {/* A new key starts the form from what was saved. */}
            <InvitationContent
                key={`${query.data.invitation.id}-${query.data.invitation.modified}-${query.data.last_sent?.sent}`}
                data={query.data}
                referees={referees.data as RefereeOptionType[]}
                onCopyEmail={copyEmail}
                onShowEmail={setEmail}
            />
            <EmailModal state={email} onHide={() => setEmail(null)} />
        </div>
    );
}

export default InvitationView;
