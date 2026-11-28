import { FormEvent, useState } from "react";
import { Alert, Badge, Button, ButtonGroup, Card, Col, Dropdown, Form, InputGroup, Row, Table } from "react-bootstrap";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { toast } from "react-toastify";
import api from "../../../lib/api";
import { extractDay, extractTime } from "../../../lib/helper";
import LoadingIndicator from "../../../components/LoadingIndicator";
import { useConfirm } from "../../../hooks/useConfirm";
import StatusBadge from "../../Events/components/StatusBadge";
import { useRefereesQuery } from "../../Events/hooks/useEventFormQueries";
import { RefereeOptionType } from "../../Events/utils/EventForm";
import { useInvitationEmailMutation, useInvitationQuery, useMarkSentMutation } from "../hooks/useInvitationQueries";
import { useUnsavedChangesGuard } from "../hooks/useUnsavedChangesGuard";
import EmailModal, { EmailState } from "./EmailModal";
import {
    addCopyEmail,
    errorMessages,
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

/** Application.Status.CANCELLED in the backend. */
const CANCELLED = -2;

function dateTime(value: string): string {
    return `${extractDay(value)} ${extractTime(value)}`;
}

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
    if (rows.length === 0) {
        return <p className="text-body-secondary">No applications yet. Add referees below.</p>;
    }
    return (
        <Table size="sm" hover responsive className="align-middle mb-3">
            <thead>
                <tr>
                    <th>Invite</th>
                    <th>Referee</th>
                    <th>Status</th>
                    <th>Role</th>
                    {/* Left out on phones, where the role needs the room. */}
                    <th className="text-end d-none d-sm-table-cell">Applied on</th>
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
                                    aria-label={`Invite ${name}`}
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
                                        title="This referee will not get the e-mail."
                                    >
                                        <i className="bi bi-exclamation-triangle" aria-hidden="true" /> no e-mail
                                        address
                                    </Badge>
                                )}
                            </td>
                            <td>
                                {application ? (
                                    <StatusBadge status={application.status} label={application.status_display} />
                                ) : (
                                    <>
                                        <Badge bg="body-tertiary" className="border text-body fw-normal">
                                            Not applied
                                        </Badge>
                                        <Button
                                            variant="link"
                                            size="sm"
                                            className="px-2 py-1 ms-1 lh-1 text-body-secondary"
                                            aria-label={`Remove ${name}`}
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
                                        style={{ minWidth: "8rem" }}
                                        aria-label={`Role of ${name}`}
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
    const [referee, setReferee] = useState("");
    function add() {
        if (!referee) return;
        onAdd(Number(referee));
        setReferee("");
    }
    return (
        <Form.Group>
            <Form.Label htmlFor="add-referee">Add a referee who did not apply</Form.Label>
            <InputGroup>
                <Form.Select
                    id="add-referee"
                    value={referee}
                    onChange={(e) => setReferee(e.target.value)}
                    disabled={disabled}
                >
                    <option value="">Choose a referee…</option>
                    {options.map((r) => (
                        <option key={r.id} value={r.id}>
                            {r.name}
                        </option>
                    ))}
                </Form.Select>
                <Button variant="outline-primary" onClick={add} disabled={disabled || !referee}>
                    <i className="bi bi-person-plus" aria-hidden="true" /> Add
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
            label: users.get(id) ?? "Unknown user",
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
            <legend className="form-label fs-6 mb-1">Further recipients</legend>
            {recipients.length > 0 && (
                <ul className="list-unstyled d-flex flex-wrap gap-2 mb-2" aria-label="Further recipients">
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
                                    aria-label={`Remove ${r.label}`}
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
                    aria-label="Add a user as recipient"
                    value={user}
                    onChange={(e) => setUser(e.target.value)}
                    disabled={disabled}
                >
                    <option value="">Choose a user…</option>
                    {options.map(([id, name]) => (
                        <option key={id} value={id}>
                            {name}
                        </option>
                    ))}
                </Form.Select>
                <Button variant="outline-secondary" onClick={addUser} disabled={disabled || !user}>
                    Add user
                </Button>
            </InputGroup>
            <InputGroup size="sm" hasValidation>
                <Form.Control
                    type="email"
                    aria-label="Add an e-mail address as recipient"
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
                <Button variant="outline-secondary" onClick={addEmail} disabled={disabled || !email.trim()}>
                    Add address
                </Button>
                <Form.Control.Feedback type="invalid">{emailError}</Form.Control.Feedback>
            </InputGroup>
            <Form.Text>They get a copy of the e-mail, like you.</Form.Text>
        </fieldset>
    );
}

function Preview({ form, names }: { form: InvitationForm; names: Map<number, string> }) {
    const groups = invitedGroups(form, names);
    const count = groups.reduce((sum, group) => sum + group.referees.length, 0);
    return (
        <div className="border rounded p-3 bg-body-tertiary small" aria-label="E-mail preview">
            <strong>Invited referees ({count}):</strong>
            {groups.length === 0 ? (
                <div className="text-body-secondary">No referee selected yet.</div>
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
        ...added.filter((r) => !applied.has(r)).map((r) => ({ referee: r, name: names.get(r) ?? "Unknown referee" })),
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
            toast.success(send ? "The invitation was sent." : "The invitation was saved.");
            if (result.missing_email?.length) {
                toast.warning(`No e-mail address, so no e-mail for: ${result.missing_email.join(", ")}.`);
            }
        },
        onError: (error) => setErrors(errorMessages(error, "The invitation could not be saved.")),
    });
    const markSent = useMarkSentMutation(competition.id, competition.event, {
        onSuccess: (result) => {
            setErrors([]);
            toast.success("The invitation was marked as sent without e-mail.");
            if (result.email) onShowEmail({ email: result.email });
        },
        onError: (error) => setErrors(errorMessages(error, "The invitation could not be marked as sent.")),
    });

    function save(e: FormEvent) {
        e.preventDefault();
        mutation.mutate({ send: false, payload: invitationPayload(form) });
    }

    async function send() {
        const count = invitationPayload(form).referees.length;
        const copies = form.copyUsers.length + form.copyEmails.length;
        const further = copies ? ` and ${copies} further recipient${copies === 1 ? "" : "s"}` : "";
        const confirmed = await confirm({
            title: data.last_sent ? "Send the update?" : "Send the invitation?",
            body:
                `The e-mail goes to ${count} referee${count === 1 ? "" : "s"}${further}. ` +
                "Sent e-mails cannot be called back.",
            confirmLabel: data.last_sent ? "Send update" : "Send invitation",
            variant: "primary",
        });
        if (confirmed) mutation.mutate({ send: true, payload: invitationPayload(form) });
    }

    async function markAsSent() {
        const confirmed = await confirm({
            title: "Mark as sent without e-mail?",
            body:
                "Nobody gets an e-mail. The referees are marked as invited and declined exactly as when sending. " +
                "Send the e-mail yourself: its text is shown next, and “Copy e-mail” shows it again.",
            confirmLabel: "Mark as sent",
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
        selected === 0 && "at least one referee",
        headReferee(form) === null && "the head referee",
        form.subject.trim() === "" && "a subject",
    ].filter(Boolean) as string[];
    const canSend = missing.length === 0;

    return (
        <Form onSubmit={save}>
            {data.last_sent && (
                <Alert variant="info">
                    {data.last_sent.emailed === false
                        ? `The invitation was marked as sent on ${dateTime(data.last_sent.sent as string)} without e-mail.`
                        : `The invitation was sent on ${dateTime(data.last_sent.sent as string)}.`}{" "}
                    {data.invitation.id === null
                        ? "Changes you send now go out as an update to all invited referees."
                        : "The changes saved since then are not sent yet."}
                </Alert>
            )}
            {!data.last_sent && data.invitation.id !== null && data.invitation.modified && (
                <Alert variant="secondary">Draft saved on {dateTime(data.invitation.modified)}. Not sent yet.</Alert>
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
                            <h2 className="h6 mb-0 fw-bold">Referees</h2>
                            <span className="small">
                                {selected} selected{needed ? ` of ${needed} needed` : ""}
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
                            <Form.Text className="d-block mb-1">
                                Each invited referee has a role. There is one head referee: choosing another makes the
                                previous one a referee.
                            </Form.Text>
                            <Form.Text>
                                Saving marks the selected applications as selected and the others as not selected.
                                Sending marks them as invited and declined.
                            </Form.Text>
                            {data.applications.some((a) => a.status === CANCELLED && a.selectable) && (
                                <Form.Text className="d-block mt-1">
                                    <i className="bi bi-shield-lock" aria-hidden="true" /> As a staff member you may
                                    also invite cancelled applications; they become selected, and invited once sent.
                                </Form.Text>
                            )}
                        </Card.Body>
                    </Card>
                </Col>
                <Col lg={5}>
                    <Card className="shadow-sm">
                        <Card.Header>
                            <h2 className="h6 mb-0 fw-bold">E-mail</h2>
                        </Card.Header>
                        <Card.Body>
                            <Form.Group className="mb-3" controlId="invitation-subject">
                                <Form.Label>Subject</Form.Label>
                                <Form.Control
                                    value={form.subject}
                                    maxLength={240}
                                    required
                                    disabled={disabled}
                                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                                />
                            </Form.Group>
                            <Form.Group className="mb-3" controlId="invitation-message">
                                <Form.Label>Message</Form.Label>
                                <Form.Control
                                    as="textarea"
                                    rows={7}
                                    value={form.message}
                                    disabled={disabled}
                                    placeholder="Information for the invited referees…"
                                    aria-describedby="invitation-greeting-note"
                                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                                />
                                <Form.Text id="invitation-greeting-note" className="d-block">
                                    <i className="bi bi-info-circle" aria-hidden="true" /> Each e-mail starts with a
                                    personal greeting (“Dear …”), so start your message without one.
                                </Form.Text>
                                <Form.Text>
                                    The e-mail also contains the date and place and the invited referees grouped by
                                    role. You get a copy.
                                </Form.Text>
                            </Form.Group>
                            <FurtherRecipients form={form} setForm={setForm} referees={referees} disabled={disabled} />
                            <Preview form={form} names={names} />
                        </Card.Body>
                        <Card.Footer className="d-flex flex-wrap justify-content-end align-items-center gap-2">
                            {!canSend && (
                                <span id="invitation-send-missing" className="small text-body-secondary me-auto">
                                    To send, choose {missing.join(", ")}.
                                </span>
                            )}
                            <Button type="submit" variant="outline-primary" disabled={disabled}>
                                <i className="bi bi-save" aria-hidden="true" /> Save
                            </Button>
                            <Button
                                variant="primary"
                                onClick={send}
                                disabled={disabled || !canSend}
                                aria-describedby={canSend ? undefined : "invitation-send-missing"}
                            >
                                <i className="bi bi-send" aria-hidden="true" />{" "}
                                {data.last_sent ? "Send update" : "Send invitation"}
                            </Button>
                            <Dropdown as={ButtonGroup} align="end">
                                <Dropdown.Toggle
                                    variant="outline-secondary"
                                    aria-label="More send options"
                                    title="More send options"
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
                                        <i className="bi bi-clipboard" aria-hidden="true" /> Copy e-mail…
                                    </Dropdown.Item>
                                    <Dropdown.Item as="button" type="button" onClick={markAsSent} disabled={!canSend}>
                                        <i className="bi bi-check2-square" aria-hidden="true" /> Mark as sent without
                                        e-mail…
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
    const query = useInvitationQuery(pk);
    const referees = useRefereesQuery();
    const [email, setEmail] = useState<EmailState | null>(null);
    const emailMutation = useInvitationEmailMutation(pk);

    function copyEmail(payload: InvitationPayload) {
        setEmail({ loading: true });
        emailMutation.mutate(payload, {
            onSuccess: (result) => setEmail({ email: result }),
            onError: (error) => setEmail({ errors: errorMessages(error, "The e-mail could not be made.") }),
        });
    }

    if (query.isLoading || referees.isLoading) return <LoadingIndicator />;
    if (query.isError || !query.data) {
        const status = isAxiosError(query.error) ? query.error.response?.status : undefined;
        return (
            <Alert variant="warning" className="mt-4">
                {status === 404
                    ? "This competition does not exist."
                    : status === 403
                      ? "Only the invitor of this competition may invite referees."
                      : "The invitation could not be loaded. Please reload the page."}
            </Alert>
        );
    }
    if (referees.isError) {
        return (
            <Alert variant="danger" className="mt-4">
                The referees could not be loaded. Please reload the page.
            </Alert>
        );
    }
    const { competition } = query.data;

    return (
        <div className="mb-5">
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
                <div>
                    <h1 className="mb-1">Invitation</h1>
                    <div className="text-body-secondary">
                        <strong className="text-body">{competition.event_name}</strong>
                        <span className="mx-2">·</span>
                        <i className="bi bi-calendar-event" aria-hidden="true" /> {extractDay(competition.start)},{" "}
                        {extractTime(competition.start)}–{extractTime(competition.end)}
                        <span className="mx-2">·</span>
                        <i className="bi bi-geo-alt" aria-hidden="true" /> {competition.location}
                        {competition.info && (
                            <>
                                <span className="mx-2">·</span>
                                {competition.info}
                            </>
                        )}
                    </div>
                </div>
                <Link to={`/events/${competition.event}`} className="btn btn-outline-secondary">
                    <i className="bi bi-arrow-left" aria-hidden="true" /> Back to event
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
