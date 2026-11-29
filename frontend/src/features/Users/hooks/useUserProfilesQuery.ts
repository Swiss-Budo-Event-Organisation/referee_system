import { useQuery } from "@tanstack/react-query";
import { getUserProfiles } from "../utils/Users";

/** All active users as other users see them. */
export function useUserProfilesQuery() {
    return useQuery({
        queryKey: ["profiles"],
        queryFn: (obj) => getUserProfiles(obj.signal),
        gcTime: 1000 * 60 * 30,
        staleTime: 1000 * 60 * 5,
    });
}
