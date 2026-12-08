import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { getSessions, UserSession } from "../../../lib/allauth";
import { ALWAYS_FRESH } from "../../../lib/queryClient";
import { queryKeys } from "../../../lib/queryKeys";

/** The sessions of the logged-in user: each browser or device logged in. */
export function useSessionsQuery() {
    return useQuery({
        queryKey: queryKeys.sessions(),
        queryFn: async (): Promise<UserSession[]> => {
            const res = await getSessions();
            if (res.status !== 200) throw new Error(`Sessions not loaded (${res.status})`);
            return res.data ?? [];
        },
        ...ALWAYS_FRESH,
        retry: false,
    });
}

/** Loads the sessions again, after some were ended. */
export function useReloadSessions() {
    const queryClient = useQueryClient();
    return useCallback(() => queryClient.invalidateQueries({ queryKey: queryKeys.sessions() }), [queryClient]);
}
