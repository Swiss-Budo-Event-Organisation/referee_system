import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import api, { getRequest } from "../../../lib/api";
import { login } from "../../../lib/allauth";
import { clearTokens } from "../../../lib/auth";
import { UserContext } from "../../../layouts/UserContext";
import { expectNoAxeViolations } from "../../../test/axe";
import { logInAs, makeToken } from "../../../test/utils";
import SetPasswordForm from "../../Accounts/components/SetPasswordForm";
import CreateUserForm from "./CreateUserForm";

vi.mock("../../../lib/api", () => {
    const api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    return { default: api, api, getRequest: vi.fn() };
});

vi.mock("../../../lib/allauth", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../../lib/allauth")>();
    return { ...actual, login: vi.fn() };
});

function apiError(status: number, data: unknown) {
    return Object.assign(new Error("Request failed"), { isAxiosError: true, response: { status, data } });
}

const setUser = vi.fn();

function renderAt(path: string, element: React.ReactNode, route = path.split("?")[0]) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    // A data router, as in the app: the forms ask before leaving with changes.
    const router = createMemoryRouter(
        [
            { path: route, element },
            { path: "/users", element: <p>The user list</p> },
            { path: "/onboarding", element: <p>The onboarding</p> },
            { path: "/", element: <p>The start page</p> },
        ].map((r) => ({ ...r, element: <main>{r.element}</main> })),
        { initialEntries: [path] },
    );
    return render(
        <QueryClientProvider client={client}>
            <UserContext.Provider
                value={{ user: { id: 7, isAuthenticated: true }, setUser, theme: "light", setTheme: () => {} }}
            >
                <RouterProvider router={router} />
            </UserContext.Provider>
        </QueryClientProvider>,
    );
}

const LICENSES = [
    { id: 1, name: "National A", parent: null },
    { id: 2, name: "Regional", parent: 1 },
];

function withPermissions(permissions: string[], examinable: number[] = []) {
    (getRequest as Mock).mockImplementation(async (url: string) => {
        if (url === "/api/user/7/") return { id: 7, username: "carl", permissions };
        if (url === "/api/accounts/users/") return { examinable_licenses: examinable };
        if (url === "/api/licenses/") return LICENSES;
        throw new Error(`Unexpected request ${url}`);
    });
}

beforeEach(() => {
    vi.clearAllMocks();
    logInAs(7);
});

afterEach(() => clearTokens());

