import { Alert } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import LoadingIndicator from "../components/LoadingIndicator";
import EventSearchView from "../features/Events/components/EventSearch";
import { useHasPermission } from "../hooks/usePermissions";

/** The search of all events, whatever their status, for those who may delete events. */
function EventSearch() {
    const { t } = useTranslation(["common", "events"]);
    const allowed = useHasPermission("competition.delete_event");
    if (allowed === undefined) return <LoadingIndicator />;
    return (
        <>
            <h1 className="mb-4">{t("titles.eventSearch")}</h1>
            {allowed ? <EventSearchView /> : <Alert variant="warning">{t("events:search.forbidden")}</Alert>}
        </>
    );
}

export default EventSearch;
