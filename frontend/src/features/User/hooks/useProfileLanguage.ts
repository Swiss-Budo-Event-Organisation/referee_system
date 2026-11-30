import { QueryClient, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { changeLanguage, currentLanguage, LANGUAGES, type Language } from "../../../i18n";
import { getUser } from "../../../lib/auth";
import { updateUser } from "../../Accounts/utils/Accounts";
import { useProfileQuery } from "./useUserQueries";

function isLanguage(value: unknown): value is Language {
    return (LANGUAGES as readonly unknown[]).includes(value);
}

type Profile = { account?: { language?: string } } & Record<string, unknown>;

/**
 * Saves the language on the user's profile, so it follows them to other
 * browsers and the backend writes their e-mails in it. The cached profile
 * is updated first, so useProfileLanguage does not switch back.
 */
function saveLanguage(queryClient: QueryClient, pk: number, language: Language) {
    queryClient.setQueryData<Profile>(["profile", pk], (profile) =>
        profile?.account ? { ...profile, account: { ...profile.account, language } } : profile,
    );
    Promise.resolve(updateUser(pk, { account: { language } })).catch(() =>
        queryClient.invalidateQueries({ queryKey: ["profile", pk] }),
    );
}

/**
 * Keeps the language shown and the logged-in user's profile in step: a
 * language saved on the profile is shown (and remembered in this browser),
 * and a profile without one gets the language shown.
 */
export function useProfileLanguage(pk: number) {
    const queryClient = useQueryClient();
    const saved = useProfileQuery(pk).data?.account?.language;
    useEffect(() => {
        if (saved === undefined) return;
        if (isLanguage(saved)) {
            if (saved !== currentLanguage()) changeLanguage(saved);
        } else {
            saveLanguage(queryClient, pk, currentLanguage());
        }
    }, [pk, saved, queryClient]);
}

/** Shows the interface in the language and, when logged in, saves it on the profile. */
export function useChangeLanguage() {
    const queryClient = useQueryClient();
    return useCallback(
        (language: Language) => {
            changeLanguage(language);
            const pk = getUser();
            if (pk !== undefined) saveLanguage(queryClient, pk, language);
        },
        [queryClient],
    );
}
