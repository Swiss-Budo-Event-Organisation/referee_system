/**
 * Registers the service worker (sw/sw.ts) in the built app; the development
 * server has none. When a new build is installed, a toast offers to reload,
 * which switches to it.
 */
import { Button } from "react-bootstrap";
import { toast } from "react-toastify";
import i18n from "../i18n";

const UPDATE_TOAST = "app-update";

export function registerServiceWorker() {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    window.addEventListener("load", () => {
        navigator.serviceWorker
            .register("/sw.js")
            .then(watchForUpdates)
            .catch(() => {
                /* The app works without it, only without push notifications and offline page. */
            });
    });
}

function watchForUpdates(registration: ServiceWorkerRegistration) {
    // Without a controller, this is the first worker: nothing to update.
    if (registration.waiting && navigator.serviceWorker.controller) offerUpdate(registration.waiting);
    registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        worker?.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) offerUpdate(worker);
        });
    });
}

let reloading = false;

function offerUpdate(worker: ServiceWorker) {
    navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (reloading) return;
        reloading = true;
        window.location.reload();
    });
    toast.info(
        <div className="d-flex flex-wrap align-items-center gap-2">
            <span className="me-auto">{i18n.t("common:update.available")}</span>
            <Button size="sm" onClick={() => worker.postMessage({ type: "SKIP_WAITING" })}>
                {i18n.t("common:update.reload")}
            </Button>
        </div>,
        { toastId: UPDATE_TOAST, autoClose: false, closeOnClick: false },
    );
}
