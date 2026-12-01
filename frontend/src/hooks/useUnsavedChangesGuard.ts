import { useCallback, useEffect, useRef } from "react";
import { useBlocker } from "react-router-dom";
import i18n from "../i18n";
import { ConfirmOptions } from "../components/ConfirmModal";
import { Choice } from "./useConfirm";

/**
 * Offers to save before leaving: `label` names the button for the page
 * the user is going to, `save` saves and tells whether it worked.
 */
export type SaveBeforeLeaving = {
    choose: (options: ConfirmOptions) => Promise<Choice>;
    label: (pathname: string) => string;
    save: () => Promise<boolean>;
};

/**
 * Asks before leaving a form with unsaved changes: within the app with the
 * given confirm dialog, and before closing or reloading the tab with the
 * browser's own question. With `saveFirst` the dialog also offers to save
 * and then go on; `texts` replaces the dialog's title and body. Needs a
 * data router (createBrowserRouter).
 *
 * Returns allowLeaving, which lets the next navigation pass without
 * asking, e.g. to the page shown after saving.
 */
export function useUnsavedChangesGuard(
    dirty: boolean,
    confirm: (options: ConfirmOptions) => Promise<boolean>,
    saveFirst?: SaveBeforeLeaving,
    texts?: { title: string; body: string },
) {
    const allowed = useRef(false);
    const blocker = useBlocker(
        ({ currentLocation, nextLocation }) =>
            dirty && !allowed.current && currentLocation.pathname !== nextLocation.pathname,
    );
    // The blocker changes with every render; only a new block asks again.
    const current = useRef(blocker);
    const saving = useRef(saveFirst);
    const wording = useRef(texts);
    useEffect(() => {
        current.current = blocker;
        saving.current = saveFirst;
        wording.current = texts;
    });

    useEffect(() => {
        if (blocker.state !== "blocked") return;
        let active = true;
        const options = {
            title: wording.current?.title ?? i18n.t("unsaved.title"),
            body: wording.current?.body ?? i18n.t("unsaved.body"),
            confirmLabel: i18n.t("unsaved.discard"),
        };
        const offer = saving.current;
        const blocked = current.current;
        const target = blocked.state === "blocked" ? blocked.location.pathname : "";
        const asked: Promise<Choice> = offer
            ? offer.choose({ ...options, extraLabel: offer.label(target) })
            : confirm(options).then((leave) => (leave ? "confirm" : "cancel"));
        asked
            .then(async (choice) => {
                if (choice === "extra") return offer!.save();
                return choice === "confirm";
            })
            .then((leave) => {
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

    return {
        allowLeaving: useCallback(() => {
            allowed.current = true;
        }, []),
    };
}
