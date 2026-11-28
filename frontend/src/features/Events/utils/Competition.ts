import { isAxiosError } from "axios";
import api, { getRequest } from "../../../lib/api";
import { getUser } from "../../../lib/auth";
import { CompetitionType } from "../../../lib/types";
import { formatDate, extractTime } from "../../../lib/helper";

/**
 * Why registration is not open, or null if it is. Mirrors
 * Competition.registration_open in the backend: without an opening date
 * registration is open right away, without a closing date until the start.
 */
export function registrationClosedReason(competition: CompetitionType, now: Date = new Date()): string | null {
    if (!competition.application) return "Registration is not possible.";
    if (competition.application_open && now < new Date(competition.application_open)) {
        const opens = competition.application_open;
        return `Registration opens on ${formatDate(new Date(opens))} at ${extractTime(opens)}.`;
    }
    if (now > new Date(competition.application_close ?? competition.start)) return "Registration is closed.";
    return null;
}

/** Applies the logged-in user for the competition. */
export async function applyForCompetition(id: number) {
    return api.post("/api/applications/", { competition: id, user: getUser() });
}

/** What to tell the user when the application failed. */
export function applyErrorMessages(error: unknown): string[] {
    if (isAxiosError(error)) {
        const data = error.response?.data;
        if (error.response?.status === 400 && data && typeof data === "object") {
            const messages = Object.values(data).flatMap((value) =>
                Array.isArray(value) ? value.map(String) : [String(value)],
            );
            if (messages.length > 0) return messages;
        }
        if (error.response?.status === 403) return [data?.detail ?? "You are not allowed to apply."];
    }
    return ["Your application could not be sent. Please try again."];
}

export async function getCompetition(id: number, signal: AbortSignal) {
    return getRequest(`/api/competition/${id}`, signal);
}
