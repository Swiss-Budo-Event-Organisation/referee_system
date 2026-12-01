import { Alert } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { isAxiosError } from "axios";
import LoadError from "../components/LoadError";
import LoadingIndicator from "../components/LoadingIndicator";
import EventApplications from "../features/Events/components/EventApplications";
import EventForm from "../features/Events/components/EventForm";
import { useEditableEventQuery } from "../features/Events/hooks/useEventFormQueries";
import NotFound from "../components/NotFound";

function EventEditor({ pk }: { pk: number }) {
    const { t } = useTranslation(["common", "events"]);
    const query = useEditableEventQuery(pk);
    if (query.isLoading) return <LoadingIndicator />;
    if (query.isError || !query.data) {
        const status = isAxiosError(query.error) ? query.error.response?.status : undefined;
        if (status === 404) return <NotFound />;
        return (
            <>
                <h1>{t("titles.editEvent")}</h1>
                {status === 403 ? (
                    <Alert variant="warning">{t("events:edit.forbidden")}</Alert>
                ) : (
                    <LoadError message={t("events:edit.loadError")} onRetry={() => query.refetch()} />
                )}
            </>
        );
    }
    return (
        <>
            <EventForm event={query.data} />
            {/* Not part of the form above: its Save buttons don't apply here. */}
            <section className="border-top pt-4 mb-5">
                <h2 className="h4 mb-1">{t("events:edit.applications")}</h2>
                <p className="text-body-secondary mb-3">
                    <i className="bi bi-info-circle" aria-hidden="true" /> {t("events:edit.savedImmediately")}
                </p>
                <EventApplications eventId={pk} competitions={query.data.competitions} />
            </section>
        </>
    );
}

function EventEdit() {
    const { pk } = useParams();
    const id = Number(pk);
    if (!pk || !Number.isInteger(id)) return <NotFound />;
    // A new key resets the form when switching to another event.
    return <EventEditor key={id} pk={id} />;
}

export default EventEdit;
