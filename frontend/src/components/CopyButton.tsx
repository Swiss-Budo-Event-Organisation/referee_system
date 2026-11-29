import { RefObject, useEffect, useState } from "react";
import { Button } from "react-bootstrap";
import { useTranslation } from "react-i18next";

type Props = {
    /** The text to copy. */
    text: string;
    /** What is copied, for screen readers, e.g. "subject": the button is named "Copy subject". Already translated. */
    what: string;
    /** The field that shows the text; it is selected when the clipboard can't be used. */
    target?: RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
    size?: "sm" | "lg";
    className?: string;
};

type State = "idle" | "copied" | "manual";

/** Whether the device is used by touch, where there is no Ctrl+C but a Copy in the text's menu. */
function touch(): boolean {
    return typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
}

/** How long "Copied" is shown. */
const FEEDBACK_MS = 2000;

/**
 * Copies a text to the clipboard. Without clipboard access it selects the
 * text of the field instead and asks to press Ctrl+C, or on touch devices to
 * use Copy from the menu.
 */
export function CopyButton({ text, what, target, size = "sm", className }: Props) {
    const [state, setState] = useState<State>("idle");
    const { t } = useTranslation();
    const [manualTouch, setManualTouch] = useState(false);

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
            setManualTouch(touch());
            setState("manual");
        }
    }

    const copied = state === "copied";
    const label = copied ? t("copy.copied") : t("copy.copy");
    const manualHint = manualTouch ? t("copy.useMenu") : t("copy.pressCtrlC");
    return (
        <span className={`d-inline-flex align-items-center gap-2 ${className ?? ""}`}>
            {/* The name starts with the visible label and says what is copied. */}
            <Button
                variant="outline-secondary"
                size={size}
                onClick={copy}
                aria-label={copied ? t("copy.copiedWhat", { what }) : t("copy.copyWhat", { what })}
            >
                <i className={`bi ${state === "copied" ? "bi-check-lg" : "bi-clipboard"}`} aria-hidden="true" /> {label}
            </Button>
            <span role="status" className={state === "manual" ? "small text-body-secondary" : "visually-hidden"}>
                {state === "manual" ? manualHint : copied ? t("copy.copied") : ""}
            </span>
        </span>
    );
}

export default CopyButton;
