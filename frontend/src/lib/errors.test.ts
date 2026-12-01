import { describe, expect, it } from "vitest";
import {
    errorCode,
    errorDetail,
    errorMessages,
    fieldErrors,
    flattenMessages,
    httpStatus,
    responseData,
} from "./errors";

/** A failed axios request with the server's answer. */
function apiError(status: number, data?: unknown) {
    return Object.assign(new Error(`HTTP ${status}`), { isAxiosError: true, response: { status, data } });
}

describe("httpStatus and responseData", () => {
    it("read the answer of a failed request", () => {
        const error = apiError(404, { detail: "Not found." });
        expect(httpStatus(error)).toBe(404);
        expect(responseData(error)).toEqual({ detail: "Not found." });
    });

    it("are undefined without an answer", () => {
        expect(httpStatus(new Error("Network Error"))).toBeUndefined();
        expect(responseData(undefined)).toBeUndefined();
        expect(httpStatus(null)).toBeUndefined();
    });
});

describe("flattenMessages", () => {
    it("lists every message in order, also nested ones", () => {
        expect(flattenMessages({ copy_emails: { 0: ["Enter a valid e-mail."] }, subject: ["Required."] })).toEqual([
            "Enter a valid e-mail.",
            "Required.",
        ]);
        expect(flattenMessages("Plain")).toEqual(["Plain"]);
    });
});

describe("errorMessages", () => {
    it("gives the server's messages", () => {
        expect(errorMessages(apiError(400, { start_after: ["Enter a date."] }), "Failed")).toEqual(["Enter a date."]);
        expect(errorMessages(apiError(403, { detail: "Not allowed." }), "Failed")).toEqual(["Not allowed."]);
    });

    it("falls back without messages to show", () => {
        expect(errorMessages(apiError(500, "<html>Server Error</html>"), "Failed")).toEqual(["Failed"]);
        expect(errorMessages(new Error("Network Error"), "Failed")).toEqual(["Failed"]);
    });

    it("also reads answers that are not axios errors", () => {
        expect(errorMessages({ response: { status: 400, data: { search: ["Too short."] } } }, "Failed")).toEqual([
            "Too short.",
        ]);
    });
});

describe("errorCode and errorDetail", () => {
    it("read the code and the detail", () => {
        const error = apiError(400, { detail: "The form expired.", code: "form_expired" });
        expect(errorCode(error)).toBe("form_expired");
        expect(errorDetail(error)).toBe("The form expired.");
    });

    it("are undefined without them", () => {
        expect(errorCode(apiError(400, { email: ["Taken."] }))).toBeUndefined();
        expect(errorDetail(apiError(400, ["A list"]))).toBeUndefined();
        expect(errorCode(new Error("Network Error"))).toBeUndefined();
    });
});

describe("fieldErrors", () => {
    it("lists the errors by field, nested ones under the inner field", () => {
        expect(
            fieldErrors(
                apiError(400, {
                    email: ["Taken."],
                    referee: { phone: ["Invalid."] },
                    non_field_errors: ["Check the form."],
                }),
            ),
        ).toEqual({ email: ["Taken."], phone: ["Invalid."], general: ["Check the form."] });
    });

    it("puts the detail under general and leaves out its code", () => {
        expect(fieldErrors(apiError(400, { detail: "Expired.", code: "form_expired" }))).toEqual({
            general: ["Expired."],
        });
    });

    it("asks to try again without an answer", () => {
        expect(fieldErrors(new Error("Network Error"))).toEqual({
            general: ["Something went wrong. Please try again."],
        });
    });
});
