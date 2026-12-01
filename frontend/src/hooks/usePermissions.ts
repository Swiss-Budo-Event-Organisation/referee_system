import { useQuery } from "@tanstack/react-query";
import { getUser } from "../lib/auth";
import { queryKeys } from "../lib/queryKeys";
import { getProfile, type ProfileType } from "../features/Profile/utils/User";

/** What the permission checks read of a profile. */
type CurrentUser = Partial<Pick<ProfileType, "permissions" | "is_staff">>;

/**
 * A fact about the logged-in user, false without one and undefined while
 * the user is being loaded.
 */
function useCurrentUser(read: (user: CurrentUser) => boolean): boolean | undefined {
    const id = getUser();
    const query = useQuery({
        queryKey: queryKeys.fullProfile(id),
        queryFn: (obj) => getProfile(id as number, obj.signal),
        enabled: id !== undefined,
    });
    if (id === undefined || query.isError) return false;
    if (query.data === undefined) return undefined;
    return read(query.data);
}

/** Whether the logged-in user has a model permission such as "competition.add_event". */
export function useHasPermission(permission: string): boolean | undefined {
    return useCurrentUser((user) => (user.permissions ?? []).includes(permission));
}

/** Whether the logged-in user is a staff member. */
export function useIsStaff(): boolean | undefined {
    return useCurrentUser((user) => Boolean(user.is_staff));
}

export const APPROVE_ACCOUNTS = "accounts.approve_account";
export const VIEW_ACCOUNTS = "accounts.view_account";

/** Whether the user may approve accounts, which includes seeing those awaiting approval. */
export function canApproveAccounts(user: CurrentUser): boolean {
    return (user.permissions ?? []).includes(APPROVE_ACCOUNTS);
}

/** Whether the user may see the accounts awaiting approval. */
export function canViewPendingAccounts(user: CurrentUser): boolean {
    return canApproveAccounts(user) || (user.permissions ?? []).includes(VIEW_ACCOUNTS);
}

export function useCanApproveAccounts(): boolean | undefined {
    return useCurrentUser(canApproveAccounts);
}

export function useCanViewPendingAccounts(): boolean | undefined {
    return useCurrentUser(canViewPendingAccounts);
}
