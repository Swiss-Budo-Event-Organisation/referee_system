import { useEffect, useRef, useState } from "react";
import "altcha";
import type {} from "altcha/types/react";
import { CHALLENGE_URL } from "../lib/guard";

type CheckState = "verifying" | "verified" | "error";

const MESSAGES: Record<CheckState, string> = {
    verifying: "Running an automatic check that you are not a bot…",
    verified: "Automatic check complete.",
    error: "The automatic check failed. Please reload the page.",
};

/**
 * ALTCHA's proof of work (https://altcha.org), solved in the background as
 * soon as the form opens: there is nothing to click. onSolved receives the
 * payload to send with the form, or null while there is none. A solution is
 * used up by the request it is sent with; render the check again with a new
 * key for a fresh one.
 */
function BotCheck({ onSolved }: { onSolved: (payload: string | null) => void }) {
    const ref = useRef<HTMLElement>(null);
    const [state, setState] = useState<CheckState>("verifying");
    const solved = useRef(onSolved);
    useEffect(() => {
        solved.current = onSolved;
    }, [onSolved]);

    useEffect(() => {
        const widget = ref.current;
        if (!widget) return;
        solved.current(null);
        function handle(event: Event) {
            const { state: next, payload } = (event as CustomEvent<{ state?: string; payload?: string }>).detail ?? {};
            if (next === "verified" && payload) {
                setState("verified");
                solved.current(payload);
            } else if (next === "error" || next === "expired") {
                setState("error");
                solved.current(null);
            } else if (next === "verifying") {
                setState("verifying");
            }
        }
        function handleVerified(event: Event) {
            const { payload } = (event as CustomEvent<{ payload?: string }>).detail ?? {};
            if (payload) handle(new CustomEvent("statechange", { detail: { state: "verified", payload } }));
        }
        widget.addEventListener("statechange", handle);
        widget.addEventListener("verified", handleVerified);
        return () => {
            widget.removeEventListener("statechange", handle);
            widget.removeEventListener("verified", handleVerified);
        };
    }, []);

    return (
        <>
            <altcha-widget ref={ref} challenge={CHALLENGE_URL} auto="onload" display="invisible" name="altcha" />
            <p className={`small mb-3 ${state === "error" ? "text-danger" : "text-body-secondary"}`} role="status">
                {MESSAGES[state]}
            </p>
        </>
    );
}

export default BotCheck;