describe("CreateUserForm", () => {
    it("is only for those who may add users", async () => {
        withPermissions([]);
        renderAt("/users/new", <CreateUserForm />);
        expect(await screen.findByText("You may not create users.")).toBeInTheDocument();
        expect(screen.queryByRole("form")).not.toBeInTheDocument();
    });

    it("creates a user from the name and e-mail address", async () => {
        withPermissions(["auth.add_user"]);
        (api.post as Mock).mockResolvedValue({ data: { id: 12, username: "nina.newbie" } });
        const user = userEvent.setup();
        const { container } = renderAt("/users/new", <CreateUserForm />);

        await user.type(await screen.findByLabelText(/^First name/), "Nina");
        await expectNoAxeViolations(container);
        await user.type(screen.getByLabelText(/^Last name/), "Newbie");
        await user.type(screen.getByLabelText(/^E-mail address/), "nina.newbie@example.com");
        // The username is optional.
        expect(screen.getByLabelText(/^Username/)).not.toBeRequired();
        await user.click(screen.getByRole("button", { name: "Create and invite" }));

        expect(await screen.findByText("The user list")).toBeInTheDocument();
        expect(api.post).toHaveBeenCalledWith("/api/accounts/users/", {
            first_name: "Nina",
            last_name: "Newbie",
            email: "nina.newbie@example.com",
            username: "",
            examinations: [],
            // By default, the language the creator sees.
            language: "en",
        });
        // Without licenses to record, there is no examination section.
        expect(screen.queryByRole("group", { name: "Examinations already passed" })).not.toBeInTheDocument();
    });

    it("asks before cancelling with entries", async () => {
        withPermissions(["auth.add_user"]);
        const user = userEvent.setup();
        renderAt("/users/new", <CreateUserForm />);
        await user.type(await screen.findByLabelText(/^First name/), "Nina");
        await user.click(screen.getByRole("link", { name: "Cancel" }));

        const dialog = await screen.findByRole("dialog", { name: "Leave without saving?" });
        await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
        expect(screen.getByLabelText(/^First name/)).toHaveValue("Nina");

        await user.click(screen.getByRole("link", { name: "Cancel" }));
        await user.click(await screen.findByRole("button", { name: "Discard changes" }));
        expect(await screen.findByText("The user list")).toBeInTheDocument();
    });

    it("writes the invitation in the language chosen", async () => {
        withPermissions(["auth.add_user"]);
        (api.post as Mock).mockResolvedValue({ data: { id: 12, username: "nina.newbie" } });
        const user = userEvent.setup();
        renderAt("/users/new", <CreateUserForm />);

        await user.type(await screen.findByLabelText(/^First name/), "Nina");
        await user.type(screen.getByLabelText(/^Last name/), "Newbie");
        await user.type(screen.getByLabelText(/^E-mail address/), "nina.newbie@example.com");
        const language = screen.getByLabelText("Language");
        expect(language).toHaveValue("en");
        expect(language).toHaveAccessibleDescription(/The invitation is written in this language/);
        await user.selectOptions(language, "Deutsch");
        await user.click(screen.getByRole("button", { name: "Create and invite" }));

        expect(await screen.findByText("The user list")).toBeInTheDocument();
        expect(api.post).toHaveBeenCalledWith("/api/accounts/users/", expect.objectContaining({ language: "de" }));
    });

    it("records examinations the user already passed", async () => {
        withPermissions(["auth.add_user"], [2]);
        (api.post as Mock).mockResolvedValue({ data: { id: 12, username: "nina.newbie" } });
        const user = userEvent.setup();
        const { container } = renderAt("/users/new", <CreateUserForm />);

        const section = within(await screen.findByRole("group", { name: "Examinations already passed" }));
        await user.click(section.getByRole("button", { name: "Add examination" }));
        // Only the licenses one may record are offered.
        const license = section.getByLabelText("License");
        expect(
            within(license)
                .getAllByRole("option")
                .map((o) => o.textContent),
        ).toEqual(["Choose…", "Regional"]);
        await expectNoAxeViolations(container);

        await user.type(screen.getByLabelText(/^First name/), "Nina");
        await user.type(screen.getByLabelText(/^Last name/), "Newbie");
        await user.type(screen.getByLabelText(/^E-mail address/), "nina.newbie@example.com");
        // An incomplete examination holds the form back.
        const submit = screen.getByRole("button", { name: "Create and invite" });
        expect(submit).toBeDisabled();
        expect(submit).toHaveAccessibleDescription(/Choose a license and a date/);

        await user.selectOptions(license, "Regional");
        await user.type(section.getByLabelText("Date"), "2020-05-01");
        await user.click(submit);

        expect(await screen.findByText("The user list")).toBeInTheDocument();
        expect(api.post).toHaveBeenCalledWith(
            "/api/accounts/users/",
            expect.objectContaining({ examinations: [{ license: 2, date: "2020-05-01" }] }),
        );
    });

    it("shows a refused examination above the form", async () => {
        withPermissions(["auth.add_user"], [2]);
        (api.post as Mock).mockRejectedValue(
            apiError(400, { examinations: ["You may not record examinations for National A."] }),
        );
        const user = userEvent.setup();
        renderAt("/users/new", <CreateUserForm />);
        await screen.findByRole("group", { name: "Examinations already passed" });
        await user.click(screen.getByRole("button", { name: "Create and invite" }));
        expect(await screen.findByText("You may not record examinations for National A.")).toBeInTheDocument();
    });

    it("shows the errors at their fields", async () => {
        withPermissions(["auth.add_user"]);
        (api.post as Mock).mockRejectedValue(apiError(400, { email: ["This e-mail address is already in use."] }));
        const user = userEvent.setup();
        renderAt("/users/new", <CreateUserForm />);

        await user.type(await screen.findByLabelText(/^E-mail address/), "taken@example.com");
        await user.click(screen.getByRole("button", { name: "Create and invite" }));

        expect(await screen.findByText("This e-mail address is already in use.")).toBeInTheDocument();
        expect(screen.getByLabelText(/^E-mail address/)).toHaveAttribute("aria-invalid", "true");
        expect(screen.queryByText("The user list")).not.toBeInTheDocument();
    });
});

