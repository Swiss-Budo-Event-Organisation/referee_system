import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import i18n from "../i18n";

/**
 * Loads the shown data again when the language changes. The server writes
 * texts such as the labels of roles and statuses in the language of the
 * request, so data loaded before would stay in the old language.
 */
export function useRefetchOnLanguageChange() {
    const queryClient = useQueryClient();
    useEffect(() => {
        const refetch = () => {
            void queryClient.invalidateQueries();
        };
        i18n.on("languageChanged", refetch);
        return () => i18n.off("languageChanged", refetch);
    }, [queryClient]);
}
