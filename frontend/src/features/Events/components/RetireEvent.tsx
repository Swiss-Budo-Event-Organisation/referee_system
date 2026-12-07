import { Button } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { useConfirm } from "../../../hooks/useConfirm";
import { errorDetail } from "../../../lib/errors";
import { RetireAction, useRetireEventMutation } from "../hooks/useEventFormQueries";
import { EditableEventType, EventStatus } from "../utils/EventForm";

/** Archive or delete an event, after asking. Both only set its status; the data is kept. */
function RetireEvent({ event }: { event: EditableEventType }) {
    const { t } = useTranslation("events");
    const navigate = useNavigate();
    const { confirm, dialog } = useConfirm();
    const mutation = useRetireEventMutation(event.id, {
        onSuccess: (action) => {
            const done = action === "archive" ? "edit.manage.archived" : "edit.manage.deleted";
            toast.success(t(done, { name: event.name }));
            navigate("/events");
        },
        onError: (error) => toast.error(errorDetail(error) ?? t("edit.manage.failed")),
    });

    async function retire(action: RetireAction) {
        const ok = await confirm(
            action === "archive"
                ? {
                      title: t("edit.manage.archiveTitle", { name: event.name }),
                      body: t("edit.manage.archiveBody"),
                      confirmLabel: t("edit.manage.archive"),
                      variant: "warning",
                  }
                : {
                      title: t("edit.manage.deleteTitle", { name: event.name }),
                      body: t("edit.manage.deleteBody"),
                      confirmLabel: t("edit.manage.delete"),
                  },
        );
        if (ok) mutation.mutate(action);
    }

    return (
        <section className="border-top pt-4 mb-5">
            <h2 className="h4 mb-1">{t("edit.manage.heading")}</h2>
            <p className="text-body-secondary mb-3">{t("edit.manage.help")}</p>
            <div className="d-flex flex-wrap gap-2">
                {event.status !== EventStatus.ARCHIVED && (
                    <Button variant="outline-warning" onClick={() => retire("archive")} disabled={mutation.isPending}>
                        <i className="bi bi-archive" aria-hidden="true" /> {t("edit.manage.archive")}
                    </Button>
                )}
                <Button variant="outline-danger" onClick={() => retire("delete")} disabled={mutation.isPending}>
                    <i className="bi bi-trash" aria-hidden="true" /> {t("edit.manage.delete")}
                </Button>
            </div>
            {dialog}
        </section>
    );
}

export default RetireEvent;
