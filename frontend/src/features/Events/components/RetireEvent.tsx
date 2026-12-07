import { Alert, Button } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { errorDetail } from "../../../lib/errors";
import { useEventAction } from "../hooks/useEventAction";
import { EditableEventType, EventStatus } from "../utils/EventForm";

/** Archive or delete an event, after asking. Both only set its status; the data is kept. */
function RetireEvent({ event }: { event: EditableEventType }) {
    const { t } = useTranslation("events");
    const navigate = useNavigate();
    const { run, dialog, busy } = useEventAction({
        onDone: () => navigate("/events"),
        onError: (error) => toast.error(errorDetail(error) ?? t("edit.manage.failed")),
    });
    return (
        <section className="border-top pt-4 mb-5">
            <h2 className="h4 mb-1">{t("edit.manage.heading")}</h2>
            <p className="text-body-secondary mb-3">{t("edit.manage.help")}</p>
            <div className="d-flex flex-wrap gap-2">
                <Button variant="outline-warning" onClick={() => run(event, "archive")} disabled={busy}>
                    <i className="bi bi-archive" aria-hidden="true" /> {t("edit.manage.archive")}
                </Button>
                <Button variant="outline-danger" onClick={() => run(event, "delete")} disabled={busy}>
                    <i className="bi bi-trash" aria-hidden="true" /> {t("edit.manage.delete")}
                </Button>
            </div>
            {dialog}
        </section>
    );
}

/** In place of the edit form of an archived event: it must be reactivated before it can be changed. */
export function ArchivedEvent({ event }: { event: EditableEventType }) {
    const { t } = useTranslation("events");
    const { run, dialog, busy } = useEventAction({
        onError: (error) => toast.error(errorDetail(error) ?? t("edit.manage.failed")),
    });
    if (event.status !== EventStatus.ARCHIVED) return null;
    return (
        <>
            <h1 className="mb-4">{t("form.editTitle", { name: event.name })}</h1>
            <Alert variant="secondary">
                <i className="bi bi-archive me-2" aria-hidden="true" />
                {t("edit.archived")}
                <div className="mt-2">
                    <Button variant="primary" onClick={() => run(event, "reactivate")} disabled={busy}>
                        <i className="bi bi-arrow-counterclockwise" aria-hidden="true" /> {t("edit.manage.reactivate")}
                    </Button>
                </div>
            </Alert>
            {dialog}
        </>
    );
}

export default RetireEvent;
