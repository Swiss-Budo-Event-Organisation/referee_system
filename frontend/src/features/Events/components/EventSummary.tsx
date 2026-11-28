import { LocationAddress } from "../../../components/Location";
import { formattedDateRange } from "../../../lib/helper";
import { EventType } from "../../../lib/types";

/** When and where an event takes place, and its information; shown under its name. */
function EventSummary({ event }: { event: EventType }) {
    return (
        <>
            <div className="text-body-secondary">
                <i className="bi bi-calendar-event" aria-hidden="true" /> {formattedDateRange(event.start, event.end)}
                <span className="mx-2" aria-hidden="true">
                    ·
                </span>
                <i className="bi bi-geo-alt" aria-hidden="true" />{" "}
                <LocationAddress location={event.location}>, </LocationAddress>
            </div>
            {event.info && <p className="mt-2 mb-0">{event.info}</p>}
        </>
    );
}

export default EventSummary;