describe("SetPasswordForm", () => {
    const page = (token: string | null = "abc") =>
        renderAt(token ? `/set-password?token=${token}` : "/set-password", <SetPasswordForm token={token} />);

    it("sets the password, logs in and goes on to the onboarding", async () => {
        (api.post as Mock).mockResolvedValue({ data: { username: "nina.newbie", onboarded: false } });
        (login as Mock).mockResolvedValue({ status: 200, meta: { access_token: makeToken(12) } });
        const user = userEvent.setup();
        const { container } = page();
        await expectNoAxeViolations(container);

        await user.type(screen.getByLabelText(/^Password/), "an0ther-Pa55word");
        await user.type(screen.getByLabelText(/^Repeat the password/), "an0ther-Pa55word");
        await user.click(screen.getByRole("button", { name: "Set password" }));

        expect(await screen.findByText("The onboarding")).toBeInTheDocument();
        expect(api.post).toHaveBeenCalledWith("/api/accounts/set-password/", {
            token: "abc",
            password: "an0ther-Pa55word",
            password_repeat: "an0ther-Pa55word",
        });
        expect(login).toHaveBeenCalledWith("nina.newbie", "an0ther-Pa55word", expect.objectContaining({ website: "" }));
        expect(setUser).toHaveBeenCalledWith({ id: 12, isAuthenticated: true });
    });

    it("goes to the start page if the profile is complete", async () => {
        (api.post as Mock).mockResolvedValue({ data: { username: "jane", onboarded: true } });
        (login as Mock).mockResolvedValue({ status: 200, meta: { access_token: makeToken(12) } });
        const user = userEvent.setup();
        page();
        await user.type(screen.getByLabelText(/^Password/), "an0ther-Pa55word");
        await user.type(screen.getByLabelText(/^Repeat the password/), "an0ther-Pa55word");
        await user.click(screen.getByRole("button", { name: "Set password" }));
        expect(await screen.findByText("The start page")).toBeInTheDocument();
    });

    it("checks that the passwords match before sending them", async () => {
        const user = userEvent.setup();
        page();
        await user.type(screen.getByLabelText(/^Password/), "an0ther-Pa55word");
        await user.type(screen.getByLabelText(/^Repeat the password/), "different");
        await user.click(screen.getByRole("button", { name: "Set password" }));
        expect(await screen.findByText("The passwords do not match.")).toBeInTheDocument();
        expect(api.post).not.toHaveBeenCalled();
    });

    it("explains a used or expired link", async () => {
        (api.post as Mock).mockRejectedValue(
            apiError(400, { token: ["This link is invalid, has expired or was already used."] }),
        );
        const user = userEvent.setup();
        page();
        await user.type(screen.getByLabelText(/^Password/), "an0ther-Pa55word");
        await user.type(screen.getByLabelText(/^Repeat the password/), "an0ther-Pa55word");
        await user.click(screen.getByRole("button", { name: "Set password" }));
        expect(await screen.findByText(/already used/)).toBeInTheDocument();
        expect(login).not.toHaveBeenCalled();
    });

    it("offers to log in if that did not happen by itself", async () => {
        (api.post as Mock).mockResolvedValue({ data: { username: "nina.newbie", onboarded: false } });
        (login as Mock).mockResolvedValue({ status: 400, errors: [] });
        const user = userEvent.setup();
        page();
        await user.type(screen.getByLabelText(/^Password/), "an0ther-Pa55word");
        await user.type(screen.getByLabelText(/^Repeat the password/), "an0ther-Pa55word");
        await user.click(screen.getByRole("button", { name: "Set password" }));
        await waitFor(() => expect(screen.getByText(/Your password is set/)).toBeInTheDocument());
        expect(screen.getByText("nina.newbie")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
    });

    it("says when the link is incomplete", () => {
        page(null);
        expect(screen.getByText(/This link is incomplete/)).toBeInTheDocument();
        expect(screen.queryByLabelText(/^Password/)).not.toBeInTheDocument();
    });
});
