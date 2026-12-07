import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ComponentProps, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "../test/axe";
import MultiSelectDropdown from "./MultiSelectDropdown";

const options = [
    { value: 1, label: "National", level: 0 },
    { value: 2, label: "Region 1", level: 1 },
    { value: 3, label: "Region 2", level: 1 },
];

type Props = Partial<ComponentProps<typeof MultiSelectDropdown>>;

/** The dropdown in a form, keeping the selection as its users do. */
function Picker({ initial = [], onSubmit, ...props }: Props & { initial?: number[]; onSubmit?: () => void }) {
    const [selected, setSelected] = useState(initial);
    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                onSubmit?.();
            }}
        >
            <label htmlFor="categories">Categories</label>
            <MultiSelectDropdown
                id="categories"
                options={options}
                selected={selected}
                onChange={(next) => {
                    setSelected(next);
                    props.onChange?.(next);
                }}
                {...props}
            />
            <output aria-label="Selected">{selected.join(",")}</output>
        </form>
    );
}

function toggle() {
    return screen.getByRole("button", { name: "Categories" });
}

describe("MultiSelectDropdown", () => {
    it("shows the placeholder until something is chosen", async () => {
        render(
            <main>
                <Picker />
            </main>,
        );
        expect(toggle()).toHaveTextContent("Choose…");
        await expectNoAxeViolations();
    });

    it("takes its own placeholder", () => {
        render(<Picker placeholder="Any category" />);
        expect(toggle()).toHaveTextContent("Any category");
    });

    it("picks several options, keeping the menu open, and unpicks them", async () => {
        const user = userEvent.setup();
        render(<Picker />);
        await user.click(toggle());
        // The search field takes the focus.
        expect(screen.getByRole("combobox", { name: "Search…" })).toHaveFocus();

        await user.click(screen.getByRole("option", { name: "Region 2" }));
        await user.click(screen.getByRole("option", { name: "National" }));
        expect(screen.getByRole("option", { name: "National" })).toHaveAttribute("aria-selected", "true");
        expect(screen.getByRole("option", { name: "Region 1" })).toHaveAttribute("aria-selected", "false");
        expect(screen.getByLabelText("Selected")).toHaveTextContent("3,1");
        // In the order of the options, with their number.
        expect(toggle()).toHaveTextContent("2 selected: National, Region 2");

        await user.click(screen.getByRole("option", { name: "Region 2" }));
        expect(screen.getByLabelText("Selected")).toHaveTextContent(/^1$/);
        expect(toggle()).toHaveTextContent("1 selected: National");
    });

    it("indents nested options", async () => {
        const user = userEvent.setup();
        render(<Picker />);
        await user.click(toggle());
        const label = screen.getByText("Region 1");
        expect(label.style.getPropertyValue("--level")).toBe("1");
    });

    it("searches the options and picks the first match with Enter instead of submitting", async () => {
        const onSubmit = vi.fn();
        const user = userEvent.setup();
        render(<Picker onSubmit={onSubmit} searchPlaceholder="Search category…" />);
        await user.click(toggle());
        const search = screen.getByRole("combobox", { name: "Search category…" });

        await user.type(search, "REG");
        expect(screen.queryByRole("option", { name: "National" })).not.toBeInTheDocument();
        expect(screen.getAllByRole("option")).toHaveLength(2);
        await user.type(search, "{Enter}");
        expect(screen.getByLabelText("Selected")).toHaveTextContent(/^2$/);
        expect(onSubmit).not.toHaveBeenCalled();

        await user.clear(search);
        await user.type(search, "zurich{Enter}");
        expect(screen.getByText("No matches")).toBeInTheDocument();
        expect(screen.getByLabelText("Selected")).toHaveTextContent(/^2$/);
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it("forgets the search once closed", async () => {
        const user = userEvent.setup();
        render(<Picker />);
        await user.click(toggle());
        await user.type(screen.getByRole("combobox"), "zurich");
        await user.keyboard("{Escape}");
        await user.click(toggle());
        expect(screen.getByRole("combobox")).toHaveValue("");
        expect(screen.getAllByRole("option")).toHaveLength(3);
    });

    it("can be disabled", () => {
        render(<Picker disabled />);
        expect(toggle()).toBeDisabled();
    });

    it("tells assistive technology that it is required and invalid", () => {
        render(<Picker isInvalid aria-required aria-describedby="categories-help" />);
        expect(toggle()).toHaveClass("is-invalid");
        expect(toggle()).toHaveAttribute("aria-invalid", "true");
        // A button can't be aria-required, so it is described as required.
        expect(toggle()).toHaveAttribute("aria-describedby", "categories-required categories-help");
        expect(document.getElementById("categories-required")).toHaveTextContent("Required");
    });

    it("starts with the options already chosen", () => {
        render(<Picker initial={[2]} />);
        expect(toggle()).toHaveTextContent("1 selected: Region 1");
    });

    it("has no axe violations with the menu open", async () => {
        const user = userEvent.setup();
        render(
            <main>
                <Picker initial={[1]} />
            </main>,
        );
        await user.click(toggle());
        await user.keyboard("{ArrowDown}");
        await expectNoAxeViolations();
    });

    it("offers the options as a listbox named by the field, controlled by the search", async () => {
        const user = userEvent.setup();
        render(<Picker />);
        await user.click(toggle());
        const listbox = screen.getByRole("listbox", { name: "Categories" });
        expect(listbox).toHaveAttribute("aria-multiselectable", "true");
        const search = screen.getByRole("combobox", { name: "Search…" });
        expect(search).toHaveAttribute("aria-controls", listbox.id);
    });

    it("moves through the options with the arrow keys and picks the active one with Enter", async () => {
        const user = userEvent.setup();
        render(<Picker />);
        await user.click(toggle());
        const search = screen.getByRole("combobox");
        const active = () => document.getElementById(search.getAttribute("aria-activedescendant")!);
        expect(active()).toHaveTextContent("National");

        await user.keyboard("{ArrowDown}{ArrowDown}");
        expect(active()).toHaveTextContent("Region 2");
        expect(active()).toHaveClass("choice-active");
        await user.keyboard("{Enter}");
        expect(screen.getByLabelText("Selected")).toHaveTextContent(/^3$/);
        expect(search).toHaveFocus();

        // From the last option to the first and back.
        await user.keyboard("{ArrowDown}");
        expect(active()).toHaveTextContent("National");
        await user.keyboard("{ArrowUp}");
        expect(active()).toHaveTextContent("Region 2");
        await user.keyboard("{Enter}");
        expect(screen.getByLabelText("Selected")).toHaveTextContent(/^$/);
    });

    it("starts again at the first match when the search changes", async () => {
        const user = userEvent.setup();
        render(<Picker />);
        await user.click(toggle());
        await user.keyboard("{ArrowDown}{ArrowDown}");
        await user.type(screen.getByRole("combobox"), "reg");
        const search = screen.getByRole("combobox");
        expect(document.getElementById(search.getAttribute("aria-activedescendant")!)).toHaveTextContent("Region 1");
    });
});
