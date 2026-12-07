import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import api from "./api";
import { keyBytes, PushBlockedError, pushSupported, syncPush, turnOffPush, turnOnPush } from "./push";

vi.mock("./api", () => {
    const api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    return { default: api, api, getRequest: vi.fn() };
});

// A P-256 public key as the backend hands it out: 65 bytes, base64url.
const KEY = "BH2TzUWQzyPzTUtghqrOYPloIWGPgzdQmRpnOUpq0KLdqKVZfHS8XqqHl8mLgXXQypEFCRQn2RT7gWXzjiMfnxM";
const OTHER_KEY = "BMd6RAHO-4m7FeMCi5dFNiArFQyhtv7dcUlJR0KBGhoh_ynPDwpXQDpS7W0vBEq3CqF47Ql3tBvXp-RaD4i0Pnk";

function fakeSubscription(key: string) {
    return {
        endpoint: "https://push.example.com/abc",
        options: { applicationServerKey: keyBytes(key).buffer },
        toJSON: () => ({ endpoint: "https://push.example.com/abc", keys: { p256dh: "p", auth: "a" } }),
        unsubscribe: vi.fn().mockResolvedValue(true),
    };
}

let subscription: ReturnType<typeof fakeSubscription> | null;
const pushManager = {
    getSubscription: vi.fn(async () => subscription),
    subscribe: vi.fn(async () => {
        subscription = fakeSubscription(KEY);
        return subscription;
    }),
};
const requestPermission = vi.fn();

beforeEach(() => {
    subscription = null;
    requestPermission.mockResolvedValue("granted");
    vi.stubGlobal("PushManager", function PushManager() {});
    vi.stubGlobal("Notification", { requestPermission, permission: "default" });
    Object.defineProperty(navigator, "serviceWorker", {
        configurable: true,
        value: { getRegistration: vi.fn(async () => ({ pushManager })) },
    });
    (api.post as Mock).mockResolvedValue({ data: {} });
    (api.delete as Mock).mockResolvedValue({ data: {} });
});

afterEach(() => {
    vi.unstubAllGlobals();
    // jsdom has none; the tests add one.
    Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("push", () => {
    it("decodes the key the browser subscribes with", () => {
        const bytes = keyBytes(KEY);
        expect(bytes).toHaveLength(65);
        expect(bytes[0]).toBe(4);
    });

    it("needs a browser with push", () => {
        expect(pushSupported()).toBe(true);
        vi.unstubAllGlobals();
        expect(pushSupported()).toBe(false);
    });

    it("subscribes and saves the subscription", async () => {
        await turnOnPush(KEY);
        expect(requestPermission).toHaveBeenCalled();
        expect(pushManager.subscribe).toHaveBeenCalledWith({
            userVisibleOnly: true,
            applicationServerKey: keyBytes(KEY),
        });
        expect(api.post).toHaveBeenCalledWith("/api/push/subscriptions/", {
            endpoint: "https://push.example.com/abc",
            keys: { p256dh: "p", auth: "a" },
        });
    });

    it("stops when notifications are blocked", async () => {
        requestPermission.mockResolvedValue("denied");
        await expect(turnOnPush(KEY)).rejects.toBeInstanceOf(PushBlockedError);
        expect(pushManager.subscribe).not.toHaveBeenCalled();
        expect(api.post).not.toHaveBeenCalled();
    });

    it("replaces a subscription made with an old key", async () => {
        const old = fakeSubscription(OTHER_KEY);
        subscription = old;
        await turnOnPush(KEY);
        expect(old.unsubscribe).toHaveBeenCalled();
        expect(pushManager.subscribe).toHaveBeenCalled();
    });

    it("turns off here and on the server", async () => {
        const current = fakeSubscription(KEY);
        subscription = current;
        await turnOffPush();
        expect(api.delete).toHaveBeenCalledWith("/api/push/subscriptions/", {
            data: { endpoint: "https://push.example.com/abc" },
        });
        expect(current.unsubscribe).toHaveBeenCalled();
    });

    it("turns off here even if the server can't be reached", async () => {
        const current = fakeSubscription(KEY);
        subscription = current;
        (api.delete as Mock).mockRejectedValue(new Error("offline"));
        await expect(turnOffPush()).rejects.toThrow("offline");
        expect(current.unsubscribe).toHaveBeenCalled();
    });

    it("tells whether push is on and saves the subscription again", async () => {
        expect(await syncPush(KEY)).toBe(false);
        subscription = fakeSubscription(KEY);
        expect(await syncPush(KEY)).toBe(true);
        expect(api.post).toHaveBeenCalledTimes(1);
    });

    it("drops a subscription the server can't use", async () => {
        const old = fakeSubscription(OTHER_KEY);
        subscription = old;
        expect(await syncPush(KEY)).toBe(false);
        expect(old.unsubscribe).toHaveBeenCalled();
        const current = fakeSubscription(KEY);
        subscription = current;
        expect(await syncPush("")).toBe(false);
        expect(current.unsubscribe).toHaveBeenCalled();
        expect(api.post).not.toHaveBeenCalled();
    });
});
