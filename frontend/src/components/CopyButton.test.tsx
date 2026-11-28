import { useRef } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CopyButton } from "./CopyButton";

function Field({ text }: { text: string }) {
    const ref = useRef<HTMLTextAreaElement>(null);
    return (
        <>
            <textarea ref={ref} aria-label="Text" readOnly value={text} />
            <CopyButton text={text} what="text" target={ref} />
        </>
    );
}

describe("CopyButton", () => {
    it("copies the text to the clipboard", async () => {
        const user = userEvent.setup();
        const writeText = vi.spyOn(navigator.clipboard, "writeText");
        render(<Field text="Dear referees" />);

        await user.click(screen.getByRole("button", { name: "Copy text" }));
        expect(writeText).toHaveBeenCalledWith("Dear referees");
        expect(await navigator.clipboard.readText()).toBe("Dear referees");
        expect(screen.getByRole("button", { name: "Copied text" })).toBeInTheDocument();
        expect(screen.getByRole("status")).toHaveTextContent("Copied");
    });

    it("selects the text when the clipboard can't be used", async () => {
        const user = userEvent.setup();
        vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("Denied"));
        render(<Field text="Dear referees" />);

        await user.click(screen.getByRole("button", { name: "Copy text" }));
        const field = screen.getByRole("textbox", { name: "Text" }) as HTMLTextAreaElement;
        expect(field).toHaveFocus();
        expect([field.selectionStart, field.selectionEnd]).toEqual([0, "Dear referees".length]);
        expect(screen.getByRole("status")).toHaveTextContent("Press Ctrl+C to copy");
        expect(screen.getByRole("button", { name: "Copy text" })).toBeInTheDocument();
    });

    it("asks to use the menu on touch devices", async () => {
        const user = userEvent.setup();
        vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("Denied"));
        const matchMedia = window.matchMedia;
        window.matchMedia = (query: string) =>
            ({ matches: query === "(pointer: coarse)", media: query }) as MediaQueryList;
        try {
            render(<Field text="Dear referees" />);
            await user.click(screen.getByRole("button", { name: "Copy text" }));
            expect(screen.getByRole("status")).toHaveTextContent("Text selected – use Copy from the menu");
        } finally {
            window.matchMedia = matchMedia;
        }
    });
});
