import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useContext, useEffect } from "react";
import { UserContext } from "../../../layouts/UserContext";
import { getUser } from "../../../lib/auth";
import type { ThemeLiteral } from "../../../lib/types";
import { saveAccountSetting } from "./saveAccountSetting";
import { useProfileQuery } from "./useUserQueries";

function isTheme(value: unknown): value is ThemeLiteral {
    return value === "light" || value === "dark";
}

/**
 * Keeps the theme shown and the logged-in user's profile in step: a theme
 * saved on the profile is shown (and remembered in this browser), and a
 * profile without one gets the theme shown.
 */
export function useProfileTheme(pk: number) {
    const queryClient = useQueryClient();
    const { theme, setTheme } = useContext(UserContext);
    const saved = useProfileQuery(pk).data?.account?.theme;
    useEffect(() => {
        if (saved === undefined) return;
        if (isTheme(saved)) {
            if (saved !== theme) setTheme(saved);
        } else {
            saveAccountSetting(queryClient, pk, { theme });
        }
        // Only when the saved theme changes: a theme picked here is saved by useChangeTheme.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pk, saved, queryClient]);
}

/** Shows the interface in the theme and, when logged in, saves it on the profile. */
export function useChangeTheme() {
    const queryClient = useQueryClient();
    const { setTheme } = useContext(UserContext);
    return useCallback(
        (theme: ThemeLiteral) => {
            setTheme(theme);
            const pk = getUser();
            if (pk !== undefined) saveAccountSetting(queryClient, pk, { theme });
        },
        [queryClient, setTheme],
    );
}
