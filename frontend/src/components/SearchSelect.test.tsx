import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ComponentProps, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "../test/axe";
import SearchSelect from "./SearchSelect";

const options = [
    { value: 1, label: "Anna Müller" },
    { value: 2, label: "François Dubois" },
    { value: 3, label: "Hans Meier" },
];

type Props = Partial<ComponentProps<typeof SearchSelect>>;

/** The select in a form, keeping the choice as its users do. */
function Picker({ onSubmit, ...props }: Props & { onSubmit?: () => void }) {
    const [value, setValue] = useState<number | null>(null);
    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                onSubmit?.();
            }}
        >
            <label htmlFor="referee">Referee</label>
            <SearchSelect id="referee" options={options} value={value} onChange={setValue} {...props} />
            <output aria-label="Chosen">{value ?? ""}</output>
        </form>
    );
}

function toggle() {
    return screen.getByRole("button", { name: "Referee" });
}

function search() {
    return screen.getByRole("combobox", { name: "Search…" });
}

describe("SearchSelect", () => {
    it("shows the placeholder until an option is chosen", async () => {
        render(
            <main>
                <Picker placeholder="Choose a referee…" />
            </main>,
        );
        expect(toggle()).toHaveTextContent("Choose a referee…");
        await expectNoAxeViolations();
    });

    it("chooses an option with a click, closing the menu", async () => {
        const user = userEvent.setup();
        render(
            <main>
                <Picker />
            </main>,
        );
        await user.click(toggle());
        expect(search()).toHaveFocus();
        await user.click(screen.getByRole("option", { name: "Hans Meier" }));
        expect(screen.getByLabelText("Chosen")).toHaveTextContent("3");
        expect(toggle()).toHaveTextContent("Hans Meier");
        expect(toggle()).toHaveAttribute("aria-expanded", "false");
        expect(toggle()).toHaveFocus();

        // The chosen option is marked when the menu opens again.
        await user.click(toggle());
        expect(screen.getByRole("option", { name: "Hans Meier" })).toHaveAttribute("aria-selected", "true");
        expect(screen.getByRole("option", { name: "Anna Müller" })).toHaveAttribute("aria-selected", "false");
        await expectNoAxeViolations();
    });

    it("filters the options, ignoring case and accents", async () => {
        const user = userEvent.setup();
        render(<Picker />);
        await user.click(toggle());
        await user.type(search(), "MULLER");
        expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Anna Müller"]);

        await user.clear(search());
        await user.type(search(), "francois");
        expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["François Dubois"]);

        await user.type(search(), "x");
        expect(screen.queryByRole("option")).not.toBeInTheDocument();
        expect(screen.getByText("No matches")).toBeInTheDocument();
    });

    it("chooses with the arrow keys and Enter, without submitting the form", async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn();
        render(<Picker onSubmit={onSubmit} />);
        await user.click(toggle());
        await user.type(search(), "a");
        // Anna, François and Hans all have an "a"; the first is active.
        expect(search()).toHaveAttribute("aria-activedescendant", "referee-option-1");
        await user.keyboard("{ArrowDown}{ArrowDown}");
        expect(search()).toHaveAttribute("aria-activedescendant", "referee-option-3");
        await user.keyboard("{ArrowDown}");
        expect(search()).toHaveAttribute("aria-activedescendant", "referee-option-1");
        await user.keyboard("{ArrowUp}{Enter}");
        expect(screen.getByLabelText("Chosen")).toHaveTextContent("3");
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it("forgets the search when the menu closes", async () => {
        const user = userEvent.setup();
        render(<Picker />);
        await user.click(toggle());
        await user.type(search(), "hans");
        await user.keyboard("{Escape}");
        await user.click(toggle());
        expect(search()).toHaveValue("");
        expect(screen.getAllByRole("option")).toHaveLength(3);
    });

    it("can be disabled", () => {
        render(<Picker disabled />);
        expect(toggle()).toBeDisabled();
    });
});
