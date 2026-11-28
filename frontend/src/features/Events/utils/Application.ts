/** A Bootstrap colour variant. */
export type StatusVariant = "success" | "primary" | "info" | "secondary" | "warning" | "danger";

type StatusDefinition = {
    label: string;
    /** The colour of the badge and of the application card. */
    variant: StatusVariant;
    /** The class of the application card, see main.scss. */
    className: string;
    /** What the status means for the referee, in plain words. */
    description: string;
};

/**
 * Application.Status in the backend, furthest along first. The one place
 * that says how each status looks and what it means.
 */
export const APPLICATION_STATUS: Record<number, StatusDefinition> = {
    3: {
        label: "Participated",
        variant: "success",
        className: "participated",
        description: "You took part in this competition.",
    },
    2: {
        label: "Invited",
        variant: "success",
        className: "invited",
        description: "The invitation has been sent and you are invited.",
    },
    1: {
        label: "Selected",
        variant: "info",
        className: "selected",
        description: "You are chosen for the invitation, but it has not been sent yet.",
    },
    0: {
        label: "Applied",
        variant: "primary",
        className: "applied",
        description: "Your application is active and waiting for the invitation.",
    },
    [-1]: {
        label: "Not selected",
        variant: "secondary",
        className: "not-selected",
        description: "You are not chosen for the invitation, but it has not been sent yet.",
    },
    [-2]: {
        label: "Cancelled",
        variant: "secondary",
        className: "cancelled",
        description: "The application was withdrawn.",
    },
    [-3]: {
        label: "Declined",
        variant: "warning",
        className: "declined",
        description: "You were not chosen when the invitation was sent.",
    },
    [-4]: {
        label: "No Show",
        variant: "danger",
        className: "no-show",
        description: "You were invited but did not attend.",
    },
};

/** The statuses as options, furthest along first. */
export const APPLICATION_STATUSES: { value: number; label: string }[] = Object.entries(APPLICATION_STATUS)
    .map(([value, { label }]) => ({ value: Number(value), label }))
    .sort((a, b) => b.value - a.value);

export function applicationStatusVariant(status: number): StatusVariant {
    return APPLICATION_STATUS[status]?.variant ?? "secondary";
}

export function applicationStatusClass(status: number): string {
    return APPLICATION_STATUS[status]?.className ?? "";
}

export function applicationStatusInfo(status: number): string {
    return APPLICATION_STATUS[status]?.description ?? "";
}

export function applicationStatusLabel(status: number): string {
    return APPLICATION_STATUS[status]?.label ?? "";
}
