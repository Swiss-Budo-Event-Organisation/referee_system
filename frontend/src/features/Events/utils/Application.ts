import i18n from "../../../i18n";

/** A Bootstrap colour variant. */
export type StatusVariant = "success" | "primary" | "info" | "secondary" | "warning" | "danger";

type StatusDefinition = {
    /** The colour of the badge and of the application card. */
    variant: StatusVariant;
    /** The class of the application card, see main.scss. */
    className: string;
};

// Application.Status in the backend: below zero the referee takes no part.
export const PARTICIPATED = 3;
export const INVITED = 2;
export const SELECTED = 1;
export const APPLIED = 0;
export const NOT_SELECTED = -1;
export const CANCELLED = -2;
export const DECLINED = -3;
export const NO_SHOW = -4;

/** Whether the referee is still taking part: applied or further along. */
export function isActiveStatus(status: number): boolean {
    return status >= APPLIED;
}

/**
 * The statuses, furthest along first. The one place
 * that says how each status looks and what it means. The colours are
 * repeated in $application-statuses in styles/_tokens.scss for the cards.
 */
export const APPLICATION_STATUS: Record<number, StatusDefinition> = {
    [PARTICIPATED]: {
        variant: "success",
        className: "participated",
    },
    [INVITED]: {
        variant: "success",
        className: "invited",
    },
    [SELECTED]: {
        variant: "info",
        className: "selected",
    },
    [APPLIED]: {
        variant: "primary",
        className: "applied",
    },
    [NOT_SELECTED]: {
        variant: "secondary",
        className: "not-selected",
    },
    [CANCELLED]: {
        variant: "secondary",
        className: "cancelled",
    },
    [DECLINED]: {
        variant: "warning",
        className: "declined",
    },
    [NO_SHOW]: {
        variant: "danger",
        className: "no-show",
    },
};

/** The key of a status's texts in "events", e.g. "not_selected". */
function statusKey(status: number): string | undefined {
    return APPLICATION_STATUS[status]?.className.replace("-", "_");
}

/** The statuses as options, furthest along first. */
export function applicationStatuses(): { value: number; label: string }[] {
    return Object.keys(APPLICATION_STATUS)
        .map((value) => ({ value: Number(value), label: applicationStatusLabel(Number(value)) }))
        .sort((a, b) => b.value - a.value);
}

export function applicationStatusVariant(status: number): StatusVariant {
    return APPLICATION_STATUS[status]?.variant ?? "secondary";
}

export function applicationStatusClass(status: number): string {
    return APPLICATION_STATUS[status]?.className ?? "";
}

/** What the status means for the referee, in plain words. */
export function applicationStatusInfo(status: number): string {
    const key = statusKey(status);
    return key ? i18n.t(`events:status.${key}.description` as "events:status.applied.description") : "";
}

export function applicationStatusLabel(status: number): string {
    const key = statusKey(status);
    return key ? i18n.t(`events:status.${key}.label` as "events:status.applied.label") : "";
}
