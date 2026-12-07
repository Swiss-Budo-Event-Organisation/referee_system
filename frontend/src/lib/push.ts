/**
 * Push notifications on this device. The browser subscribes with the
 * server's public key (VAPID) and the subscription is saved on the server,
 * which then sends the notifications the user chose in their profile (see
 * backend/push/notify.py). The service worker (sw/sw.ts) shows them.
 *
 * A device belongs to the user who turned push on there last; logging out
 * turns it off again.
 */
import api, { getRequest } from "./api";

/** Whether the browser can receive push notifications at all. */
export function pushSupported(): boolean {
    return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/**
 * The service worker that receives the notifications. The development
 * server has none, so push notifications are only available in the built app.
 */
export async function pushWorker(): Promise<ServiceWorkerRegistration | undefined> {
    if (!pushSupported()) return undefined;
    return navigator.serviceWorker.getRegistration();
}

/** The server's public key; empty while push notifications are off there. */
export async function getPushKey(signal: AbortSignal): Promise<string> {
    return (await getRequest<{ public_key: string }>("/api/push/", signal)).public_key;
}

/** The bytes of a base64url string, as the browser wants the key. */
export function keyBytes(base64url: string) {
    const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function sameKey(subscription: PushSubscription, publicKey: string): boolean {
    const key = subscription.options.applicationServerKey;
    if (!key) return false;
    const a = new Uint8Array(key);
    const b = keyBytes(publicKey);
    return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

/** Thrown when the user or the browser blocks notifications for the site. */
export class PushBlockedError extends Error {}

/** This device's subscription, if push notifications are on here. */
export async function deviceSubscription(): Promise<PushSubscription | null> {
    const worker = await pushWorker();
    return (await worker?.pushManager.getSubscription()) ?? null;
}

async function save(subscription: PushSubscription) {
    await api.post("/api/push/subscriptions/", subscription.toJSON());
}

/**
 * Whether push notifications are on for this device. A subscription the
 * server can no longer use, because its keys changed, is dropped; the others
 * are saved again, in case the server forgot them.
 */
export async function syncPush(publicKey: string): Promise<boolean> {
    const subscription = await deviceSubscription();
    if (subscription === null) return false;
    if (!publicKey || !sameKey(subscription, publicKey)) {
        await subscription.unsubscribe();
        return false;
    }
    await save(subscription);
    return true;
}

/** Ask for permission, subscribe this device and save it on the server. */
export async function turnOnPush(publicKey: string): Promise<void> {
    const worker = await pushWorker();
    if (worker === undefined) throw new Error("No service worker.");
    if ((await Notification.requestPermission()) !== "granted") throw new PushBlockedError();
    let subscription = await worker.pushManager.getSubscription();
    if (subscription !== null && !sameKey(subscription, publicKey)) {
        await subscription.unsubscribe();
        subscription = null;
    }
    subscription ??= await worker.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(publicKey),
    });
    await save(subscription);
}

/** Turn push notifications off for this device, here and on the server. */
export async function turnOffPush(): Promise<void> {
    const subscription = await deviceSubscription();
    if (subscription === null) return;
    try {
        await api.delete("/api/push/subscriptions/", { data: { endpoint: subscription.endpoint } });
    } finally {
        await subscription.unsubscribe();
    }
}

/** A kind of push notification the user may choose, and whether they did. */
export type PushNotificationKind = {
    key: string;
    /** In English; the interface shows its own label for the kinds it knows. */
    name: string;
    description: string;
    subscribed: boolean;
};

/** The kinds of push notification the user may choose (see backend/push/models.py). */
export async function getPushNotifications(signal: AbortSignal): Promise<PushNotificationKind[]> {
    return getRequest<PushNotificationKind[]>("/api/push/notifications/", signal);
}

/** Choose these kinds, by key; all others are switched off. They apply to every device. */
export async function savePushNotifications(keys: string[]): Promise<PushNotificationKind[]> {
    return (await api.put("/api/push/notifications/", { subscribed: keys })).data;
}
