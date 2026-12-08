import { useState } from "react";
import { Badge, Button, Form, InputGroup } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { RefereeOptionType } from "../../../../lib/types";
import { addCopyEmail, InvitationForm } from "../../utils/Invitation";
import SearchSelect from "../../../../components/SearchSelect";

type RecipientsProps = {
    form: InvitationForm;
    setForm: (form: InvitationForm) => void;
    referees: RefereeOptionType[];
    disabled: boolean;
};

/** Users and e-mail addresses that get a copy of the e-mail. */
function FurtherRecipients({ form, setForm, referees, disabled }: RecipientsProps) {
    const { t } = useTranslation(["invitations", "common", "grades"]);
    const [user, setUser] = useState<number | null>(null);
    const [email, setEmail] = useState("");
    const [emailError, setEmailError] = useState<string | null>(null);
    const users = new Map(referees.filter((r) => r.user !== undefined).map((r) => [r.user as number, r.name]));
    const options = [...users].filter(([id]) => !form.copyUsers.includes(id));

    function addUser() {
        if (user === null) return;
        setForm({ ...form, copyUsers: [...form.copyUsers, user] });
        setUser(null);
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
            <div className="d-flex gap-2 mb-2">
                <SearchSelect
                    id="copy-user"
                    size="sm"
                    aria-label={t("recipients.addUserLabel")}
                    placeholder={t("recipients.chooseUser")}
                    options={options.map(([id, name]) => ({ value: id, label: name }))}
                    value={user}
                    onChange={setUser}
                    disabled={disabled}
                />
                <Button
                    variant="outline-primary"
                    size="sm"
                    className="text-nowrap"
                    onClick={addUser}
                    disabled={disabled || user === null}
                >
                    {t("recipients.addUser")}
                </Button>
            </div>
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

export default FurtherRecipients;
