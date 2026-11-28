import { RefObject, useEffect, useState } from "react";
import { Button } from "react-bootstrap";

type Props = {
    /** The text to copy. */
    text: string;
    /** What is copied, for screen readers, e.g. "subject": the button is named "Copy subject". */
    what: string;
    /** The field that shows the text; it is selected when the clipboard can't be used. */
    target?: RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
    size?: "sm" | "lg";
    className?: string;
};

type State = "idle" | "copied" | "manual";

/** How long "Copied" is shown. */
const FEEDBACK_MS = 2000;

/**
 * Copies a text to the clipboard. Without clipboard access it selects the
 * text of the field instead and asks to press Ctrl+C.
 */
export function CopyButton({ text, what, target, size = "sm", className }: Props) {
    const [state, setState] = useState<State>("idle");

    useEffect(() => {
        if (state !== "copied") return;
        const timer = setTimeout(() => setState("idle"), FEEDBACK_MS);
        return () => clearTimeout(timer);
    }, [state]);

    async function copy() {
        try {
            if (!navigator.clipboard?.writeText) throw new Error("No clipboard");
            await navigator.clipboard.writeText(text);
            setState("copied");
        } catch {
            const field = target?.current;
            if (field) {
                field.focus();
                field.select();
            }
            setState("manual");
        }
    }

    const label = state === "copied" ? "Copied" : "Copy";
    return (
        <span className={`d-inline-flex align-items-center gap-2 ${className ?? ""}`}>
            {/* The name starts with the visible label and says what is copied. */}
            <Button variant="outline-secondary" size={size} onClick={copy} aria-label={`${label} ${what}`}>
                <i className={`bi ${state === "copied" ? "bi-check-lg" : "bi-clipboard"}`} aria-hidden="true" /> {label}
            </Button>
            <span role="status" className={state === "manual" ? "small text-body-secondary" : "visually-hidden"}>
                {state === "manual" ? "Press Ctrl+C to copy" : state === "copied" ? "Copied" : ""}
            </span>
        </span>
    );
}

export default CopyButton;
