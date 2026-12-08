import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { login, logout, mfaAuthenticate } from "../../lib/allauth";
import { clearTokens, getUser } from "../../lib/auth";
import { expectAccessiblePage, loggedIn, logIn, mockAppRequests, renderApp } from "../../test/app";

vi.mock("../../lib/api", () => {
    const api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    return { default: api, api, getRequest: vi.fn() };
});

vi.mock("../../lib/allauth", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../lib/allauth")>()),
    login: vi.fn(),
    logout: vi.fn(),
    mfaAuthenticate: vi.fn(),
}));

beforeEach(mockAppRequests);

describe("the login and logout", () => {
    it("logs in and shows the events", async () => {
        (login as Mock).mockImplementation(async () => loggedIn());
        renderApp("/login");
        const user = userEvent.setup();
        await user.type(await screen.findByLabelText("Username"), "john");
        await user.type(screen.getByLabelText("Password"), "s3cret");
        await user.click(screen.getByRole("button", { name: "Log in" }));

        expect(await screen.findByRole("heading", { name: "Upcoming events" })).toBeInTheDocument();
        expect(login).toHaveBeenCalledWith("john", "s3cret", expect.objectContaining({ website: "" }));
        expect(getUser()).toBe(7);
        // The theme and who is logged in, no tokens.
        expect(Object.keys(localStorage).sort()).toEqual(["session", "theme"]);
        expect(JSON.stringify(localStorage)).not.toMatch(/token|ey[A-Za-z0-9_-]+\./);
        expect(screen.queryByRole("link", { name: /Log in/ })).not.toBeInTheDocument();
        await user.click(await screen.findByRole("button", { name: "John" }));
        expect(screen.getByRole("link", { name: "Profile" })).toHaveAttribute("href", "/profile");
    });

    it("offers the profile, the applications, security and the logout in the account menu", async () => {
        logIn();
        (logout as Mock).mockImplementation(async () => clearTokens());
        renderApp("/events/");
        const user = userEvent.setup();
        await user.click(await screen.findByRole("button", { name: "John" }));
        expect(screen.getByText("John Doe")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "My applications" })).toHaveAttribute("href", "/applications");
        expect(screen.getByRole("link", { name: "Security" })).toHaveAttribute("href", "/security");

        await user.click(screen.getByRole("link", { name: "My applications" }));
        expect(await screen.findByRole("heading", { name: "My applications" })).toBeInTheDocument();
        expect(await screen.findByText("You have not applied for any upcoming competition.")).toBeInTheDocument();
        // The profile no longer lists the applications.
        await user.click(screen.getByRole("button", { name: "John" }));
        await user.click(screen.getByRole("link", { name: "Profile" }));
        expect(await screen.findByRole("heading", { name: "Profile", level: 1 })).toBeInTheDocument();
        expect(await screen.findByRole("button", { name: "Contact" })).toBeInTheDocument();
        expect(screen.queryByRole("searchbox", { name: "Search applications" })).not.toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: "John" }));
        await user.click(screen.getByRole("link", { name: "Log out" }));
        expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
        expect(logout).toHaveBeenCalled();
        expect(getUser()).toBeUndefined();
        expect(screen.queryByRole("button", { name: "John" })).not.toBeInTheDocument();
        expect(screen.getByRole("link", { name: /Log in/ })).toBeInTheDocument();
    });

    it("asks for the second factor", async () => {
        (login as Mock).mockResolvedValue({
            status: 401,
            data: {
                flows: [
                    { id: "login" },
                    { id: "mfa_authenticate", is_pending: true, types: ["totp", "recovery_codes"] },
                ],
            },
            meta: { is_authenticated: false, session_token: "session" },
        });
        (mfaAuthenticate as Mock)
            .mockResolvedValueOnce({ status: 400, errors: [{ code: "incorrect_code", message: "Incorrect code." }] })
            .mockImplementationOnce(async () => loggedIn());
        renderApp("/login");
        const user = userEvent.setup();
        await user.type(await screen.findByLabelText("Username"), "john");
        await user.type(screen.getByLabelText("Password"), "s3cret");
        await user.click(screen.getByRole("button", { name: "Log in" }));

        expect(await screen.findByRole("heading", { name: "Two-factor authentication" })).toBeInTheDocument();
        expect(getUser()).toBeUndefined();
        const code = screen.getByLabelText(/Code from your authenticator app/);
        await user.type(code, "111111");
        await user.click(screen.getByRole("button", { name: "Verify" }));
        expect(await screen.findByText("Incorrect code.")).toBeInTheDocument();

        await user.clear(code);
        await user.type(code, " 123456 ");
        await user.click(screen.getByRole("button", { name: "Verify" }));
        expect(await screen.findByRole("heading", { name: "Upcoming events" })).toBeInTheDocument();
        expect(mfaAuthenticate).toHaveBeenLastCalledWith("123456");
    });

    it("shows why the login failed", async () => {
        (login as Mock).mockResolvedValue({
            status: 400,
            errors: [
                {
                    code: "username_password_mismatch",
                    message: "The username and/or password you specified are not correct.",
                },
            ],
        });
        renderApp("/login");
        const user = userEvent.setup();
        await user.type(await screen.findByLabelText("Username"), "john");
        await user.type(screen.getByLabelText("Password"), "wrong");
        await user.click(screen.getByRole("button", { name: "Log in" }));
        expect(await screen.findByText(/are not correct/)).toBeInTheDocument();
        expect(getUser()).toBeUndefined();
    });

    it("logs out", async () => {
        logIn();
        (logout as Mock).mockImplementation(async () => clearTokens());
        renderApp("/logout");
        expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
        expect(logout).toHaveBeenCalled();
        expect(getUser()).toBeUndefined();
    });
});

describe("accessibility", () => {
    const pages: [string, boolean, { name: string; level?: number }][] = [
        ["/login", false, { name: "Log in", level: 1 }],
        ["/register", false, { name: "Register", level: 1 }],
    ];

    it.each(pages)("finds no axe violations on %s", expectAccessiblePage);
});
