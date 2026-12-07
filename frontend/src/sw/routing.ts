/**
 * The decisions of the service worker (sw.ts) that don't need its APIs, so
 * the tests can check them: how a request is answered, and what a push
 * message shows.
 */

/**
 * How the service worker answers a request: `page` tries the network and
 * falls back to the offline page, `cache` serves a built file from the
 * cache, and `network` leaves the request to the browser.
 */
export type Strategy = "page" | "cache" | "network";

/** Paths the backend answers; they are never cached. */
const BACKEND = ["/api/", "/_allauth/", "/admin", "/static/", "/media/"];

export function strategyFor(
    request: { method: string; mode: string; url: string },
    origin: string,
    precached: readonly string[],
): Strategy {
    if (request.method !== "GET") return "network";
    const url = new URL(request.url);
    if (url.origin !== origin) return "network";
    if (BACKEND.some((path) => url.pathname.startsWith(path))) return "network";
    if (request.mode === "navigate") return "page";
    // The built files have a hash in their name, so a cached one never goes stale.
    if (url.pathname.startsWith("/assets/") || precached.includes(url.pathname)) return "cache";
    return "network";
}

export type PushMessage = { title: string; body: string; url: string; tag?: string };

/**
 * The notification of a push message the backend sent (see
 * backend/push/notify.py). It only ever leads to a page of the app.
 */
export function pushMessage(text: string | undefined): PushMessage {
    let data: Record<string, unknown> = {};
    try {
        const parsed: unknown = JSON.parse(text ?? "");
        if (parsed && typeof parsed === "object") data = parsed as Record<string, unknown>;
    } catch {
        // Not JSON: shown as the body.
        if (text) data = { body: text };
    }
    const string = (value: unknown) => (typeof value === "string" ? value : "");
    const url = string(data.url);
    return {
        title: string(data.title) || "SwissRef",
        body: string(data.body),
        url: url.startsWith("/") && !url.startsWith("//") ? url : "/",
        ...(string(data.tag) ? { tag: string(data.tag) } : {}),
    };
}
