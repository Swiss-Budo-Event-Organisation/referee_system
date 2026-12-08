import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import api, { getRequest } from "../../../lib/api";
import { expectNoAxeViolations } from "../../../test/axe";
import { renderWithProviders } from "../../../test/utils";
import { grade } from "../test/fixtures";
import EventGrades from "./EventGrades";

vi.mock("../../../lib/api", () => {
    const api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    return { default: api, api, getRequest: vi.fn() };
});

function renderGrades() {
    return renderWithProviders(
        <main>
            <EventGrades event={1} />
        </main>,
        { toasts: true },
    );
}

function answer(grades: unknown) {
    (getRequest as Mock).mockImplementation(async (url: string) => {
        if (url !== "/api/events/1/grades/") throw new Error(`Unexpected request ${url}`);
        if (grades instanceof Error) throw grades;
        return grades;
    });
}

describe("EventGrades", () => {
    beforeEach(() => vi.clearAllMocks());

    it("shows a loading indicator until the grades are there", async () => {
        let resolve: (value: unknown) => void = () => {};
        (getRequest as Mock).mockReturnValue(new Promise((done) => (resolve = done)));
        renderGrades();
        expect(screen.getByRole("status")).toHaveTextContent("Loading…");
        resolve([grade()]);
        expect(await screen.findByRole("heading", { level: 2, name: "Grades" })).toBeInTheDocument();
        expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    it("shows nothing before there are grades", async () => {
        answer([]);
        const { container } = renderGrades();
        await waitFor(() => expect(getRequest).toHaveBeenCalled());
        await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
        expect(container.querySelector("main")).toBeEmptyDOMElement();
    });

    it("lists the grades with what the user may read", async () => {
        answer([
            grade({
                feedback_note: "Clear signals.",
                personal_note: "Ask about the final.",
                examinations: [{ id: 1, license: 2, license_name: "National B", date: "2030-12-01", passed: true }],
            }),
            grade({ id: 6, referee: 9, referee_name: "Eva Exam", grade: null, entered_by_name: null }),
        ]);
        renderGrades();

        const [anna, eva] = await screen.findAllByRole("listitem");
        expect(anna).toHaveTextContent("Anna Arm8.50");
        expect(within(anna).getByText("Entered by Hanna Head")).toBeInTheDocument();
        expect(within(anna).getByText("Counts for the exam: National B")).toBeInTheDocument();
        expect(within(anna).getByText("Note from the head referee:").parentElement).toHaveTextContent(
            "Note from the head referee: Clear signals.",
        );
        expect(within(anna).getByText("Your personal note:").parentElement).toHaveTextContent(
            "Your personal note: Ask about the final.",
        );
        // Without the permission, no administrative note to edit.
        expect(within(anna).queryByLabelText("Administrative note")).not.toBeInTheDocument();

        expect(eva).toHaveTextContent("Eva ExamNo grade");
        expect(within(eva).queryByText(/Entered by/)).not.toBeInTheDocument();
        expect(within(eva).queryByText(/Note from the head referee/)).not.toBeInTheDocument();
        await expectNoAxeViolations();
    });

    it("saves the administrative note for those who may edit it", async () => {
        answer([grade({ admin_note: "", can_edit_admin_note: true })]);
        (api.patch as Mock).mockResolvedValue({ data: grade({ admin_note: "Ready for B." }) });
        const user = userEvent.setup();
        renderGrades();

        const note = await screen.findByLabelText("Administrative note");
        expect(note).toHaveAccessibleDescription(/Only admins, head referees and members of the commission/);
        const save = screen.getByRole("button", { name: "Save Administrative note" });
        expect(save).toBeDisabled();
        await user.type(note, "Ready for B.");
        await user.click(save);

        expect(api.patch).toHaveBeenCalledWith("/api/grades/5/", { admin_note: "Ready for B." });
        expect(await screen.findByText("Administrative note saved.")).toBeInTheDocument();
        await expectNoAxeViolations();
    });

    it("tells when the note could not be saved", async () => {
        answer([grade({ admin_note: "", can_edit_admin_note: true })]);
        (api.patch as Mock).mockRejectedValue(new Error("Network Error"));
        const user = userEvent.setup();
        renderGrades();

        await user.type(await screen.findByLabelText("Administrative note"), "Ready.");
        await user.click(screen.getByRole("button", { name: "Save Administrative note" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Administrative note could not be saved.");
    });

    it("deletes a grade after asking, for those who may", async () => {
        answer([grade({ can_delete: true }), grade({ id: 6, referee: 9, referee_name: "Eva Exam" })]);
        (api.delete as Mock).mockResolvedValue({ data: null });
        const user = userEvent.setup();
        renderGrades();

        const [anna, eva] = await screen.findAllByRole("listitem");
        expect(within(eva).queryByRole("button", { name: /Delete/ })).not.toBeInTheDocument();
        await user.click(within(anna).getByRole("button", { name: "Delete Anna Arm" }));
        const dialog = await screen.findByRole("dialog", { name: "Delete the grade of Anna Arm?" });
        expect(dialog).toHaveTextContent("The administrators can restore it within a year.");
        await user.click(within(dialog).getByRole("button", { name: "Delete" }));

        expect(api.delete).toHaveBeenCalledWith("/api/grades/5/");
        expect(await screen.findByText("Grade deleted.")).toBeInTheDocument();
        await expectNoAxeViolations();
    });

    it("tells when the grade could not be deleted", async () => {
        answer([grade({ can_delete: true })]);
        (api.delete as Mock).mockRejectedValue(new Error("Network Error"));
        const user = userEvent.setup();
        renderGrades();

        await user.click(await screen.findByRole("button", { name: "Delete Anna Arm" }));
        await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("The grade could not be deleted.");
    });

    it("offers to load the grades again when they could not be loaded", async () => {
        answer(new Error("Network Error"));
        const user = userEvent.setup();
        renderGrades();

        expect(await screen.findByText("The grades of the event could not be loaded.")).toBeInTheDocument();
        answer([grade()]);
        await user.click(screen.getByRole("button", { name: "Try again" }));
        expect(await screen.findByText("Anna Arm")).toBeInTheDocument();
        expect(screen.queryByText("The grades of the event could not be loaded.")).not.toBeInTheDocument();
    });
});
