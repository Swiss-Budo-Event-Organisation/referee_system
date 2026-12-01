import { useQuery } from "@tanstack/react-query";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useContext } from "react";
import { Link } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { UserContext } from "../layouts/UserContext";
import { getUser } from "../lib/auth";
import { QUERY_DEFAULTS } from "../lib/queryClient";
import { createTestQueryClient, renderWithProviders } from "./utils";

describe("createTestQueryClient", () => {
    it("keeps the app's defaults but does not retry", () => {
        const queries = createTestQueryClient().getDefaultOptions().queries;
        expect(queries).toMatchObject({ ...QUERY_DEFAULTS, retry: false });
    });
});

function Who() {
    const { user } = useContext(UserContext);
    return <p>{user.id === undefined ? "nobody" : `user ${user.id}`}</p>;
}

describe("renderWithProviders", () => {
    it("shows the page at its path and follows links to the other routes", async () => {
        const { router } = renderWithProviders(<Link to="/events">Events</Link>, {
            path: "/start?tab=1",
            routes: [{ path: "/events", element: <h1>Events page</h1> }],
        });
        expect(router.state.location.search).toBe("?tab=1");
        await userEvent.click(screen.getByRole("link", { name: "Events" }));
        expect(await screen.findByRole("heading", { name: "Events page" })).toBeInTheDocument();
        expect(router.state.location.pathname).toBe("/events");
    });

    it("logs in the user and puts them in the context", () => {
        renderWithProviders(<Who />, { user: 7 });
        expect(screen.getByText("user 7")).toBeInTheDocument();
        expect(getUser()).toBe(7);
    });

    it("uses the default context and nobody logged in without a user", () => {
        renderWithProviders(<Who />);
        expect(screen.getByText("nobody")).toBeInTheDocument();
        expect(getUser()).toBeUndefined();
    });

    it("provides the given client", async () => {
        const client = createTestQueryClient();
        client.setQueryData(["greeting"], "Hello");
        function Greeting() {
            const { data } = useQuery({ queryKey: ["greeting"], queryFn: () => "Bye" });
            return <p>{data}</p>;
        }
        renderWithProviders(<Greeting />, { client });
        // Fresh for the app's staleTime, so not loaded again.
        expect(screen.getByText("Hello")).toBeInTheDocument();
    });
});
