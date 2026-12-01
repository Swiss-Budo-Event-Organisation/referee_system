import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { getRequest } from "../../../lib/api";
import { renderWithProviders } from "../../../test/utils";
import { grade } from "../test/fixtures";
import OwnGradesCard from "./OwnGradesCard";

vi.mock("../../../lib/api", () => {
    const api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    return { default: api, api, getRequest: vi.fn() };
});

function answer(grades: unknown) {
    (getRequest as Mock).mockImplementation(async (url: string) => {
        if (url !== "/api/grades/user/") throw new Error(`Unexpected request ${url}`);
        if (grades instanceof Error) throw grades;
        return grades;
    });
}

/** Renders the card and opens it. */
async function renderCard() {
    const { router } = renderWithProviders(<OwnGradesCard />, {
        routes: [{ path: "/events/:pk", element: <h1>Event page</h1> }],
    });
    await userEvent.click(screen.getByRole("button", { name: "Grades" }));
    return router;
}

describe("OwnGradesCard", () => {
    beforeEach(() => vi.clearAllMocks());

    it("is a collapsed card with a heading", () => {
        answer([]);
        renderWithProviders(<OwnGradesCard />);
        const toggle = within(screen.getByRole("heading", { level: 2, name: "Grades" })).getByRole("button");
        expect(toggle).toHaveAttribute("aria-expanded", "false");
    });

    it("shows a loading indicator while the grades load", async () => {
        (getRequest as Mock).mockReturnValue(new Promise(() => {}));
        await renderCard();
        expect(screen.getByRole("status")).toHaveTextContent("Loading…");
    });

    it("says when there are no grades yet", async () => {
        answer([]);
        await renderCard();
        expect(await screen.findByText("No grades yet.")).toBeInTheDocument();
    });

    it("links each grade to its event and names the exams held outside an event", async () => {
        answer([
            grade(),
            grade({
                id: 6,
                event: null,
                event_name: null,
                event_start: null,
                grade: null,
                entered_by_name: null,
                feedback_note: "Well prepared.",
            }),
        ]);
        const router = await renderCard();

        const [atEvent, exam] = await screen.findAllByRole("listitem");
        expect(within(atEvent).getByText("1 Dec 2030")).toBeInTheDocument();
        expect(atEvent).toHaveTextContent("Grade: 8.50 (entered by Hanna Head)");
        // Nothing to edit without the permission.
        expect(within(atEvent).queryByRole("textbox")).not.toBeInTheDocument();

        expect(within(exam).getByText("Examination")).toBeInTheDocument();
        expect(within(exam).queryByRole("link")).not.toBeInTheDocument();
        expect(exam).toHaveTextContent("Grade: none");
        expect(exam).toHaveTextContent("Note from the head referee: Well prepared.");

        await userEvent.click(within(atEvent).getByRole("link", { name: "Swiss Open" }));
        expect(await screen.findByRole("heading", { name: "Event page" })).toBeInTheDocument();
        expect(router.state.location.pathname).toBe("/events/1");
    });

    it("offers to load the grades again when they could not be loaded", async () => {
        answer(new Error("Network Error"));
        await renderCard();
        expect(await screen.findByText("Your grades could not be loaded.")).toBeInTheDocument();

        answer([grade()]);
        await userEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(await screen.findByRole("link", { name: "Swiss Open" })).toBeInTheDocument();
        expect(screen.queryByText("Your grades could not be loaded.")).not.toBeInTheDocument();
    });
});
