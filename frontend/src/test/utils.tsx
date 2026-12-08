import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { UserEvent } from "@testing-library/user-event";
import { ContextType, ReactNode } from "react";
import { createMemoryRouter, RouteObject, RouterProvider } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import { UserContext } from "../layouts/UserContext";
import { setTokens } from "../lib/auth";
import { createQueryClient } from "../lib/queryClient";

function base64url(value: object): string {
    return btoa(JSON.stringify(value)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

/** An unsigned JWT like allauth's; jwt-decode does not verify signatures. */
export function makeToken(userId: number, expiresInSeconds = 300, use = "access"): string {
    const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
    return [
        base64url({ alg: "HS256", typ: "JWT" }),
        base64url({ sub: String(userId), exp, token_use: use }),
        "signature",
    ].join(".");
}

/** Log in as the given user, as if allauth had handed out the tokens. */
export function logInAs(userId: number) {
    setTokens(makeToken(userId), Math.floor(Date.now() / 1000) + 86400);
}

/**
 * A QueryClient with the app's defaults (see lib/queryClient.ts), except
 * that failed requests are not retried, so an error shows at once.
 */
export function createTestQueryClient(): QueryClient {
    const client = createQueryClient();
    const defaults = client.getDefaultOptions();
    client.setDefaultOptions({ ...defaults, queries: { ...defaults.queries, retry: false } });
    return client;
}

type UserContextValue = ContextType<typeof UserContext>;

export type RenderOptions = {
    /** The URL the test starts at, with its query; "/" by default. */
    path?: string;
    /** The route pattern `ui` is shown at; by default the path without its query, e.g. "*" for any path. */
    route?: string;
    /** Further routes, such as the pages the test expects to be sent to. */
    routes?: RouteObject[];
    /** Logs in as this user and puts them in the UserContext, as MainLayout does. */
    user?: number;
    /** Overrides parts of the UserContext, e.g. a `setUser` spy. Without it and `user`, the default context is used. */
    context?: Partial<UserContextValue>;
    /** The QueryClient to use, e.g. one to spy on; a new createTestQueryClient() by default. */
    client?: QueryClient;
    /** Renders a ToastContainer beside the page, as MainLayout does, for tests that check toasts. */
    toasts?: boolean;
};

/**
 * Renders `ui` as a page of the app: in a data router (so useBlocker and the
 * navigation work as in the app) with a QueryClient and, when asked for, the
 * UserContext and the toasts. Wrap `ui` in <main> for axe when the test
 * checks a whole page.
 *
 * Returns what render() returns, plus the `router` (for its location) and
 * the `client`.
 */
export function renderWithProviders(ui: ReactNode, options: RenderOptions = {}) {
    const { path = "/", routes = [], user, context, client = createTestQueryClient(), toasts = false } = options;
    const route = options.route ?? path.split(/[?#]/)[0];
    if (user !== undefined) logInAs(user);
    const router = createMemoryRouter([{ path: route, element: ui }, ...routes], { initialEntries: [path] });
    let page = (
        <>
            <RouterProvider router={router} />
            {toasts && <ToastContainer />}
        </>
    );
    if (user !== undefined || context) {
        const value: UserContextValue = {
            user: user !== undefined ? { id: user, isAuthenticated: true } : {},
            setUser: () => {},
            theme: "light",
            setTheme: () => {},
            ...context,
        };
        page = <UserContext.Provider value={value}>{page}</UserContext.Provider>;
    }
    const view = render(<QueryClientProvider client={client}>{page}</QueryClientProvider>);
    return { ...view, router, client };
}

/**
 * Plays the ALTCHA widget's part: jsdom lacks the Web Workers it solves
 * challenges in, so in tests (see setup.ts) <altcha-widget> stays inert.
 */
export function solveBotCheck(payload = "solved-challenge") {
    for (const widget of Array.from(document.querySelectorAll("altcha-widget"))) {
        widget.dispatchEvent(new CustomEvent("statechange", { detail: { state: "verified", payload } }));
    }
}

/**
 * Choose an option of a SearchSelect: open it by its field's name, search for
 * the option and pick it, as a user does.
 */
export async function chooseOption(user: UserEvent, field: string | RegExp, option: string) {
    await user.click(await screen.findByRole("button", { name: field }));
    await user.type(screen.getByRole("combobox", { name: "Search…" }), option);
    await user.click(screen.getByRole("option", { name: option }));
}
