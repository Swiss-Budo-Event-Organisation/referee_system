import { describe, expect, it } from "vitest";
import { pushMessage, strategyFor } from "./routing";

const ORIGIN = "https://swissref.example.ch";

function request(path: string, mode = "cors", method = "GET") {
    return { method, mode, url: new URL(path, ORIGIN).href };
}

describe("strategyFor", () => {
    it("shows pages from the network, with the offline page as fallback", () => {
        expect(strategyFor(request("/profile", "navigate"), ORIGIN, [])).toBe("page");
    });

    it("serves the built files from the cache", () => {
        expect(strategyFor(request("/assets/index-abc123.js"), ORIGIN, [])).toBe("cache");
        expect(strategyFor(request("/badge-96.png", "no-cors"), ORIGIN, ["/badge-96.png"])).toBe("cache");
    });

    it("never caches the backend", () => {
        for (const path of ["/api/events/", "/_allauth/app/v1/auth/session", "/admin/", "/static/admin/base.css"]) {
            expect(strategyFor(request(path), ORIGIN, [])).toBe("network");
            expect(strategyFor(request(path, "navigate"), ORIGIN, [])).toBe("network");
        }
    });

    it("leaves other origins and methods alone", () => {
        expect(strategyFor(request("https://api.example.ch/api/events/"), ORIGIN, [])).toBe("network");
        expect(strategyFor(request("/assets/index-abc123.js", "cors", "POST"), ORIGIN, [])).toBe("network");
    });

    it("leaves files that aren't built alone", () => {
        expect(strategyFor(request("/site.webmanifest"), ORIGIN, [])).toBe("network");
    });
});

describe("pushMessage", () => {
    it("reads what the backend sends", () => {
        const text = JSON.stringify({ title: "New invitation", body: "Swiss Open", url: "/applications", tag: "x" });
        expect(pushMessage(text)).toEqual({
            title: "New invitation",
            body: "Swiss Open",
            url: "/applications",
            tag: "x",
        });
    });

    it("has defaults", () => {
        expect(pushMessage(undefined)).toEqual({ title: "SwissRef", body: "", url: "/" });
        expect(pushMessage("Plain text")).toEqual({ title: "SwissRef", body: "Plain text", url: "/" });
    });

    it("only leads to pages of the app", () => {
        for (const url of ["https://evil.example.com/", "//evil.example.com/", "javascript:alert(1)"]) {
            expect(pushMessage(JSON.stringify({ url })).url).toBe("/");
        }
    });
});
