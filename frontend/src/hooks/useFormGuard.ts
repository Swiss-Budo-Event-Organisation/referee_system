import { useCallback, useEffect, useState } from "react";
import { FormPurpose, getFormToken } from "../lib/guard";

/**
 * The form token of a guarded form (see lib/guard), fetched when the form
 * opens. reload fetches a new one, e.g. after the old one expired.
 */
export function useFormGuard(purpose: FormPurpose) {
    const [token, setToken] = useState<string | null>(null);

    const reload = useCallback(() => {
        let active = true;
        getFormToken(purpose)
            .then((value) => active && setToken(value))
            .catch(() => {
                /* Cancelled by a newer request for the same token. */
            });
        return () => {
            active = false;
        };
    }, [purpose]);

    useEffect(() => reload(), [reload]);

    return { token, reload };
}
