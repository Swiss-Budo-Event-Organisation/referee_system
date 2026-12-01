import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "../test/axe";
import { ConfirmModal } from "./ConfirmModal";

function renderModal(props: Partial<ComponentProps<typeof ConfirmModal>> = {}) {
    const handlers = { onConfirm: vi.fn(), onCancel: vi.fn(), onExtra: vi.fn() };
    render(
        <ConfirmModal
            show
            title="Delete the application?"
            body="The application is removed for good."
            confirmLabel="Delete"
            {...handlers}
            {...props}
        />,
    );
    const dialog = within(screen.getByRole("dialog", { name: props.title ?? "Delete the application?" }));
    return { dialog, ...handlers, user: userEvent.setup() };
}

describe("ConfirmModal", () => {
    it("asks with the title and the body, with the focus on Cancel", async () => {
        const { dialog } = renderModal();
        expect(dialog.getByText("The application is removed for good.")).toBeInTheDocument();
        await waitFor(() => expect(dialog.getByRole("button", { name: "Cancel" })).toHaveFocus());
        expect(dialog.getByRole("button", { name: "Delete" })).toHaveClass("btn-danger");
        await expectNoAxeViolations();
    });

    it("goes ahead only with the button naming the action", async () => {
        const { dialog, onConfirm, onCancel, user } = renderModal();
        await user.click(dialog.getByRole("button", { name: "Delete" }));
        expect(onConfirm).toHaveBeenCalledTimes(1);
        expect(onCancel).not.toHaveBeenCalled();
    });

    it("cancels with Cancel, the close button and Escape", async () => {
        const { dialog, onConfirm, onCancel, user } = renderModal();
        await user.click(dialog.getByRole("button", { name: "Cancel" }));
        await user.click(dialog.getByRole("button", { name: "Close" }));
        await user.keyboard("{Escape}");
        expect(onCancel).toHaveBeenCalledTimes(3);
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it("leaves out the body when there is none and takes another colour", () => {
        const { dialog } = renderModal({
            title: "Mark as sent?",
            body: undefined,
            confirmLabel: "Mark",
            variant: "primary",
        });
        expect(dialog.queryByText("The application is removed for good.")).not.toBeInTheDocument();
        expect(dialog.getByRole("button", { name: "Mark" })).toHaveClass("btn-primary");
    });

    it("offers a further action as the main button", async () => {
        const { dialog, onExtra, onConfirm, user } = renderModal({
            title: "Leave the page?",
            confirmLabel: "Leave without saving",
            extraLabel: "Save and leave",
        });
        const extra = dialog.getByRole("button", { name: "Save and leave" });
        expect(extra).toHaveClass("btn-primary");
        expect(dialog.getByRole("button", { name: "Leave without saving" })).toHaveClass("btn-outline-danger");
        await user.click(extra);
        expect(onExtra).toHaveBeenCalledTimes(1);
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it("shows that the action runs and blocks the buttons meanwhile", async () => {
        const { dialog, onConfirm, user } = renderModal({
            busy: true,
            busyLabel: "Deleting…",
            extraLabel: "Archive instead",
        });
        // Keeps the focus, so it is only marked as disabled.
        const busy = dialog.getByRole("button", { name: "Deleting…" });
        expect(busy).toHaveAttribute("aria-disabled", "true");
        await user.click(busy);
        expect(onConfirm).not.toHaveBeenCalled();
        expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
        expect(dialog.getByRole("button", { name: "Archive instead" })).toBeDisabled();
    });

    it("is not shown while show is false", () => {
        render(
            <ConfirmModal show={false} title="Delete?" confirmLabel="Delete" onConfirm={vi.fn()} onCancel={vi.fn()} />,
        );
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
});
