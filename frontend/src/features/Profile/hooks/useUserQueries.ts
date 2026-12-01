import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { getApplications, getExaminations, getProfile, getReceivedInvitation, HistoricSearchType } from "../utils/User";

export function useProfileQuery(pk: number) {
    return useQuery({
        queryKey: ["profile", pk],
        queryFn: (obj) => getProfile(pk, obj.signal),
        gcTime: 1000 * 60 * 30,
        staleTime: 1000 * 60 * 10,
    });
}
/**
 * The user's own applications, loaded a page at a time, the latest
 * competition first. With criteria, those the server finds for them, and
 * nothing is loaded while they are null.
 */
export function useApplicationQuery(user: number, criteria?: HistoricSearchType | null) {
    return useInfiniteQuery({
        queryKey: criteria === undefined ? ["registrations", "user", user] : ["registrations", "user", user, criteria],
        queryFn: (obj) => getApplications(obj.pageParam, obj.signal, criteria ?? undefined),
        enabled: criteria !== null,
        // Invalid criteria are not retried.
        retry: criteria ? false : 3,
        initialPageParam: 1,
        getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
        gcTime: 1000 * 60 * 10,
        staleTime: 1000 * 60 * 2,
    });
}
export function useExaminationQuery(user: number) {
    return useQuery({
        queryKey: ["examination", "user", user],
        queryFn: (obj) => getExaminations(obj.signal),
        gcTime: 1000 * 60 * 30,
        staleTime: 1000 * 60 * 10,
    });
}

/** The invitation of one of the user's applications, loaded once it is shown. */
export function useReceivedInvitationQuery(application: number, enabled: boolean) {
    return useQuery({
        queryKey: ["application", application, "invitation"],
        queryFn: (obj) => getReceivedInvitation(application, obj.signal),
        enabled,
        staleTime: 1000 * 60 * 2,
    });
}
