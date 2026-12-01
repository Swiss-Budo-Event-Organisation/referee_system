import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { Authenticator, getAuthenticators } from "../../../lib/allauth";
import { ALWAYS_FRESH } from "../../../lib/queryClient";
import { queryKeys } from "../../../lib/queryKeys";

/** The second factors of the logged-in user: authenticator app, security keys and recovery codes. */
export function useAuthenticatorsQuery() {
    return useQuery({
        queryKey: queryKeys.authenticators(),
        queryFn: async (): Promise<Authenticator[]> => {
            const res = await getAuthenticators();
            if (res.status !== 200) throw new Error(`Authenticators not loaded (${res.status})`);
            return res.data ?? [];
        },
        // Loaded whenever the page opens; a failure is shown at once.
        ...ALWAYS_FRESH,
        retry: false,
    });
}

/** Loads the second factors again, after one was added, changed or removed. */
export function useReloadAuthenticators() {
    const queryClient = useQueryClient();
    return useCallback(() => queryClient.invalidateQueries({ queryKey: queryKeys.authenticators() }), [queryClient]);
}
