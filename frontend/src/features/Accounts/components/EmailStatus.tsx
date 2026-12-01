import { useMutation } from "@tanstack/react-query";
import { Badge } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import SubmitButton from "../../../components/SubmitButton";
import { sendConfirmation } from "../utils/Accounts";
import { fieldErrors } from "../../../lib/errors";

/**
 * The user's e-mail address, whether it is confirmed, and a way to confirm
 * it; and the new address waiting for confirmation, if any.
 */
function EmailStatus({ email, confirmed, pending }: { email: string; confirmed: boolean; pending?: string }) {
    const { t } = useTranslation(["accounts", "common"]);
    const mutation = useMutation({
        mutationFn: sendConfirmation,
        onSuccess: (res) => toast.success(res.data?.detail ?? t("emailStatus.sent")),
        onError: (error) =>
            Object.values(fieldErrors(error))
                .flat()
                .forEach((m) => toast.error(m)),
    });
    if (!email) return <span className="text-body-secondary">{t("common:notGiven")}</span>;
    const status = (
        <span className="d-inline-flex flex-wrap align-items-center column-gap-2 row-gap-1">
            <span className="text-break">{email}</span>
            {confirmed ? (
                <Badge bg="success">
                    <i className="bi bi-check-circle" aria-hidden="true" /> {t("emailStatus.confirmed")}
                </Badge>
            ) : (
                <Badge bg="warning" text="dark">
                    <i className="bi bi-exclamation-triangle" aria-hidden="true" /> {t("emailStatus.notConfirmed")}
                </Badge>
            )}
            {!confirmed && (
                <SubmitButton
                    type="button"
                    variant="outline-primary"
                    size="sm"
                    busy={mutation.isPending}
                    busyLabel={t("emailStatus.sending")}
                    onClick={() => mutation.mutate()}
                >
                    <i className="bi bi-envelope me-1" aria-hidden="true" /> {t("emailStatus.send")}
                </SubmitButton>
            )}
        </span>
    );
    if (!pending) return status;
    return (
        <>
            {status}
            <span className="d-block small text-body-secondary mt-1 text-break">
                {t("emailStatus.pending", { email: pending })}
            </span>
        </>
    );
}

export default EmailStatus;
