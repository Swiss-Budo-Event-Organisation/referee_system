import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { Header } from "./Header";
import { getRequest } from "../lib/api";
import { UserContext } from "../layouts/UserContext";
import { logInAs } from "../test/utils";

vi.mock("../lib/api", () => {
    const api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    return { default: api, api, getRequest: vi.fn() };
});

function renderHeader(permissions: string[], pending: unknown[]) {
    (getRequest as Mock).mockImplementation(async (url: string) => {
        if (url === "/api/user/7") return { id: 7, username: "john", first_name: "John", permissions };
        if (url === "/api/accounts/pending/") return pending;
        throw new Error(`Unexpected request ${url}`);
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={queryClient}>
            <UserContext.Provider
                value={{
                    user: { id: 7, isAuthenticated: true },
                    setUser: () => {},
                    theme: "light",
                    toggleTheme: () => {},
                }}
            >
                <MemoryRouter>
                    <Header />
                </MemoryRouter>
            </UserContext.Provider>
        </QueryClientProvider>,
    );
}

describe("Header", () => {
    beforeEach(() => logInAs(7));

    it("shows how many accounts are awaiting approval", async () => {
        renderHeader(["accounts.view_account"], [{ id: 1 }, { id: 2 }]);
        const count = await screen.findByText("2");
        expect(count.closest("a")).toHaveAttribute("href", "/accounts/pending");
        expect(count.closest("a")).toHaveAccessibleName("Pending accounts 2 waiting");
    });

    it("shows no count when no account is waiting", async () => {
        renderHeader(["accounts.view_account"], []);
        expect(await screen.findByRole("link", { name: "Pending accounts" })).toBeInTheDocument();
    });

    it("hides the pending accounts from users without the permission", async () => {
        renderHeader([], []);
        expect(await screen.findByRole("button", { name: "John" })).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: /Pending accounts/ })).not.toBeInTheDocument();
        expect(getRequest).not.toHaveBeenCalledWith("/api/accounts/pending/", expect.anything());
    });
});
