import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Nav } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { afterEach, describe, expect, it, vi } from "vitest";
import LanguageSwitcher from "./LanguageSwitcher";
import i18n, { LANGUAGE_KEY } from "../i18n";
import api from "../lib/api";
import { logInAs } from "../test/utils";

vi.mock("../lib/api", () => {
    const api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    return { default: api, api, getRequest: vi.fn() };
});

function Text() {
    const { t } = useTranslation();
    return <p>{t("nav.login")}</p>;
}

function Page() {
    return (
        <QueryClientProvider client={new QueryClient()}>
            <Nav>
                <LanguageSwitcher />
            </Nav>
            <Text />
        </QueryClientProvider>
    );
}

/** Detects the language again, as on a new page load, with these browser preferences. */
async function loadWith(languages: string[]) {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(languages);
    vi.spyOn(navigator, "language", "get").mockReturnValue(languages[0]);
    await i18n.changeLanguage();
}

describe("LanguageSwitcher", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("follows the browser's preferred language", async () => {
        await loadWith(["de-CH", "en"]);
        render(<Page />);
        expect(screen.getByText("Anmelden")).toBeInTheDocument();
        expect(document.documentElement).toHaveAttribute("lang", "de");
        expect(localStorage.getItem(LANGUAGE_KEY)).toBeNull();
    });

    it("takes the first supported language of the browser", async () => {
        await loadWith(["it-CH", "fr-CH", "de"]);
        render(<Page />);
        expect(screen.getByText("Se connecter")).toBeInTheDocument();
    });

    it("falls back to English", async () => {
        await loadWith(["it"]);
        render(<Page />);
        expect(screen.getByText("Log in")).toBeInTheDocument();
        expect(document.documentElement).toHaveAttribute("lang", "en");
    });

    it("switches the language and remembers it", async () => {
        const user = userEvent.setup();
        render(<Page />);
        await user.click(screen.getByRole("button", { name: "Language: English" }));
        await user.click(screen.getByRole("button", { name: "Français" }));

        expect(screen.getByText("Se connecter")).toBeInTheDocument();
        expect(document.documentElement).toHaveAttribute("lang", "fr");
        expect(localStorage.getItem(LANGUAGE_KEY)).toBe("fr");

        await user.click(screen.getByRole("button", { name: "Langue : Français" }));
        expect(screen.getByRole("button", { name: "Français" })).toHaveAttribute("aria-current", "true");
        expect(screen.getByRole("button", { name: "Deutsch" })).toHaveAttribute("lang", "de");
        // Logged out, nothing is saved on a profile.
        expect(api.patch).not.toHaveBeenCalled();
    });

    it("saves the choice on the profile when logged in", async () => {
        logInAs(7);
        const user = userEvent.setup();
        render(<Page />);
        await user.click(screen.getByRole("button", { name: "Language: English" }));
        await user.click(screen.getByRole("button", { name: "Deutsch" }));
        expect(screen.getByText("Anmelden")).toBeInTheDocument();
        expect(api.patch).toHaveBeenCalledWith("/api/user/7/", { account: { language: "de" } });
    });

    it("prefers the language picked before over the browser's", async () => {
        localStorage.setItem(LANGUAGE_KEY, "fr");
        await loadWith(["de-CH"]);
        render(<Page />);
        expect(screen.getByText("Se connecter")).toBeInTheDocument();
    });
});
