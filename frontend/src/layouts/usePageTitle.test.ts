import { describe, expect, it } from "vitest";
import { pageTitle } from "./usePageTitle";

describe("pageTitle", () => {
    it("names the page and the app", () => {
        expect(pageTitle("/profile")).toBe("Profile – SwissRef");
        expect(pageTitle("/")).toBe("Overview – SwissRef");
    });

    it("gives both steps of the attendance the name of the flow", () => {
        expect(pageTitle("/competitions/3/attendance")).toBe("Attendance and grades – SwissRef");
        expect(pageTitle("/competitions/3/attendance/grades/")).toBe("Attendance and grades – SwissRef");
    });
});
