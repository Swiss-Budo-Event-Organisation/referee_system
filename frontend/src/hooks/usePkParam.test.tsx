import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { pkParam, usePkParam } from "./usePkParam";

describe("pkParam", () => {
    it("takes whole numbers", () => {
        expect(pkParam("12")).toBe(12);
        expect(pkParam("0")).toBe(0);
    });

    it("refuses anything else", () => {
        expect(pkParam(undefined)).toBeUndefined();
        expect(pkParam("")).toBeUndefined();
        expect(pkParam("abc")).toBeUndefined();
        // parseInt would read these as 12 and 1.
        expect(pkParam("12abc")).toBeUndefined();
        expect(pkParam("1.5")).toBeUndefined();
    });
});

function Show() {
    const pk = usePkParam();
    return <p>{pk === undefined ? "none" : `pk ${pk}`}</p>;
}

function renderAt(path: string) {
    const router = createMemoryRouter([{ path: "/events/:pk", element: <Show /> }], { initialEntries: [path] });
    render(<RouterProvider router={router} />);
}

describe("usePkParam", () => {
    it("reads the :pk of the route", () => {
        renderAt("/events/7");
        expect(screen.getByText("pk 7")).toBeInTheDocument();
    });

    it("is undefined for a :pk that is no number", () => {
        renderAt("/events/7x");
        expect(screen.getByText("none")).toBeInTheDocument();
    });
});
