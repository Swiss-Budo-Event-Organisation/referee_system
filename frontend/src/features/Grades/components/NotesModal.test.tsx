import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "../../../test/axe";
import { grade, row } from "../test/fixtures";
import { GradeFormRow } from "../utils/Attendance";
import NotesModal from "./NotesModal";

const licenses = [
    { id: 1, name: "Regional" },
    { id: 2, name: "National B" },
    { id: 3, name: "National A" },
];

const entry: GradeFormRow = {
    application: 11,
    grade: "8",
    feedbackNote: "Clear signals.",
    adminNote: "",
    exam: { result: "", license: 2 },
};

const candidate = row({ application: 12, name: "Eva Exam", role: "exam_candidate", next_license: 2 });

function renderModal(props: Partial<ComponentProps<typeof NotesModal>> = {}) {
    const onApply = vi.fn();
    const onHide = vi.fn();
    render(
        <NotesModal
            row={row()}
            entry={entry}
            canEditAdminNote={false}
            licenses={licenses}
            examinable={[]}
            onApply={onApply}
            onHide={onHide}
            {...props}
        />,
    );
    const dialog = within(screen.getByRole("dialog", { name: /^Notes for/ }));
    return { dialog, onApply, onHide, user: userEvent.setup() };
}

describe("NotesModal", () => {
    it("edits the note to the referee and the administrative note, and applies them", async () => {
        const { dialog, onApply, user } = renderModal({
            row: row({ grade: grade() }),
            canEditAdminNote: true,
        });
        expect(screen.getByRole("dialog", { name: "Notes for Anna Arm" })).toBeInTheDocument();
        expect(dialog.getByText("Grade entered by Hanna Head")).toBeInTheDocument();

        const feedback = dialog.getByLabelText("Note to Anna Arm");
        expect(feedback).toHaveValue("Clear signals.");
        expect(feedback).toHaveAccessibleDescription(/The referee, the head referees/);
        await user.type(feedback, " Good positioning.");
        await user.type(dialog.getByLabelText("Administrative note"), "Ready for B.");
        // Not an exam candidate.
        expect(dialog.queryByRole("group", { name: "Exam" })).not.toBeInTheDocument();
        await expectNoAxeViolations();

        await user.click(dialog.getByRole("button", { name: "Apply" }));
        expect(onApply).toHaveBeenCalledWith({
            ...entry,
            feedbackNote: "Clear signals. Good positioning.",
            adminNote: "Ready for B.",
        });
    });

    it("drops the changes on cancel", async () => {
        const { dialog, onApply, onHide, user } = renderModal();
        await user.type(dialog.getByLabelText("Note to Anna Arm"), " More.");
        await user.click(dialog.getByRole("button", { name: "Cancel" }));
        expect(onHide).toHaveBeenCalled();
        expect(onApply).not.toHaveBeenCalled();
    });

    it("offers only the notes the user may write", () => {
        const { dialog } = renderModal({ row: row({ can_grade: false }) });
        expect(dialog.queryByLabelText(/^Note to/)).not.toBeInTheDocument();
        expect(dialog.queryByLabelText("Administrative note")).not.toBeInTheDocument();
        expect(dialog.queryByText(/Grade entered by/)).not.toBeInTheDocument();
    });

    it("lets examiners choose the license of an exam among those they examine", async () => {
        const { dialog, onApply, user } = renderModal({ row: candidate, examinable: [2, 3] });
        const exam = within(dialog.getByRole("group", { name: "Exam" }));
        const license = exam.getByLabelText("License");
        expect(license).toHaveValue("2");
        expect(
            within(license)
                .getAllByRole("option")
                .map((o) => o.textContent),
        ).toEqual(["National B", "National A"]);
        expect(license).toHaveAccessibleDescription(/The next higher license by default/);

        await user.selectOptions(license, "National A");
        await user.click(dialog.getByRole("button", { name: "Apply" }));
        expect(onApply).toHaveBeenCalledWith({ ...entry, exam: { result: "", license: 3 } });
    });

    it("shows a license the user doesn't examine without letting them pick it again", () => {
        const { dialog } = renderModal({ row: candidate, examinable: [3] });
        const license = dialog.getByLabelText("License");
        expect(license).toHaveValue("2");
        expect(within(license).getByRole("option", { name: "National B" })).toBeDisabled();
        expect(within(license).getByRole("option", { name: "National A" })).toBeEnabled();
        expect(within(license).queryByRole("option", { name: "Regional" })).not.toBeInTheDocument();
        expect(license).toHaveAccessibleDescription("Only examiners of this license can record the exam.");
    });

    it("leaves out the exam for those who examine nothing", () => {
        renderModal({ row: candidate, examinable: [] });
        expect(screen.queryByRole("group", { name: "Exam" })).not.toBeInTheDocument();
    });

    it("leaves out the exam of a candidate the user can't grade", () => {
        renderModal({ row: { ...candidate, can_grade: false }, examinable: [2] });
        expect(screen.queryByRole("group", { name: "Exam" })).not.toBeInTheDocument();
    });
});
