import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { getPushKey, PushBlockedError, pushWorker, syncPush, turnOffPush, turnOnPush } from "../../../lib/push";
import { renderWithProviders } from "../../../test/utils";
import PushDevice from "./PushDevice";

vi.mock("../../../lib/push", async (importOriginal) => {
    const original = await importOriginal<typeof import("../../../lib/push")>();
    return {
        ...original,
        getPushKey: vi.fn(),
        pushWorker: vi.fn(),
        syncPush: vi.fn(),
        turnOnPush: vi.fn(),
        turnOffPush: vi.fn(),
    };
});

beforeEach(() => {
    (pushWorker as Mock).mockResolvedValue({});
    (getPushKey as Mock).mockResolvedValue("public-key");
    (syncPush as Mock).mockResolvedValue(false);
    (turnOnPush as Mock).mockResolvedValue(undefined);
    (turnOffPush as Mock).mockResolvedValue(undefined);
});

describe("PushDevice", () => {
    it("turns push notifications on for this device", async () => {
        const user = userEvent.setup();
        renderWithProviders(<PushDevice />);
        expect(await screen.findByText("push notifications are off.")).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Turn on for this device" }));

        expect(turnOnPush).toHaveBeenCalledWith("public-key");
        expect(await screen.findByText("push notifications are on.")).toBeInTheDocument();
    });

    it("turns them off again", async () => {
        (syncPush as Mock).mockResolvedValue(true);
        const user = userEvent.setup();
        renderWithProviders(<PushDevice />);
        await user.click(await screen.findByRole("button", { name: "Turn off for this device" }));

        expect(turnOffPush).toHaveBeenCalled();
        expect(await screen.findByText("push notifications are off.")).toBeInTheDocument();
    });

    it("explains blocked notifications", async () => {
        (turnOnPush as Mock).mockRejectedValue(new PushBlockedError());
        const user = userEvent.setup();
        renderWithProviders(<PushDevice />);
        await user.click(await screen.findByRole("button", { name: "Turn on for this device" }));

        expect(await screen.findByText(/Notifications are blocked for this site/)).toBeInTheDocument();
    });

    it("offers nothing while the server has push notifications off", async () => {
        (getPushKey as Mock).mockResolvedValue("");
        renderWithProviders(<PushDevice />);
        expect(await screen.findByText("push notifications are not set up on this server.")).toBeInTheDocument();
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("offers nothing without a service worker, e.g. on the development server", async () => {
        (pushWorker as Mock).mockResolvedValue(undefined);
        renderWithProviders(<PushDevice />);
        expect(await screen.findByText(/this browser can't receive push notifications/)).toBeInTheDocument();
        expect(getPushKey).not.toHaveBeenCalled();
    });
});
