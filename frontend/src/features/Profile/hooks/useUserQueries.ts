import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { queryKeys } from "../../../lib/queryKeys";
import { REFETCH_ON_MOUNT, SHORT_LIVED } from "../../../lib/queryClient";
import { getApplications, getExaminations, getProfile, getReceivedInvitation, HistoricSearchType } from "../utils/User";

export function useProfileQuery(pk: number) {
    return useQuery({
        queryKey: queryKeys.fullProfile(pk),
        queryFn: (obj) => getProfile(pk, obj.signal),
    });
}
/**
 * The user's own applications, loaded a page at a time, the latest
 * competition first. With criteria, those the server finds for them, and
 * nothing is loaded while they are null.
 */
export function useApplicationQuery(user: number, criteria?: HistoricSearchType | null) {
    return useInfiniteQuery({
        queryKey: queryKeys.ownApplications(user, criteria),
        queryFn: (obj) => getApplications(obj.pageParam, obj.signal, criteria ?? undefined),
        enabled: criteria !== null,
        // Invalid criteria are not retried.
        retry: criteria ? false : 3,
        initialPageParam: 1,
        getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
        ...SHORT_LIVED,
    });
}
export function useExaminationQuery(user: number) {
    return useQuery({
        queryKey: queryKeys.ownExaminations(user),
        queryFn: (obj) => getExaminations(obj.signal),
    });
}

/** The invitation of one of the user's applications, loaded once it is shown. */
export function useReceivedInvitationQuery(application: number, enabled: boolean) {
    return useQuery({
        queryKey: queryKeys.receivedInvitation(application),
        queryFn: (obj) => getReceivedInvitation(application, obj.signal),
        enabled,
        staleTime: SHORT_LIVED.staleTime,
        gcTime: REFETCH_ON_MOUNT.gcTime,
    });
}
