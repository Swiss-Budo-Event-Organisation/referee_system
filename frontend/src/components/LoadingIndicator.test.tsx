import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import LoadingIndicator from "./LoadingIndicator";

describe("LoadingIndicator", () => {
    it("is large by default, sized by a token instead of a raw style", () => {
        render(<LoadingIndicator delay={0} />);
        const spinner = screen.getByRole("status");
        expect(spinner).toHaveClass("loading-indicator-lg");
        expect(spinner).not.toHaveAttribute("style");
    });

    it("takes a smaller size", () => {
        render(<LoadingIndicator size="sm" center={false} />);
        expect(screen.getByRole("status")).toHaveClass("loading-indicator-sm");
    });
});
