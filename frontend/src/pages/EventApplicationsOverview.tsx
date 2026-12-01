import { useParams } from "react-router-dom";
import EventApplicationsOverview from "../features/Events/components/EventApplicationsOverview";
import NotFound from "../components/NotFound";

/** All details of an event with its applications, for observers and admins. */
function EventApplicationsOverviewPage() {
    const { pk } = useParams();
    const id = Number(pk);
    if (!pk || !Number.isInteger(id)) return <NotFound />;
    return <EventApplicationsOverview pk={id} />;
}

export default EventApplicationsOverviewPage;
