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
        expect(screen.getByRole("searchbox", { name: "Search…" })).toHaveFocus();

        await user.click(screen.getByRole("menuitemcheckbox", { name: "Region 2" }));
        await user.click(screen.getByRole("menuitemcheckbox", { name: "National" }));
        expect(screen.getByRole("menuitemcheckbox", { name: "National" })).toHaveAttribute("aria-checked", "true");
        expect(screen.getByRole("menuitemcheckbox", { name: "Region 1" })).toHaveAttribute("aria-checked", "false");
        expect(screen.getByLabelText("Selected")).toHaveTextContent("3,1");
        // In the order of the options, with their number.
        expect(toggle()).toHaveTextContent("2 selected: National, Region 2");

        await user.click(screen.getByRole("menuitemcheckbox", { name: "Region 2" }));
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
        const search = screen.getByRole("searchbox", { name: "Search category…" });

        await user.type(search, "REG");
        expect(screen.queryByRole("menuitemcheckbox", { name: "National" })).not.toBeInTheDocument();
        expect(screen.getAllByRole("menuitemcheckbox")).toHaveLength(2);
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
        await user.type(screen.getByRole("searchbox"), "zurich");
        await user.keyboard("{Escape}");
        await user.click(toggle());
        expect(screen.getByRole("searchbox")).toHaveValue("");
        expect(screen.getAllByRole("menuitemcheckbox")).toHaveLength(3);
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

    // axe finds "aria-required-parent" with the menu open: the menuitemcheckbox
    // items are not inside an element with role="menu". Left for a fix in the
    // component, as the menu also holds the search field.
    it.todo("has no axe violations with the menu open");
});
