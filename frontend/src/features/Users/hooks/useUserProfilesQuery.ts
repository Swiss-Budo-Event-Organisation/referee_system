import { useQuery } from "@tanstack/react-query";
import { getManagedUser, getUserProfiles } from "../utils/Users";

/** All active users as other users see them. */
export function useUserProfilesQuery() {
    return useQuery({
        queryKey: ["profiles"],
        queryFn: (obj) => getUserProfiles(obj.signal),
        gcTime: 1000 * 60 * 30,
        staleTime: 1000 * 60 * 5,
    });
}

/** The editable details of a user, loaded when the edit modal opens. */
export function useManagedUserQuery(pk: number, enabled: boolean) {
    return useQuery({
        queryKey: ["users", pk, "manage"],
        queryFn: (obj) => getManagedUser(pk, obj.signal),
        enabled,
        // Always the latest details when the modal opens.
        staleTime: 0,
        gcTime: 0,
    });
}
