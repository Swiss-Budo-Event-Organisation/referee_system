import { locale } from "../i18n";
import { LicenseType } from "./types";

export function formatDate(date: Date): string {
    return date.toLocaleDateString(locale(), { dateStyle: "medium" });
}

/**
 * The days from the first date to the second, shortened as the language does
 * it ("1–2 Dec 2024"); a single day if both fall on the same calendar day.
 */
export function formattedDateRange(d1: string, d2: string | null = null): string {
    const start = new Date(d1);
    if (d2 === null) return formatDate(start);
    const end = new Date(d2);
    if (start.toDateString() === end.toDateString()) return formatDate(start);
    return new Intl.DateTimeFormat(locale(), { dateStyle: "medium" }).formatRange(start, end);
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
