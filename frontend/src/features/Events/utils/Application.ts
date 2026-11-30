import i18n from "../../../i18n";

/** A Bootstrap colour variant. */
export type StatusVariant = "success" | "primary" | "info" | "secondary" | "warning" | "danger";

type StatusDefinition = {
    /** The colour of the badge and of the application card. */
    variant: StatusVariant;
    /** The class of the application card, see main.scss. */
    className: string;
};

/**
 * Application.Status in the backend, furthest along first. The one place
 * that says how each status looks and what it means. The colours are
 * repeated in $application-statuses in styles/_tokens.scss for the cards.
 */
export const APPLICATION_STATUS: Record<number, StatusDefinition> = {
    3: {
        variant: "success",
        className: "participated",
    },
    2: {
        variant: "success",
        className: "invited",
    },
    1: {
        variant: "info",
        className: "selected",
    },
    0: {
        variant: "primary",
        className: "applied",
    },
    [-1]: {
        variant: "secondary",
        className: "not-selected",
    },
    [-2]: {
        variant: "secondary",
        className: "cancelled",
    },
    [-3]: {
        variant: "warning",
        className: "declined",
    },
    [-4]: {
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
