import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import api, { getRequest } from "../../../lib/api";
import { expectNoAxeViolations } from "../../../test/axe";
import { profile } from "../test/fixtures";
import UserList from "./UserList";

vi.mock("../../../lib/api", () => {
    const api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    return { default: api, api, getRequest: vi.fn() };
});

const MANAGED = {
    id: 2,
    username: "beat",
    first_name: "Beat",
    last_name: "Keller",
    email: "beat@example.com",
    phone: "031 000 00 00",
    mobile: "",
    dob: null,
};

let profiles: ReturnType<typeof profile>[];

function apiError(status: number, data: unknown) {
    return Object.assign(new Error("Request failed"), { isAxiosError: true, response: { status, data } });
}

beforeEach(() => {
    vi.clearAllMocks();
    profiles = [
        profile(1, "Anna Muster", { can_change: true }),
        profile(2, "Beat Keller", { can_change: true, can_delete: true }),
    ];
    (getRequest as Mock).mockImplementation(async (url: string) => {
        if (url === "/api/profiles/") return profiles;
        if (url === "/api/users/2/manage/") return MANAGED;
        throw new Error(`Unexpected request ${url}`);
    });
});

function renderList() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <MemoryRouter>
                <main>
                    <UserList />
                </main>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

describe("Managing users from the list", () => {
    it("shows no actions to those who may not manage users", async () => {
        profiles = [profile(1, "Anna Muster"), profile(2, "Beat Keller")];
        renderList();
        await screen.findByRole("rowheader", { name: /Anna Muster/ });
        expect(screen.queryByRole("button", { name: /Edit/ })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Delete/ })).not.toBeInTheDocument();
        expect(screen.queryByRole("columnheader", { name: "Actions" })).not.toBeInTheDocument();
    });

    it("shows only the actions the user may take", async () => {
        renderList();
        await screen.findByRole("rowheader", { name: /Anna Muster/ });
        expect(screen.getByRole("button", { name: "Edit Anna Muster" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Delete Anna Muster" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Delete Beat Keller" })).toBeInTheDocument();
    });

    it("edits a user in a modal", async () => {
        (api.patch as Mock).mockResolvedValue({ data: MANAGED });
        const user = userEvent.setup();
        renderList();
        await user.click(await screen.findByRole("button", { name: "Edit Beat Keller" }));

        const dialog = within(await screen.findByRole("dialog", { name: "Edit Beat Keller" }));
        // Unshared details are there to edit.
        expect(await dialog.findByLabelText("Phone number")).toHaveValue("031 000 00 00");
        await expectNoAxeViolations(document.body);
        await user.clear(dialog.getByLabelText("First name"));
        await user.type(dialog.getByLabelText("First name"), "Beatrice");
        await user.type(dialog.getByLabelText("Mobile phone number"), "079 111 11 11");
        await user.click(dialog.getByRole("button", { name: "Save" }));

        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
        expect(api.patch).toHaveBeenCalledWith("/api/users/2/manage/", {
            username: "beat",
            first_name: "Beatrice",
            last_name: "Keller",
            email: "beat@example.com",
            phone: "031 000 00 00",
            mobile: "079 111 11 11",
            dob: null,
        });
    });

    it("shows the errors of a refused edit at their fields", async () => {
        (api.patch as Mock).mockRejectedValue(apiError(400, { email: ["This e-mail address is already in use."] }));
        const user = userEvent.setup();
        renderList();
        await user.click(await screen.findByRole("button", { name: "Edit Beat Keller" }));
        const dialog = within(await screen.findByRole("dialog"));
        await dialog.findByLabelText("E-mail address");
        await user.click(dialog.getByRole("button", { name: "Save" }));

        expect(await dialog.findByText("This e-mail address is already in use.")).toBeInTheDocument();
        expect(dialog.getByLabelText("E-mail address")).toHaveAttribute("aria-invalid", "true");
        expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("deletes a user after asking", async () => {
        (api.delete as Mock).mockResolvedValue({ status: 204 });
        const user = userEvent.setup();
        renderList();
        await user.click(await screen.findByRole("button", { name: "Delete Beat Keller" }));

        const dialog = within(await screen.findByRole("dialog", { name: "Delete Beat Keller?" }));
        expect(dialog.getByText(/cannot be undone/)).toBeInTheDocument();
        await user.click(dialog.getByRole("button", { name: "Delete" }));

        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
        expect(api.delete).toHaveBeenCalledWith("/api/users/2/manage/");
    });

    it("explains why a user could not be deleted", async () => {
        (api.delete as Mock).mockRejectedValue(
            apiError(409, { detail: "Beat Keller cannot be deleted while inviting these competitions: Swiss Open." }),
        );
        const user = userEvent.setup();
        renderList();
        await user.click(await screen.findByRole("button", { name: "Delete Beat Keller" }));
        const dialog = within(await screen.findByRole("dialog"));
        await user.click(dialog.getByRole("button", { name: "Delete" }));

        expect(await dialog.findByRole("alert")).toHaveTextContent("inviting these competitions: Swiss Open");
        expect(screen.getByRole("dialog")).toBeInTheDocument();
    });
});
