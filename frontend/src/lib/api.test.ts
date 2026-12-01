import type { InternalAxiosRequestConfig } from "axios";
import { afterEach, describe, expect, it } from "vitest";
import i18n from "../i18n";
import api from "./api";

/** Answers every request without the network and remembers its headers. */
function captureHeaders() {
    const sent: Record<string, unknown>[] = [];
    api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
        sent.push({ ...config.headers });
        return { data: {}, status: 200, statusText: "OK", headers: {}, config };
    };
    return sent;
}

describe("api", () => {
    const adapter = api.defaults.adapter;
    afterEach(() => {
        api.defaults.adapter = adapter;
    });

    it("asks the backend for the language shown", async () => {
        const sent = captureHeaders();
        await api.get("/api/events/");
        await i18n.changeLanguage("fr");
        await api.get("/api/licenses/");

        expect(sent.map((headers) => headers["Accept-Language"])).toEqual(["en", "fr"]);
    });

    it("sends concurrent saves to the same address without cancelling one", async () => {
        const bodies: unknown[] = [];
        api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
            // Both requests are under way before either is answered.
            await new Promise((resolve) => setTimeout(resolve, 10));
            if (config.signal?.aborted) throw new Error("aborted");
            bodies.push(JSON.parse(config.data));
            return { data: {}, status: 200, statusText: "OK", headers: {}, config };
        };

        const results = await Promise.allSettled([
            api.patch("/api/user/1/", { language: "de" }),
            api.patch("/api/user/1/", { theme: "dark" }),
        ]);

        expect(results.map((result) => result.status)).toEqual(["fulfilled", "fulfilled"]);
        expect(bodies).toEqual([{ language: "de" }, { theme: "dark" }]);
    });

    it("passes on the caller's signal, so react-query can cancel a query", async () => {
        let received: unknown;
        api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
            received = config.signal;
            return { data: {}, status: 200, statusText: "OK", headers: {}, config };
        };
        const controller = new AbortController();

        await api.get("/api/events/", { signal: controller.signal });

        expect(received).toBe(controller.signal);
    });
});
