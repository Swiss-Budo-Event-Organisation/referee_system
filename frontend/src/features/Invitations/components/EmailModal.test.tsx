import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "../../../test/axe";
import EmailModal, { EmailState } from "./EmailModal";

const email = {
    subject: "Invitation: Swiss Open (01.12.2030)",
    body: "Dear referees\n\nSee you there.",
    recipients: ["john@example.ch", "office@example.ch"],
    missing_email: [] as string[],
};

function renderModal(state: EmailState | null) {
    const onHide = vi.fn();
    render(<EmailModal state={state} onHide={onHide} />);
    return onHide;
}

function dialog() {
    return within(screen.getByRole("dialog", { name: "E-mail to send yourself" }));
}

describe("EmailModal", () => {
    it("is closed without a state", () => {
        renderModal(null);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("shows a loading indicator while the e-mail is made", () => {
        renderModal({ loading: true });
        expect(dialog().getByRole("status")).toHaveTextContent("Loading…");
        expect(dialog().queryByRole("textbox")).not.toBeInTheDocument();
    });

    it("shows why the e-mail could not be made", () => {
        renderModal({ errors: ["Choose a head referee.", "Choose a referee."] });
        expect(dialog().getByText("Choose a head referee.")).toBeInTheDocument();
        expect(dialog().getByText("Choose a referee.")).toBeInTheDocument();
        expect(dialog().queryByRole("textbox")).not.toBeInTheDocument();
    });

    it("shows the e-mail in read-only fields to copy", async () => {
        const user = userEvent.setup();
        const writeText = vi.spyOn(navigator.clipboard, "writeText");
        renderModal({ email });

        const subject = dialog().getByRole("textbox", { name: "Subject" });
        expect(subject).toHaveValue(email.subject);
        expect(subject).toHaveAttribute("readonly");
        const recipients = dialog().getByRole("textbox", { name: "Recipients" });
        expect(recipients).toHaveValue("john@example.ch, office@example.ch");
        expect(recipients).toHaveAccessibleDescription("Paste them into BCC, or To, of your e-mail.");
        expect(dialog().getByRole("textbox", { name: "Text" })).toHaveValue(email.body);
        expect(dialog().queryByText(/No e-mail address/)).not.toBeInTheDocument();
        await expectNoAxeViolations();

        await user.click(dialog().getByRole("button", { name: "Copy recipients" }));
        expect(writeText).toHaveBeenCalledWith("john@example.ch, office@example.ch");
        await user.click(dialog().getByRole("button", { name: "Copy text" }));
        expect(writeText).toHaveBeenLastCalledWith(email.body);
    });

    it("selects a field's text when it gets the focus", async () => {
        const user = userEvent.setup();
        renderModal({ email });
        const subject = dialog().getByRole("textbox", { name: "Subject" }) as HTMLInputElement;
        await user.click(subject);
        expect([subject.selectionStart, subject.selectionEnd]).toEqual([0, email.subject.length]);
    });

    it("names the referees without an e-mail address", () => {
        renderModal({ email: { ...email, missing_email: ["Jane Roe", "Joe Rex"] } });
        expect(dialog().getByText(/No e-mail address for: Jane Roe, Joe Rex\./)).toBeInTheDocument();
    });

    it("closes", async () => {
        const onHide = renderModal({ email });
        await userEvent.click(dialog().getAllByRole("button", { name: "Close" }).slice(-1)[0]);
        expect(onHide).toHaveBeenCalled();
    });
});
