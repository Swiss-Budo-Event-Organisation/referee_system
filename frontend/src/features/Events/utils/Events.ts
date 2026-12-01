import { type EventType } from "../../../lib/types";
import { getRequest } from "../../../lib/api";
import { formattedDateRange } from "../../../lib/helper";

function includes(text: string, fields: string[]) {
    const lowerCaseText = text.toLowerCase();
    for (let i = 0; i < fields.length; i++) {
        if (fields[i].toLowerCase().includes(lowerCaseText)) return true;
    }
    return false;
}
export function filterWrapperText(text: string) {
    if (text.length == 0) return () => true;
    return (event: EventType) => {
        return includes(text, [
            // search in the following fields
            event.name,
            event.info,
            formattedDateRange(event.start, event.end),
            event.location.name,
        ]);
    };
}

export async function getEvents(signal: AbortSignal): Promise<EventType[]> {
    return getRequest("/api/events/future/", signal);
}

export async function getEvent(pk: number, signal: AbortSignal): Promise<EventType> {
    return getRequest(`/api/events/${pk}/`, signal);
}
