import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi, type Mock } from "vitest";
import { requestPasswordReset, resetPassword } from "../../../lib/allauth";
import { expectNoAxeViolations } from "../../../test/axe";
import { ForgotPasswordForm, ResetPasswordForm } from "./PasswordReset";

vi.mock("../../../lib/allauth", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../../lib/allauth")>()),
    requestPasswordReset: vi.fn(),
    resetPassword: vi.fn(),
}));

const PASSWORD = "an0ther-Pa55word";

function renderInRouter(element: React.ReactElement) {
    return render(
        <MemoryRouter>
            <main>{element}</main>
        </MemoryRouter>,
    );
}

describe("ForgotPasswordForm", () => {
    it("sends a link to the address", async () => {
        (requestPasswordReset as Mock).mockResolvedValue({ status: 200 });
        const user = userEvent.setup();
        renderInRouter(<ForgotPasswordForm />);
        await expectNoAxeViolations();

        await user.type(screen.getByLabelText(/E-mail address/), " jane@example.com ");
        await user.click(screen.getByRole("button", { name: "Send link" }));

        expect(requestPasswordReset).toHaveBeenCalledWith("jane@example.com");
        expect(await screen.findByText(/a link to reset the password has been sent/)).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Back to log in" })).toHaveAttribute("href", "/login");
    });

    it("shows allauth's error", async () => {
        (requestPasswordReset as Mock).mockResolvedValue({
            status: 400,
            errors: [{ code: "invalid", message: "Enter a valid email address.", param: "email" }],
        });
        const user = userEvent.setup();
        renderInRouter(<ForgotPasswordForm />);
        await user.type(screen.getByLabelText(/E-mail address/), "jane");
        await user.click(screen.getByRole("button", { name: "Send link" }));

        expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    });
});

describe("ResetPasswordForm", () => {
    async function submit(user: ReturnType<typeof userEvent.setup>, repeat = PASSWORD) {
        await user.type(screen.getByLabelText(/^New password/), PASSWORD);
        await user.type(screen.getByLabelText(/^Repeat the new password/), repeat);
        await user.click(screen.getByRole("button", { name: "Set new password" }));
    }

    it("sets the new password with the key", async () => {
        // allauth answers 401: the user is not logged in afterwards.
        (resetPassword as Mock).mockResolvedValue({ status: 401 });
        const user = userEvent.setup();
        renderInRouter(<ResetPasswordForm resetKey="1-abc" />);
        await expectNoAxeViolations();
        await submit(user);

        expect(resetPassword).toHaveBeenCalledWith("1-abc", PASSWORD);
        expect(await screen.findByText(/Your password was changed/)).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
    });

    it("checks that the passwords match", async () => {
        const user = userEvent.setup();
        renderInRouter(<ResetPasswordForm resetKey="1-abc" />);
        await submit(user, "something else");

        expect(screen.getByText("The passwords do not match.")).toBeInTheDocument();
        expect(resetPassword).not.toHaveBeenCalled();
    });

    it("shows allauth's error, e.g. for an expired link", async () => {
        (resetPassword as Mock).mockResolvedValue({
            status: 400,
            errors: [{ code: "token_invalid", message: "The password reset token was invalid.", param: "key" }],
        });
        const user = userEvent.setup();
        renderInRouter(<ResetPasswordForm resetKey="1-abc" />);
        await submit(user);

        expect(await screen.findByText("The password reset token was invalid.")).toBeInTheDocument();
    });

    it("asks for a new link without a key", () => {
        renderInRouter(<ResetPasswordForm resetKey={null} />);
        expect(screen.getByRole("link", { name: "Request a new link" })).toHaveAttribute("href", "/forgot-password");
    });
});
