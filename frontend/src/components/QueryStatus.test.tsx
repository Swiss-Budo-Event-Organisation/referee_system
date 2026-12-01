import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import QueryStatus from "./QueryStatus";

type Query = Parameters<typeof QueryStatus<string>>[0]["query"];

function query(state: Partial<Query>): Query {
    return { data: undefined, isLoading: false, isError: false, error: null, refetch: vi.fn(), ...state };
}

function failed(status?: number): Query {
    const error = Object.assign(new Error("Failed"), { isAxiosError: true, response: status && { status } });
    return query({ isError: true, error });
}

function show(q: Query, forbidden?: string) {
    return render(
        <MemoryRouter>
            <QueryStatus query={q} title="Event" loadError="The event could not be loaded." forbidden={forbidden}>
                {(data) => <p>Loaded {data}</p>}
            </QueryStatus>
        </MemoryRouter>,
    );
}

describe("QueryStatus", () => {
    it("shows the page once loaded", () => {
        show(query({ data: "Swiss Open" }));
        expect(screen.getByText("Loaded Swiss Open")).toBeInTheDocument();
    });

    it("shows the loading indicator", () => {
        show(query({ isLoading: true }));
        expect(screen.getByRole("status")).toBeInTheDocument();
        expect(screen.queryByText(/Loaded/)).not.toBeInTheDocument();
    });

    it("shows the page not found for a 404", () => {
        show(failed(404));
        expect(screen.getByRole("heading", { level: 1, name: "Page not found" })).toBeInTheDocument();
    });

    it("explains a 403 under the page's title", () => {
        show(failed(403), "You may not see this event.");
        expect(screen.getByRole("heading", { level: 1, name: "Event" })).toBeInTheDocument();
        expect(screen.getByText("You may not see this event.")).toBeInTheDocument();
    });

    it("offers to try again after other errors, also a 403 without an explanation", async () => {
        const q = failed(403);
        show(q);
        expect(screen.getByRole("heading", { level: 1, name: "Event" })).toBeInTheDocument();
        expect(screen.getByText("The event could not be loaded.")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(q.refetch).toHaveBeenCalled();
    });
});
