import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import api, { getRequest } from "../../lib/api";
import { expectNoAxeViolations } from "../../test/axe";
import { logIn, mockAppRequests, renderApp, responses } from "../../test/app";
import { eventSearchQuery, NO_CRITERIA } from "./utils/EventSearch";

vi.mock("../../lib/api", () => {
    const api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    return { default: api, api, getRequest: vi.fn() };
});

const location = { id: 1, name: "Dojo Bern", description: "", address: 1 };
const found = [
    {
        id: 1,
        name: "Swiss Open",
        location,
        start: "2030-12-01T09:00:00+01:00",
        end: null,
        status: 0,
        categories: ["National"],
        can_edit: true,
        can_delete: true,
    },
    {
        id: 2,
        name: "Old Cup",
        location,
        start: "2029-12-01T09:00:00+01:00",
        end: null,
        status: -1,
        categories: ["Region 1"],
        can_edit: true,
        can_delete: true,
    },
];

/** The user may delete events, and the search answers with `found`. */
function mayDelete(results: unknown = found) {
    const original = (getRequest as Mock).getMockImplementation()!;
    (getRequest as Mock).mockImplementation(async (url: string, signal: AbortSignal) => {
        if (url === "/api/user/7/") {
            const user = responses[url] as { permissions: string[] };
            return { ...user, permissions: [...user.permissions, "competition.delete_event"] };
        }
        if (url.startsWith("/api/events/search/")) return results;
        return original(url, signal);
    });
}

beforeEach(mockAppRequests);

describe("eventSearchQuery", () => {
    it("leaves out the criteria not set", () => {
        expect(eventSearchQuery(NO_CRITERIA)).toBe("");
        expect(
            eventSearchQuery({
                start_after: "2030-01-01",
                start_before: "",
                location: " bern ",
                status: [0, -1],
                category: [2],
            }),
        ).toBe("?start_after=2030-01-01&location=bern&status=0&status=-1&category=2");
    });
});

describe("the event search", () => {
    it("shows no events until searched, then the events found", async () => {
        mayDelete();
        logIn();
        const { container } = renderApp("/events/search");
        const user = userEvent.setup();

        expect(await screen.findByRole("heading", { level: 1, name: "Search events" })).toBeInTheDocument();
        await screen.findByRole("button", { name: /Search$/ });
        expect(screen.queryByRole("table")).not.toBeInTheDocument();
        expect(getRequest).not.toHaveBeenCalledWith(expect.stringMatching("/api/events/search/"), expect.anything());

        fireEvent.change(screen.getByLabelText("Taking place from"), { target: { value: "2029-01-01" } });
        await user.type(screen.getByLabelText("Location"), "bern");
        await user.click(screen.getByRole("button", { name: /Search$/ }));

        const table = await screen.findByRole("table");
        expect(getRequest).toHaveBeenCalledWith(
            "/api/events/search/?start_after=2029-01-01&location=bern",
            expect.anything(),
        );
        expect(screen.getByText("2 events found.")).toBeInTheDocument();
        const rows = within(table).getAllByRole("row");
        expect(within(rows[1]).getByText("Active")).toBeInTheDocument();
        expect(within(rows[1]).getByRole("link", { name: "Edit: Swiss Open" })).toHaveAttribute(
            "href",
            "/events/1/edit",
        );
        expect(within(rows[2]).getByText("Archived")).toBeInTheDocument();
        expect(within(rows[2]).queryByRole("link", { name: /Edit/ })).not.toBeInTheDocument();
        await expectNoAxeViolations(container);
    });

    it("archives, reactivates and deletes events", async () => {
        (api.patch as Mock).mockResolvedValue({ data: {} });
        (api.delete as Mock).mockResolvedValue({ data: null });
        mayDelete();
        logIn();
        renderApp("/events/search");
        const user = userEvent.setup();
        await user.click(await screen.findByRole("button", { name: /Search$/ }));
        await screen.findByRole("table");

        await user.click(screen.getByRole("button", { name: "Archive: Swiss Open" }));
        let dialog = await screen.findByRole("dialog", { name: "Archive Swiss Open?" });
        await user.click(within(dialog).getByRole("button", { name: "Archive event" }));
        await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/api/events/1/status/", { status: -1 }));
        expect(await screen.findByText("Swiss Open was archived.")).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: "Reactivate: Old Cup" }));
        await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/api/events/2/status/", { status: 0 }));

        await user.click(screen.getByRole("button", { name: "Delete: Old Cup" }));
        dialog = await screen.findByRole("dialog", { name: "Delete Old Cup?" });
        await user.click(within(dialog).getByRole("button", { name: "Delete event" }));
        await waitFor(() => expect(api.delete).toHaveBeenCalledWith("/api/events/2/edit/"));
    });

    it("says when nothing is found", async () => {
        mayDelete([]);
        logIn();
        renderApp("/events/search");
        await userEvent.setup().click(await screen.findByRole("button", { name: /Search$/ }));
        expect(await screen.findByText("0 events found.")).toBeInTheDocument();
    });

    it("is refused without the permission to delete events", async () => {
        logIn();
        renderApp("/events/search");
        expect(await screen.findByText(/Only those who may delete events/)).toBeInTheDocument();
    });
});
