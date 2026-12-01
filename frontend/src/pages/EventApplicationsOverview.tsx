import { usePkParam } from "../hooks/usePkParam";
import EventApplicationsOverview from "../features/Events/components/EventApplicationsOverview";
import NotFound from "../components/NotFound";

/** All details of an event with its applications, for observers and admins. */
function EventApplicationsOverviewPage() {
    const id = usePkParam();
    if (id === undefined) return <NotFound />;
    return <EventApplicationsOverview pk={id} />;
}

export default EventApplicationsOverviewPage;
