import { QueryClient } from "@tanstack/react-query";
import { updateUser, type AccountStateType } from "../../Accounts/utils/Accounts";
import { queryKeys } from "../../../lib/queryKeys";

type Profile = { account?: Partial<AccountStateType> } & Record<string, unknown>;

/**
 * Saves a setting of the interface, such as the language or the theme, on
 * the user's profile, so it follows them to other browsers. The cached
 * profile is updated first, so the hooks that apply the saved setting do
 * not switch back.
 */
export function saveAccountSetting(
    queryClient: QueryClient,
    pk: number,
    setting: Partial<Pick<AccountStateType, "language" | "theme">>,
) {
    queryClient.setQueryData<Profile>(queryKeys.fullProfile(pk), (profile) =>
        profile?.account ? { ...profile, account: { ...profile.account, ...setting } } : profile,
    );
    Promise.resolve(updateUser(pk, { account: setting })).catch(() =>
        queryClient.invalidateQueries({ queryKey: queryKeys.fullProfile(pk) }),
    );
}
