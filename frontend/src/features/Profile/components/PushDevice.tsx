import { useEffect, useState } from "react";
import { Alert } from "react-bootstrap";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import SubmitButton from "../../../components/SubmitButton";
import { queryKeys } from "../../../lib/queryKeys";
import { getPushKey, PushBlockedError, pushWorker, syncPush, turnOffPush, turnOnPush } from "../../../lib/push";

/**
 * Whether this device gets push notifications: first whether the browser
 * can (checking), then whether they are on (syncing).
 */
type DeviceState = "checking" | "unsupported" | "syncing" | "on" | "off";

/**
 * Turns push notifications on or off for the device the user is on. Which
 * notifications they get is saved on their profile, for all their devices.
 */
function PushDevice() {
    const { t } = useTranslation("user");
    const [state, setState] = useState<DeviceState>("checking");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const keyQuery = useQuery({
        queryKey: queryKeys.pushKey(),
        queryFn: ({ signal }) => getPushKey(signal),
        enabled: state !== "checking" && state !== "unsupported",
    });
    const key = keyQuery.data;

    useEffect(() => {
        let active = true;
        pushWorker()
            .then((worker) => active && setState(worker === undefined ? "unsupported" : "syncing"))
            .catch(() => active && setState("unsupported"));
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        if (key === undefined || state !== "syncing") return;
        let active = true;
        syncPush(key)
            .then((on) => active && setState(on ? "on" : "off"))
            .catch(() => active && setState("off"));
        return () => {
            active = false;
        };
    }, [key, state]);

    async function toggle() {
        setBusy(true);
        setError("");
        try {
            if (state === "on") {
                await turnOffPush();
                setState("off");
            } else {
                await turnOnPush(key as string);
                setState("on");
            }
        } catch (err) {
            setError(err instanceof PushBlockedError ? t("push.blocked") : t("push.failed"));
        } finally {
            setBusy(false);
        }
    }

    let status: string;
    if (state === "unsupported") status = t("push.unsupported");
    else if (keyQuery.isError) status = t("push.loadFailed");
    else if (key === "") status = t("push.unavailable");
    else if (state === "checking" || state === "syncing") status = t("push.checking");
    else status = state === "on" ? t("push.on") : t("push.off");
    const canToggle = (state === "on" || state === "off") && Boolean(key);

    return (
        <div className="border-top pt-3 mt-3">
            <p className="mb-2" aria-live="polite">
                <strong>{t("push.thisDevice")}</strong> {status}
            </p>
            {canToggle && (
                <>
                    <SubmitButton
                        type="button"
                        variant={state === "on" ? "outline-secondary" : "primary"}
                        size="sm"
                        busy={busy}
                        busyLabel={t("push.switching")}
                        onClick={toggle}
                    >
                        {state === "on" ? t("push.turnOff") : t("push.turnOn")}
                    </SubmitButton>
                    <p className="text-body-secondary small mt-2 mb-0">{t("push.stayOn")}</p>
                </>
            )}
            {error && (
                <Alert variant="danger" className="mt-2 mb-0">
                    {error}
                </Alert>
            )}
        </div>
    );
}

export default PushDevice;
