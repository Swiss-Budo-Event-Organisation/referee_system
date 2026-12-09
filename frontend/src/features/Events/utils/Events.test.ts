import { describe, expect, it } from "vitest";
import { filterWrapperText } from "./Events";
import { applicationStatusClass, applicationStatusInfo } from "./Application";
import { makeEvent } from "../../../test/factories";

const event = makeEvent({ start: "2024-12-01T09:00", end: null });

describe("filterWrapperText", () => {
    it("matches name, info, date and location case-insensitively", () => {
        for (const term of ["", "swiss", "ANNUAL", "dec 2024", "bern"]) {
            expect(filterWrapperText(term)(event)).toBe(true);
        }
        expect(filterWrapperText("zurich")(event)).toBe(false);
    });
});

describe("application status", () => {
    it("maps status codes", () => {
        expect(applicationStatusClass(0)).toBe("applied");
        expect(applicationStatusClass(-4)).toBe("no-show");
        expect(applicationStatusClass(99)).toBe("");
        expect(applicationStatusInfo(2)).toMatch(/invitation has been sent/);
    });
});
