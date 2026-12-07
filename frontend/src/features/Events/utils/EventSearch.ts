import i18n from "../../../i18n";
import { getRequest } from "../../../lib/api";
import { LocationType } from "../../../lib/types";
import { EventStatus, EventStatusValue, STATUS_NAMES } from "./EventForm";

/** An event found by the search, with what the user may do with it. */
export type FoundEventType = {
    id: number;
    name: string;
    location: LocationType;
    start: string;
    end: string | null;
    status: EventStatusValue;
    categories: string[];
    can_edit: boolean;
    can_delete: boolean;
};

/**
 * The criteria of the search, all optional: the event takes place between
 * the dates (YYYY-MM-DD, both included), at a location matching `location`,
 * has one of the statuses and a competition in one of the categories.
 */
export type EventSearchType = {
    start_after: string;
    start_before: string;
    location: string;
    status: number[];
    category: number[];
};

export const NO_CRITERIA: EventSearchType = {
    start_after: "",
    start_before: "",
    location: "",
    status: [],
    category: [],
};

/** How each status is shown: colour, icon and name, see the status colours of DESIGN.md. */
export const EVENT_STATUS: Record<EventStatusValue, { variant: string; icon: string }> = {
    [EventStatus.ACTIVE]: { variant: "success", icon: "bi-check-circle-fill" },
    [EventStatus.PREVIEW]: { variant: "info", icon: "bi-eye" },
    [EventStatus.HIDDEN]: { variant: "secondary", icon: "bi-eye-slash" },
    [EventStatus.ARCHIVED]: { variant: "secondary", icon: "bi-archive" },
    [EventStatus.DELETED]: { variant: "danger", icon: "bi-trash" },
};

export function eventStatusLabel(status: EventStatusValue): string {
    return i18n.t(`events:eventStatus.${STATUS_NAMES[status]}`);
}

/** The statuses in the order of the filter. */
export const ALL_STATUSES: EventStatusValue[] = [
    EventStatus.ACTIVE,
    EventStatus.PREVIEW,
    EventStatus.HIDDEN,
    EventStatus.ARCHIVED,
    EventStatus.DELETED,
];

/** The query string of the search; criteria left empty are left out. */
export function eventSearchQuery(criteria: EventSearchType): string {
    const params = new URLSearchParams();
    if (criteria.start_after) params.append("start_after", criteria.start_after);
    if (criteria.start_before) params.append("start_before", criteria.start_before);
    if (criteria.location.trim()) params.append("location", criteria.location.trim());
    criteria.status.forEach((status) => params.append("status", String(status)));
    criteria.category.forEach((category) => params.append("category", String(category)));
    const query = params.toString();
    return query ? `?${query}` : "";
}

export async function searchEvents(criteria: EventSearchType, signal: AbortSignal): Promise<FoundEventType[]> {
    return getRequest(`/api/events/search/${eventSearchQuery(criteria)}`, signal);
}
