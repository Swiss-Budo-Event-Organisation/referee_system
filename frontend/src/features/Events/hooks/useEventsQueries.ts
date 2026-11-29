import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { getEvent, getEvents } from "../utils/Events";
import { getPastEvents, NO_FILTER, PastEventsFilterType, PastEventsTab } from "../utils/PastEvents";

/**
 * The past events of a tab matching the search and filter, loaded a page
 * at a time, the latest first. Nothing is loaded unless enabled.
 */
export function usePastEventsQuery(
    tab: PastEventsTab,
    search: string = "",
    filter: PastEventsFilterType = NO_FILTER,
    enabled: boolean = true,
) {
    return useInfiniteQuery({
        queryKey: ["events", "past", tab, search.trim(), filter],
        queryFn: (obj) => getPastEvents(obj.pageParam, obj.signal, tab, search, filter),
        enabled,
        // Invalid criteria and missing permissions are not retried.
        retry: false,
        initialPageParam: 1,
        getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
        staleTime: 1000 * 60 * 2,
        gcTime: 1000 * 60 * 10,
    });
}

export function useEventsQuery() {
    return useQuery({
        queryKey: ["events"],
        queryFn: (obj) => {
            return getEvents(obj.signal);
        },
        staleTime: 1000 * 60 * 10,
        gcTime: 1000 * 60 * 60,
    });
}

export function useEventQuery(pk: number) {
    return useQuery({
        queryKey: ["event", pk],
        queryFn: (obj) => getEvent(pk, obj.signal),
        staleTime: 1000 * 60 * 10,
        gcTime: 1000 * 60 * 60,
    });
}
