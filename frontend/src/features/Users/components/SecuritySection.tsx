import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Button } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import SubmitButton from "../../../components/SubmitButton";
import { fieldErrors } from "../../Accounts/utils/Accounts";
import { describeFactors, ManagedUserType, removeSecondFactors, SecurityType, sendPasswordLink } from "../utils/Users";

const errorText = (error: unknown) => Object.values(fieldErrors(error)).flat().join(" ");

/**
 * Lets staff members reset another user's login security: remove their
 * second factors, for example after they lost their phone, and send them a
 * link to set a new password. Both take effect at once, apart from saving
 * the details above.
 */
function SecuritySection({ user, security }: { user: ManagedUserType; security: SecurityType }) {
    const { t } = useTranslation(["users", "common"]);
    const [confirming, setConfirming] = useState(false);
    // Asked inline, like the removal: the section sits in a dialog already.
    const [confirmingLink, setConfirmingLink] = useState(false);
    const queryClient = useQueryClient();
    const name = [user.first_name, user.last_name].filter(Boolean).join(" ") || user.username;
    const factors = describeFactors(security);
    const headingId = `security-${user.id}`;

    const remove = useMutation({
        mutationFn: () => removeSecondFactors(user.id),
        onSuccess: (data) => {
            setConfirming(false);
            queryClient.invalidateQueries({ queryKey: ["users", user.id, "manage"] });
            toast.success(data.detail);
        },
    });
    const link = useMutation({
        mutationFn: () => sendPasswordLink(user.id),
        onSuccess: (data) => {
            setConfirmingLink(false);
            toast.success(data.detail);
        },
        onError: () => setConfirmingLink(false),
    });

    return (
        <section aria-labelledby={headingId} className="mt-4 pt-3 border-top">
            <h3 id={headingId} className="h6">
                {t("common:nav.security")}
            </h3>
            <p className="small text-body-secondary">{t("security.intro")}</p>

            <p className="mb-2">
                {factors ? t("security.factors", { name, factors }) : t("security.noFactors", { name })}
            </p>
            {confirming ? (
                <Alert variant="warning">
                    <p>{t("security.removeConfirm", { name, factors })}</p>
                    <div className="d-flex flex-wrap gap-2">
                        <Button variant="secondary" size="sm" onClick={() => setConfirming(false)}>
                            {t("common:actions.cancel")}
                        </Button>
                        <SubmitButton
                            type="button"
                            variant="danger"
                            size="sm"
                            busy={remove.isPending}
                            busyLabel={t("security.removing")}
                            onClick={() => remove.mutate()}
                        >
                            {t("common:actions.remove")}
                        </SubmitButton>
                    </div>
                </Alert>
            ) : (
                <Button
                    variant="outline-danger"
                    size="sm"
                    disabled={!factors}
                    onClick={() => {
                        remove.reset();
                        setConfirming(true);
                    }}
                >
                    {t("security.remove")}
                </Button>
            )}
            {remove.isError && (
                <Alert variant="danger" className="mt-2" role="alert">
                    {errorText(remove.error)}
                </Alert>
            )}

            <p className="mt-3 mb-2 small text-body-secondary" id={`${headingId}-link-help`}>
                {t("security.linkHelp", { name })}
            </p>
            {confirmingLink ? (
                <Alert variant="info">
                    <p className="text-break">{t("security.linkConfirm", { name, email: user.email })}</p>
                    <div className="d-flex flex-wrap gap-2">
                        <Button variant="secondary" size="sm" onClick={() => setConfirmingLink(false)}>
                            {t("common:actions.cancel")}
                        </Button>
                        <SubmitButton
                            type="button"
                            variant="primary"
                            size="sm"
                            busy={link.isPending}
                            busyLabel={t("security.sending")}
                            onClick={() => link.mutate()}
                        >
                            {t("security.send")}
                        </SubmitButton>
                    </div>
                </Alert>
            ) : (
                <Button
                    variant="outline-primary"
                    size="sm"
                    disabled={!user.email}
                    aria-describedby={`${headingId}-link-help`}
                    onClick={() => {
                        link.reset();
                        setConfirmingLink(true);
                    }}
                >
                    {t("security.sendLink")}
                </Button>
            )}
            {!user.email && <p className="small text-body-secondary mt-1 mb-0">{t("security.noEmail", { name })}</p>}
            {link.isError && (
                <Alert variant="danger" className="mt-2" role="alert">
                    {errorText(link.error)}
                </Alert>
            )}
        </section>
    );
}

export default SecuritySection;
