import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider, useNavigate } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { useConfirm } from "./useConfirm";
import { useUnsavedChangesGuard } from "./useUnsavedChangesGuard";

function Form({ texts }: { texts?: { title: string; body: string } }) {
    const { confirm, dialog } = useConfirm();
    const navigate = useNavigate();
    const { allowLeaving } = useUnsavedChangesGuard(true, confirm, undefined, texts);
    return (
        <>
            <button onClick={() => navigate("/elsewhere")}>Leave</button>
            <button
                onClick={() => {
                    allowLeaving();
                    navigate("/elsewhere");
                }}
            >
                Save and go
            </button>
            {dialog}
        </>
    );
}

function renderForm(texts?: { title: string; body: string }) {
    const router = createMemoryRouter(
        [
            { path: "/form", element: <Form texts={texts} /> },
            { path: "/elsewhere", element: <h1>Elsewhere</h1> },
        ],
        { initialEntries: ["/form"] },
    );
    render(<RouterProvider router={router} />);
    return router;
}

describe("useUnsavedChangesGuard", () => {
    it("asks before leaving with changes", async () => {
        const router = renderForm();
        await userEvent.click(screen.getByRole("button", { name: "Leave" }));
        const dialog = await screen.findByRole("dialog", { name: "Leave without saving?" });
        await userEvent.click(within(dialog).getByRole("button", { name: "Discard changes" }));
        expect(await screen.findByRole("heading", { name: "Elsewhere" })).toBeInTheDocument();
        expect(router.state.location.pathname).toBe("/elsewhere");
    });

    it("asks in the given words", async () => {
        renderForm({ title: "Discard your changes?", body: "The event is not saved." });
        await userEvent.click(screen.getByRole("button", { name: "Leave" }));
        const dialog = await screen.findByRole("dialog", { name: "Discard your changes?" });
        expect(within(dialog).getByText("The event is not saved.")).toBeInTheDocument();
    });

    it("lets the way out after saving pass", async () => {
        const router = renderForm();
        await userEvent.click(screen.getByRole("button", { name: "Save and go" }));
        expect(await screen.findByRole("heading", { name: "Elsewhere" })).toBeInTheDocument();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(router.state.location.pathname).toBe("/elsewhere");
    });
});
