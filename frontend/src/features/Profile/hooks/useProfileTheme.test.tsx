import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { UserContext } from "../../../layouts/UserContext";
import api from "../../../lib/api";
import { queryKeys } from "../../../lib/queryKeys";
import type { ThemeLiteral } from "../../../lib/types";
import { createTestQueryClient, logInAs } from "../../../test/utils";
import type { ProfileType } from "../utils/User";
import { useChangeTheme, useProfileTheme } from "./useProfileTheme";

vi.mock("../../../lib/api", () => {
    const api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    return { default: api, api, getRequest: vi.fn() };
});

/** The profile of user 7, as loaded, with the theme saved on it. */
function setup(theme: ThemeLiteral, account?: object) {
    const client = createTestQueryClient();
    if (account) client.setQueryData(queryKeys.fullProfile(7), { id: 7, account } as unknown as ProfileType);
    const setTheme = vi.fn();
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>
            <UserContext.Provider
                value={{ user: { id: 7, isAuthenticated: true }, setUser: () => {}, theme, setTheme }}
            >
                {children}
            </UserContext.Provider>
        </QueryClientProvider>
    );
    const savedTheme = () => client.getQueryData<ProfileType>(queryKeys.fullProfile(7))?.account?.theme;
    return { wrapper, setTheme, savedTheme };
}

describe("useProfileTheme", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        (api.patch as Mock).mockResolvedValue({ data: {} });
    });

    it("shows the theme saved on the profile", () => {
        const { wrapper, setTheme } = setup("light", { onboarded: true, theme: "dark" });
        renderHook(() => useProfileTheme(7), { wrapper });
        expect(setTheme).toHaveBeenCalledWith("dark");
        expect(api.patch).not.toHaveBeenCalled();
    });

    it("leaves the theme alone when it is the one saved", () => {
        const { wrapper, setTheme } = setup("dark", { onboarded: true, theme: "dark" });
        renderHook(() => useProfileTheme(7), { wrapper });
        expect(setTheme).not.toHaveBeenCalled();
        expect(api.patch).not.toHaveBeenCalled();
    });

    it("saves the theme shown on a profile without one", () => {
        const { wrapper, setTheme, savedTheme } = setup("dark", { onboarded: true, theme: "" });
        renderHook(() => useProfileTheme(7), { wrapper });
        expect(api.patch).toHaveBeenCalledWith("/api/user/7/", { account: { theme: "dark" } });
        expect(savedTheme()).toBe("dark");
        expect(setTheme).not.toHaveBeenCalled();
    });

    it("waits for the profile", () => {
        const { wrapper, setTheme } = setup("light");
        renderHook(() => useProfileTheme(7), { wrapper });
        expect(setTheme).not.toHaveBeenCalled();
        expect(api.patch).not.toHaveBeenCalled();
    });
});

describe("useChangeTheme", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        (api.patch as Mock).mockResolvedValue({ data: {} });
    });

    it("shows the theme and saves it on the profile of the user logged in", () => {
        logInAs(7);
        const { wrapper, setTheme, savedTheme } = setup("light", { onboarded: true, theme: "light" });
        const { result } = renderHook(() => useChangeTheme(), { wrapper });
        act(() => result.current("dark"));
        expect(setTheme).toHaveBeenCalledWith("dark");
        expect(api.patch).toHaveBeenCalledWith("/api/user/7/", { account: { theme: "dark" } });
        expect(savedTheme()).toBe("dark");
    });

    it("only shows the theme when nobody is logged in", () => {
        const { wrapper, setTheme } = setup("light");
        const { result } = renderHook(() => useChangeTheme(), { wrapper });
        act(() => result.current("dark"));
        expect(setTheme).toHaveBeenCalledWith("dark");
        expect(api.patch).not.toHaveBeenCalled();
    });
});
