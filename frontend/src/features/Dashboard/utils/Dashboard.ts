import { getRequest } from "../../../lib/api";
import { locale } from "../../../i18n";

/** A competition as the dashboard shows it, with its event. */
export type DashboardCompetitionType = {
    competition: number;
    event: number;
    /** The name of the event. */
    name: string;
    start: string;
    /** The name of the event's location. */
    location: string;
};

export type DashboardApplicationType = DashboardCompetitionType & { application: number };

export type MissingRefereesType = DashboardCompetitionType & {
    /** How many referees the competition needs. */
    referees: number;
    /** How many applications are still in the running: applied, selected or invited. */
    candidates: number;
    /** Whether the user applied for it. */
    applied: boolean;
    registration_open: boolean;
};

export type BirthdayType = { user: number; name: string; /** The next birthday, YYYY-MM-DD. */ date: string };

export type DashboardType = {
    invitations: DashboardApplicationType[];
    last_participation: DashboardApplicationType | null;
    actions: {
        /** Competitions the user is the head referee of whose attendance is open. */
        open_attendance: DashboardCompetitionType[];
        /** Competitions the user invites whose invitation is due. */
        invitations_to_send: DashboardCompetitionType[];
        /** Registrations awaiting approval; null for those who may not see them. */
        pending_accounts: number | null;
    };
    birthdays: BirthdayType[];
    missing_referees: MissingRefereesType[];
};

export async function getDashboard(signal: AbortSignal): Promise<DashboardType> {
    return getRequest("/api/dashboard/", signal);
}

/** How many actions are waiting for the user. */
export function countActions(actions: DashboardType["actions"]): number {
    return actions.open_attendance.length + actions.invitations_to_send.length + (actions.pending_accounts ? 1 : 0);
}

/** A birthday (YYYY-MM-DD) as day and month, e.g. "10 December" or "10. Dezember". */
export function formatBirthday(date: string): string {
    const [year, month, day] = date.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString(locale(), { day: "numeric", month: "long" });
}
