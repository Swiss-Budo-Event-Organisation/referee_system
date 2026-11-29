import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { clearTokens } from "../lib/auth";
import i18n from "../i18n";

// jsdom does not implement matchMedia, MainLayout uses it for the theme.
Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
    })),
});

// jsdom does not implement scrolling, the event form scrolls to its errors.
Object.defineProperty(window, "scrollTo", { writable: true, value: vi.fn() });

// Lazy routes are transformed on first use, which can be slow.
configure({ asyncUtilTimeout: 5000 });

afterEach(async () => {
    cleanup();
    // A test that switches the language must not change the next one's.
    if (i18n.language !== "en") await i18n.changeLanguage("en");
    clearTokens();
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.removeAttribute("data-bs-theme");
});
