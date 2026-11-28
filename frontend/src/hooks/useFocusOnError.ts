import { RefObject, useEffect } from "react";

/** What gets the focus: an error summary first, else the first invalid field. */
const TARGETS = "[data-error-summary], [aria-invalid='true'], .is-invalid";

/**
 * Moves the focus to the errors once a form was refused, so keyboard and
 * screen reader users learn about them. Runs each time `errors` changes
 * while `active` is true.
 */
export function useFocusOnError(container: RefObject<HTMLElement | null>, errors: unknown, active: boolean) {
    useEffect(() => {
        if (!active) return;
        container.current?.querySelector<HTMLElement>(TARGETS)?.focus();
    }, [container, errors, active]);
}
