import { Alert, Container, Row } from "react-bootstrap";
import { type EventType } from "../../../lib/types";
import LoadingIndicator from "../../../components/LoadingIndicator";
import { filterWrapperText } from "../utils/Events";
import { useEventsQuery } from "../hooks/useEventsQueries";
import EventCard from "./EventCard";

function EventList({ searchTerm }: { searchTerm: string }) {
    const eventsQuery = useEventsQuery();
    if (eventsQuery.isPending) return <LoadingIndicator />;
    if (eventsQuery.isError) {
        return (
            <Alert variant="danger" className="mt-3">
                The events could not be loaded. Please reload the page.
            </Alert>
        );
    }
    const events: EventType[] = eventsQuery.data ?? [];
    const shown = events.filter(filterWrapperText(searchTerm));
    if (shown.length === 0) {
        const term = searchTerm.trim();
        return (
            <p className="mt-3 text-body-secondary" role="status">
                {term && events.length > 0 ? `No events match “${term}”.` : "There are no upcoming events."}
            </p>
        );
    }
    return (
        <Container className="px-0 mt-3">
            <Row xs={1} lg={2} className="g-3">
                {shown.map((event) => (
                    <EventCard event={event} key={event.id} />
                ))}
            </Row>
        </Container>
    );
}

export default EventList;
