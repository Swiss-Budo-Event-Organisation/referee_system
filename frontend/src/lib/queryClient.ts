import { QueryClient } from "@tanstack/react-query";

const MINUTE = 1000 * 60;

/**
 * How long loaded data counts as fresh, and how long it is kept once no
 * page shows it. Most data, such as the events and the lookups of the
 * forms, changes rarely.
 */
export const QUERY_DEFAULTS = { staleTime: 10 * MINUTE, gcTime: 30 * MINUTE };

/** react-query's own defaults: loaded again whenever a page shows it, e.g. lists others change. */
export const REFETCH_ON_MOUNT = { staleTime: 0, gcTime: 5 * MINUTE };

/** Loaded again whenever shown, and forgotten at once: forms start from what is saved now. */
export const ALWAYS_FRESH = { staleTime: 0, gcTime: 0 };

/** Changes now and then, such as the user's own applications. */
export const SHORT_LIVED = { staleTime: 2 * MINUTE, gcTime: 10 * MINUTE };

export function createQueryClient() {
    return new QueryClient({ defaultOptions: { queries: { ...QUERY_DEFAULTS } } });
}
