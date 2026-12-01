import { Alert } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import LoadingIndicator from "../components/LoadingIndicator";
import EventForm from "../features/Events/components/EventForm";
import { useHasPermission } from "../features/Profile/hooks/useUserQueries";

function EventCreate() {
    const { t } = useTranslation(["common", "events"]);
    const allowed = useHasPermission("competition.add_event");
    if (allowed === undefined) return <LoadingIndicator />;
    if (!allowed) {
        return (
            <>
                <h1>{t("titles.newEvent")}</h1>
                <Alert variant="warning">{t("events:create.forbidden")}</Alert>
            </>
        );
    }
    return <EventForm />;
}

export default EventCreate;
