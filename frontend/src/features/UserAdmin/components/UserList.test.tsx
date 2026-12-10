import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { getRequest } from "../../../lib/api";
import { expectNoAxeViolations } from "../../../test/axe";
import { renderWithProviders } from "../../../test/utils";
import { profile } from "../test/fixtures";
import UserList from "./UserList";

vi.mock("../../../lib/api", () => {
    const api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    return { default: api, api, getRequest: vi.fn() };
});

const PROFILES = [
    profile(1, "Anna Muster", {
        highest_license: { id: 3, name: "National A" },
        email: "anna@example.com",
        mobile: "079 123 45 67",
    }),
    profile(2, "Beat Keller", {
        highest_license: { id: 5, name: "Regional" },
        address: { street: "Hof", house_number: "2", area_code: "3600", city: "Thun", country: "" },
    }),
    profile(3, "carla"),
];

beforeEach(() => {
    (getRequest as Mock).mockReset();
    (getRequest as Mock).mockImplementation(async (url: string) => {
        if (url !== "/api/profiles/") throw new Error(`Unexpected request ${url}`);
        return PROFILES;
    });
});

function renderList() {
    return renderWithProviders(
        <main>
            <UserList />
        </main>,
        { route: "*" },
    );
}

const row = (name: string) => within(screen.getByRole("rowheader", { name: new RegExp(name) }).closest("tr")!);

describe("UserList", () => {
    it("lists the users with their highest license and what they share", async () => {
        const { container } = renderList();
        expect(await screen.findByRole("rowheader", { name: /Anna Muster/ })).toBeInTheDocument();
        expect(screen.getAllByRole("row")).toHaveLength(4);

        const anna = row("Anna Muster");
        // A license is information, not a status: neutral grey, not the blue of "waiting".
        expect(anna.getByText("National A")).toHaveClass("text-bg-secondary");
        expect(anna.getByRole("link", { name: "anna@example.com" })).toHaveAttribute("href", "mailto:anna@example.com");
        expect(anna.getByRole("link", { name: "079 123 45 67" })).toHaveAttribute("href", "tel:0791234567");
        expect(anna.getAllByText("Not shared")).toHaveLength(2);

        expect(row("Beat Keller").getByText("Hof 2, 3600 Thun")).toBeInTheDocument();
        // Without a name the username is shown, only once.
        const carla = row("carla");
        expect(carla.getByText("No license")).toBeInTheDocument();
        expect(carla.getAllByText("carla")).toHaveLength(1);
        await expectNoAxeViolations(container);
    });

    it("shows the details in the row on smaller screens and the columns only on large ones", async () => {
        const user = userEvent.setup();
        const { container } = renderList();
        await screen.findByRole("rowheader", { name: /Anna Muster/ });
        expect(screen.getByRole("columnheader", { name: "Contact" })).toHaveClass("d-none", "d-lg-table-cell");
        expect(screen.getByRole("columnheader", { name: "Highest license" })).not.toHaveClass("d-none");

        const button = row("Anna Muster").getByRole("button", { name: "Details of Anna Muster" });
        expect(button).toHaveClass("d-lg-none");
        expect(button).toHaveAttribute("aria-expanded", "false");
        await user.click(button);
        expect(button).toHaveAttribute("aria-expanded", "true");

        const details = document.getElementById(button.getAttribute("aria-controls")!)!;
        expect(details).toHaveClass("d-lg-none");
        const dl = within(details);
        expect(dl.getByRole("link", { name: "anna@example.com" })).toHaveAttribute("href", "mailto:anna@example.com");
        expect(dl.getByRole("link", { name: "079 123 45 67" })).toBeInTheDocument();
        // Birthday and address are not shared.
        expect(dl.getAllByText("Not shared")).toHaveLength(2);
        await expectNoAxeViolations(container);

        await user.click(button);
        expect(button).toHaveAttribute("aria-expanded", "false");
        expect(details).not.toBeInTheDocument();
    });

    it("filters the list with the search", async () => {
        const user = userEvent.setup();
        renderList();
        await screen.findByRole("rowheader", { name: /Anna Muster/ });

        await user.type(screen.getByRole("searchbox", { name: "Search users" }), "regional");
        expect(screen.getAllByRole("row")).toHaveLength(2);
        expect(screen.getByRole("rowheader", { name: /Beat Keller/ })).toBeInTheDocument();
        expect(screen.getByText("1 of 3 users found.")).toBeInTheDocument();

        await user.type(screen.getByRole("searchbox"), " anna");
        expect(screen.queryByRole("table")).not.toBeInTheDocument();
        expect(screen.getByText("No user matches the search.")).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: "Clear" }));
        expect(screen.getAllByRole("row")).toHaveLength(4);
        // The search is done in the browser.
        expect(getRequest).toHaveBeenCalledTimes(1);
    });

    it("offers to try again when the users could not be loaded", async () => {
        (getRequest as Mock).mockRejectedValueOnce(new Error("down"));
        const user = userEvent.setup();
        renderList();
        expect(await screen.findByText("The users could not be loaded.")).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Try again" }));
        expect(await screen.findByRole("rowheader", { name: /Anna Muster/ })).toBeInTheDocument();
    });
});
