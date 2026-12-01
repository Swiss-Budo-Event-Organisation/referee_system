import { useParams } from "react-router-dom";
import NotFound from "../components/NotFound";
import EventDetail from "../features/Events/components/EventDetail";

function EventPage() {
    const { pk } = useParams();
    if (pk === undefined || Number.isNaN(parseInt(pk))) {
        return <NotFound />;
    }

    return (
        <>
            <EventDetail pk={parseInt(pk)} />
        </>
    );
}

export default EventPage;
