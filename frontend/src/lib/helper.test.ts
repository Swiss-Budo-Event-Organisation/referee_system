import { describe, expect, it } from "vitest";
import {
    extractDay,
    extractTime,
    formatDate,
    formatDateTime,
    formatTimeRange,
    formattedDateRange,
    license,
    matchesSearch,
    searchKey,
} from "./helper";
import i18n from "../i18n";

describe("helper", () => {
    it("formats dates in en-GB", () => {
        expect(formatDate(new Date(2024, 11, 1))).toBe("1 Dec 2024");
    });

    it("takes a day without time as written, in every time zone", () => {
        expect(formatDate("2024-05-01")).toBe("1 May 2024");
        expect(formatDate("2024-12-01T09:05")).toBe("1 Dec 2024");
    });

    it("formats dates with the time", () => {
        expect(formatDateTime("2024-12-01T09:05")).toBe("1 Dec 2024, 09:05");
    });

    it("formats time ranges", () => {
        expect(formatTimeRange("2024-12-01T09:00", "2024-12-01T17:30")).toBe("09:00–17:30");
    });

    it("formats date ranges", () => {
        expect(formattedDateRange("2024-12-01T10:00")).toBe("1 Dec 2024");
        expect(formattedDateRange("2024-12-01T10:00", "2024-12-01T18:00")).toBe("1 Dec 2024");
        expect(formattedDateRange("2024-12-01T10:00", "2024-12-02T18:00")).toBe("1\u2009–\u20092 Dec 2024");
    });

    it("tells apart the same day of different months and years", () => {
        expect(formattedDateRange("2025-01-05T10:00", "2025-02-05T18:00")).toBe("5 Jan\u2009–\u20095 Feb 2025");
        expect(formattedDateRange("2024-12-05T10:00", "2025-12-05T18:00")).toBe("5 Dec 2024\u2009–\u20095 Dec 2025");
    });

    it("extracts day and time", () => {
        expect(extractDay("2024-12-01T09:05")).toBe("Sunday (1 Dec)");
        expect(extractTime("2024-12-01T09:05")).toBe("09:05");
    });

    it("formats dates in the language shown", async () => {
        await i18n.changeLanguage("de");
        expect(extractDay("2024-12-01T09:05")).toMatch(/^Sonntag \(1\. Dez/);
        expect(formatDate(new Date(2024, 11, 1))).toBe("01.12.2024");
        expect(formatDateTime("2024-12-01T09:05")).toBe("01.12.2024, 09:05");
        expect(formatTimeRange("2024-12-01T09:00", "2024-12-01T17:30")).toMatch(/^09:00–17:30/);
        await i18n.changeLanguage("fr");
        expect(extractDay("2024-12-01T09:05")).toMatch(/^dimanche \(1 déc/);
        expect(extractTime("2024-12-01T09:05")).toBe("09:05");
    });

    it("looks up license names", () => {
        const licenses = [
            { id: 1, name: "Regional" },
            { id: 2, name: "National B" },
        ];
        expect(license(2, licenses)).toBe("National B");
        expect(license(3, licenses)).toBeUndefined();
    });

    it("folds text for searching", () => {
        expect(searchKey("Müller")).toBe("muller");
        expect(searchKey("FRANÇOIS Gérard")).toBe("francois gerard");
    });

    it("matches a search term ignoring case, accents and spaces around it", () => {
        expect(matchesSearch("Anna Müller", " muller ")).toBe(true);
        expect(matchesSearch("Anna Muller", "Mül")).toBe(true);
        expect(matchesSearch("Anna Müller", "")).toBe(true);
        expect(matchesSearch("Anna Müller", "meier")).toBe(false);
    });
});
