import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import i18n from "../i18n";
import { createTestQueryClient } from "../test/utils";
import { useRefetchOnLanguageChange } from "./useRefetchOnLanguageChange";

describe("useRefetchOnLanguageChange", () => {
    afterEach(async () => {
        await i18n.changeLanguage("en");
    });

    function setup() {
        const client = createTestQueryClient();
        const invalidate = vi.spyOn(client, "invalidateQueries");
        const wrapper = ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        );
        const hook = renderHook(() => useRefetchOnLanguageChange(), { wrapper });
        return { invalidate, ...hook };
    }

    it("loads the data again when the language changes", async () => {
        const { invalidate } = setup();
        await act(() => i18n.changeLanguage("de"));
        expect(invalidate).toHaveBeenCalledTimes(1);
    });

    it("stops listening once unmounted", async () => {
        const { invalidate, unmount } = setup();
        unmount();
        await act(() => i18n.changeLanguage("fr"));
        expect(invalidate).not.toHaveBeenCalled();
    });
});
