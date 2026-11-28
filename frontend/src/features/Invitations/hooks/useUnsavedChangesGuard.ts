import { useEffect, useRef } from "react";
import { useBlocker } from "react-router-dom";
import { ConfirmOptions } from "../../../components/ConfirmModal";

/**
 * Asks before leaving a form with unsaved changes: within the app with the
 * given confirm dialog, and before closing or reloading the tab with the
 * browser's own question. Needs a data router (createBrowserRouter).
 */
export function useUnsavedChangesGuard(dirty: boolean, confirm: (options: ConfirmOptions) => Promise<boolean>) {
    const blocker = useBlocker(
        ({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname,
    );
    // The blocker changes with every render; only a new block asks again.
    const current = useRef(blocker);
    useEffect(() => {
        current.current = blocker;
    });

    useEffect(() => {
        if (blocker.state !== "blocked") return;
        let active = true;
        confirm({
            title: "Leave without saving?",
            body: "Your changes are not saved yet and will be lost.",
            confirmLabel: "Discard changes",
        }).then((leave) => {
            if (!active || current.current.state !== "blocked") return;
            if (leave) current.current.proceed();
            else current.current.reset();
        });
        return () => {
            active = false;
        };
    }, [blocker.state, confirm]);

    useEffect(() => {
        if (!dirty) return;
        function warn(event: BeforeUnloadEvent) {
            event.preventDefault();
            // Older browsers ask only when a return value is set.
            event.returnValue = "";
        }
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);
}
