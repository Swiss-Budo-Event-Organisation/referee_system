/**
 * The service worker of SwissRef, registered by lib/serviceWorker.tsx in
 * the built app.
 *
 * - Pages come from the network; without one, the offline page is shown.
 * - The built files (hashed names, so they never change) are cached on
 *   install and served from the cache, so the app starts quickly.
 * - API requests are never cached.
 * - Push messages are shown as notifications; a click opens the page they
 *   lead to.
 *
 * The build (vite.config.ts) fills in the list of built files and a version
 * that changes with them, so browsers install the worker of every new
 * build. A new worker waits until the user reloads from the toast the app
 * shows, then the old caches are deleted.
 */
import { pushMessage, strategyFor } from "./routing";

declare const self: ServiceWorkerGlobalScope;

const PRECACHE: string[] = parsePrecache("__SWISSREF_PRECACHE__");
const CACHE = "swissref-__SWISSREF_VERSION__";
const OFFLINE_PAGE = "/offline.html";
const ICON = "/android-chrome-192.png";
const BADGE = "/badge-96.png";

/** The list the build filled in; empty if it didn't, e.g. in a test build. */
function parsePrecache(json: string): string[] {
    try {
        const files: unknown = JSON.parse(json);
        return Array.isArray(files) ? files.filter((file) => typeof file === "string") : [];
    } catch {
        return [];
    }
}

self.addEventListener("install", (event) => {
    event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([OFFLINE_PAGE, ICON, BADGE, ...PRECACHE])));
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        (async () => {
            const old = (await caches.keys()).filter((name) => name.startsWith("swissref-") && name !== CACHE);
            await Promise.all(old.map((name) => caches.delete(name)));
            await self.clients.claim();
        })(),
    );
});

self.addEventListener("message", (event) => {
    if (event.data?.type === "SKIP_WAITING") void self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
    const strategy = strategyFor(event.request, self.location.origin, [OFFLINE_PAGE, ICON, BADGE, ...PRECACHE]);
    if (strategy === "page") event.respondWith(page(event.request));
    else if (strategy === "cache") event.respondWith(cached(event.request));
});

async function page(request: Request): Promise<Response> {
    try {
        return await fetch(request);
    } catch {
        return (await caches.match(OFFLINE_PAGE)) ?? Response.error();
    }
}

async function cached(request: Request): Promise<Response> {
    const hit = await caches.match(request);
    if (hit) return hit;
    const response = await fetch(request);
    if (response.ok) {
        const cache = await caches.open(CACHE);
        await cache.put(request, response.clone());
    }
    return response;
}

self.addEventListener("push", (event) => {
    const message = pushMessage(event.data?.text());
    event.waitUntil(
        self.registration.showNotification(message.title, {
            body: message.body,
            icon: ICON,
            badge: BADGE,
            tag: message.tag,
            data: { url: message.url },
        }),
    );
});

self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    const url = new URL(event.notification.data?.url ?? "/", self.location.origin).href;
    event.waitUntil(open(url));
});

/** Shows the page in a window of the app that is open already, or else a new one. */
async function open(url: string): Promise<void> {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const app = windows.find((client) => new URL(client.url).origin === self.location.origin);
    if (app) {
        await app.focus();
        if (await app.navigate(url).catch(() => null)) return;
    }
    await self.clients.openWindow(url);
}
