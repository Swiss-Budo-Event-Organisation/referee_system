import { screen, waitFor } from "@testing-library/react";
import { ReactNode, useState } from "react";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { UserContext } from "../layouts/UserContext";
import { getRequest } from "../lib/api";
import type { UserType } from "../lib/types";
import { logInAs, renderWithProviders } from "../test/utils";
import ProtectedRoute from "./ProtectedRoute";

vi.mock("../lib/api", () => {
    const api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    return { default: api, api, getRequest: vi.fn() };
});

/** The user's context, which ProtectedRoute may log out of, as in MainLayout. */
function Session({ initial, children }: { initial: UserType; children: ReactNode }) {
    const [user, setUser] = useState(initial);
    return (
        <UserContext.Provider value={{ user, setUser, theme: "light", setTheme: () => {} }}>
            {children}
        </UserContext.Provider>
    );
}

function renderPage(user: UserType, path = "/events") {
    return renderWithProviders(
        <Session initial={user}>
            <ProtectedRoute>
                <h1>Protected page</h1>
            </ProtectedRoute>
        </Session>,
        {
            path,
            route: "/:page",
            routes: [{ path: "/login", element: <h1>Login page</h1> }],
        },
    );
}

function profile(account: object | undefined) {
    (getRequest as Mock).mockImplementation(async (url: string) => {
        if (url !== "/api/user/7/") throw new Error(`Unexpected request ${url}`);
        return { id: 7, username: "john", account };
    });
}

describe("ProtectedRoute", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        profile({ onboarded: true });
    });

    it("shows the page to users logged in who completed the onboarding", async () => {
        logInAs(7);
        renderPage({ id: 7, isAuthenticated: true });
        expect(await screen.findByRole("heading", { name: "Protected page" })).toBeInTheDocument();
        expect(getRequest).toHaveBeenCalledWith("/api/user/7/", expect.anything());
    });

    it("sends users who are logged out to the login", async () => {
        const { router } = renderPage({ id: undefined, isAuthenticated: false });
        expect(await screen.findByRole("heading", { name: "Login page" })).toBeInTheDocument();
        expect(router.state.location.pathname).toBe("/login");
        expect(screen.queryByRole("heading", { name: "Protected page" })).not.toBeInTheDocument();
    });

    it("logs out and sends to the login once the tokens are gone", async () => {
        // Logged in by the context, but without a token left to refresh.
        const { router } = renderPage({ id: 7, isAuthenticated: true });
        expect(await screen.findByRole("heading", { name: "Login page" })).toBeInTheDocument();
        expect(router.state.location.pathname).toBe("/login");
    });

    it("waits while it is not known whether the user is logged in", () => {
        logInAs(7);
        renderPage({});
        expect(screen.getByRole("status")).toHaveTextContent("Loading…");
        expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    });

    it("sends users who have not completed the onboarding there", async () => {
        logInAs(7);
        profile({ onboarded: false });
        const { router } = renderPage({ id: 7, isAuthenticated: true });
        await waitFor(() => expect(router.state.location.pathname).toBe("/onboarding"));
        // The onboarding itself is a protected page they may see.
        expect(await screen.findByRole("heading", { name: "Protected page" })).toBeInTheDocument();
    });

    it("waits for the profile before deciding on the onboarding", () => {
        logInAs(7);
        (getRequest as Mock).mockReturnValue(new Promise(() => {}));
        renderPage({ id: 7, isAuthenticated: true });
        expect(screen.getByRole("status")).toHaveTextContent("Loading…");
        expect(screen.queryByRole("heading", { name: "Protected page" })).not.toBeInTheDocument();
    });

    it("shows the page to profiles without an account", async () => {
        logInAs(7);
        profile(undefined);
        const { router } = renderPage({ id: 7, isAuthenticated: true });
        expect(await screen.findByRole("heading", { name: "Protected page" })).toBeInTheDocument();
        expect(router.state.location.pathname).toBe("/events");
    });
});
