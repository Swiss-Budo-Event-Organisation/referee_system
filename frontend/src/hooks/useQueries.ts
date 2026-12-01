import { useQuery } from "@tanstack/react-query";
import { getAddress, getLicenses, getReferees } from "../lib/requests";

/** Every referee, to pick them in a form. */
export function useRefereesQuery(enabled: boolean = true) {
    return useQuery({
        queryKey: ["referees"],
        queryFn: (obj) => getReferees(obj.signal),
        enabled,
        staleTime: 1000 * 60 * 10,
        gcTime: 1000 * 60 * 30,
    });
}

export function useLicenseQuery() {
    return useQuery({
        queryKey: ["licenses"],
        queryFn: (obj) => getLicenses(obj.signal),
        gcTime: 1000 * 60 * 30,
        staleTime: 1000 * 60 * 10,
    });
}

export function useAddressQuery(pk: number, enabled: boolean = true) {
    return useQuery({
        queryKey: ["address", pk],
        queryFn: (obj) => getAddress(pk, obj.signal),
        enabled: enabled,
        gcTime: 1000 * 60 * 30,
        staleTime: 1000 * 60 * 10,
    });
}
