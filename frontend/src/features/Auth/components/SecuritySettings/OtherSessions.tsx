import { useState } from "react";
import { Card } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import SubmitButton from "../../../../components/SubmitButton";
import { endOtherSessions, errorMessage } from "../../../../lib/allauth";
import { Confirm } from "./shared";

/** Logs the user out everywhere but on this device, which gets new tokens. */
function OtherSessions({ confirm }: { confirm: Confirm }) {
    const { t } = useTranslation(["auth", "common"]);
    const [busy, setBusy] = useState(false);

    async function logOut() {
        if (
            !(await confirm({
                title: t("security.sessions.confirmTitle"),
                body: t("security.sessions.confirmBody"),
                confirmLabel: t("security.sessions.logOut"),
            }))
        )
            return;
        setBusy(true);
        try {
            const res = await endOtherSessions();
            if (res.status === 200) toast.success(t("security.sessions.done"));
            else toast.error(errorMessage(res, t("security.sessions.failed")));
        } catch {
            toast.error(t("security.sessions.failed"));
        } finally {
            setBusy(false);
        }
    }

    return (
        <Card className="mb-4">
            <Card.Header as="h2" className="h5">
                {t("security.sessions.title")}
            </Card.Header>
            <Card.Body>
                <p>{t("security.sessions.intro")}</p>
                <SubmitButton
                    type="button"
                    variant="outline-danger"
                    busy={busy}
                    busyLabel={t("security.sessions.loggingOut")}
                    onClick={logOut}
                >
                    {t("security.sessions.logOut")}
                </SubmitButton>
            </Card.Body>
        </Card>
    );
}

export default OtherSessions;
