import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterAll, afterEach, vi } from "vitest";
import { clearTokens } from "../lib/auth";
import i18n from "../i18n";

// The ALTCHA widget solves its challenges in Web Workers, which jsdom lacks;
// <altcha-widget> stays an inert element (see solveBotCheck in utils.ts).
vi.mock("altcha", () => ({}));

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

// React-Bootstrap's modals and fades end their transitions with a timer, which
// unmounting does not cancel. Let those run before jsdom is torn down, or they
// fail the run with "document is not defined".
afterAll(async () => {
    vi.useRealTimers();
    await new Promise((resolve) => setTimeout(resolve, 50));
});
