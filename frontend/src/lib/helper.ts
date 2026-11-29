import { locale } from "../i18n";
import { LicenseType } from "./types";

export function formatDate(date: Date): string {
    return date.toLocaleDateString(locale(), { dateStyle: "medium" });
}

export function formattedDateRange(d1: string, d2: string | null = null): string {
    const D1 = new Date(d1);
    if (d2 === null) return formatDate(D1);
    const D2 = new Date(d2);
    if (D1.getDate() != D2.getDate()) {
        return formatDate(D1) + " - " + formatDate(D2);
    }
    return formatDate(D1);
}

export function extractDay(date: string): string {
    const dateObject = new Date(date);
    return `${dateObject.toLocaleString(locale(), { weekday: "long" })} (${dateObject.toLocaleString(locale(), { day: "numeric", month: "short" })})`;
}

export function extractTime(date: string): string {
    const dateObject = new Date(date);
    return `${dateObject.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })}`;
}

/** The name of the license, or undefined while the licenses are unknown. */
export function license(id: number | null, licenses: LicenseType[] | undefined) {
    return licenses?.find((item) => item.id === id)?.name;
}
