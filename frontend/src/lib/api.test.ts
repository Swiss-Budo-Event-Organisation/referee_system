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
});
