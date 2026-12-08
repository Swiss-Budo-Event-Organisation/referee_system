import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "../../../lib/queryKeys";
import { REFETCH_ON_MOUNT } from "../../../lib/queryClient";
import { getDashboard } from "../utils/Dashboard";

/** The overview of the logged-in user, loaded again whenever it is shown: others change it. */
export function useDashboardQuery() {
    return useQuery({
        queryKey: queryKeys.dashboard(),
        queryFn: (obj) => getDashboard(obj.signal),
        ...REFETCH_ON_MOUNT,
    });
}
