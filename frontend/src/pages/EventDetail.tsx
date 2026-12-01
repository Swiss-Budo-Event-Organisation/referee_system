import NotFound from "../components/NotFound";
import { usePkParam } from "../hooks/usePkParam";
import EventDetail from "../features/Events/components/EventDetail";

function EventPage() {
    const id = usePkParam();
    if (id === undefined) return <NotFound />;
    return <EventDetail pk={id} />;
}

export default EventPage;
