import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { ReactNode } from "react";
import { describe, expect, it, vi, type Mock } from "vitest";
import api from "./api";
import { queryKeys } from "./queryKeys";
import { createTestQueryClient } from "../test/utils";
import { useApproveAccountMutation } from "../features/Accounts/hooks/useAccountQueries";
import { useCreateUserMutation } from "../features/UserAdmin/hooks/useUserAdminQueries";

vi.mock("./api", () => {
    const api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    return { default: api, api, getRequest: vi.fn() };
});

function setup() {
    const client = createTestQueryClient();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const invalidated = () => invalidate.mock.calls.map(([filters]) => filters?.queryKey);
    return { wrapper, invalidated };
}

describe("queryKeys", () => {
    it("are prefixes of the keys they invalidate", () => {
        expect(queryKeys.event(1)).toEqual(queryKeys.eventApplications(1).slice(0, 2));
        expect(queryKeys.allEvents()).toEqual(queryKeys.event(1).slice(0, 1));
        expect(queryKeys.events()).toEqual(queryKeys.pastEvents().slice(0, 1));
        expect(queryKeys.applications()).toEqual(queryKeys.ownApplications(7).slice(0, 1));
        expect(queryKeys.fullProfiles()).toEqual(queryKeys.fullProfile(7).slice(0, 1));
    });

    it("keep a search of the applications apart from all of them", () => {
        expect(queryKeys.ownApplications(7)).not.toEqual(queryKeys.ownApplications(7, null));
    });
});

describe("a new active user", () => {
    it("is offered as a referee and listed with the profiles once created", async () => {
        (api.post as Mock).mockResolvedValue({ data: { id: 12, username: "nina" } });
        const { wrapper, invalidated } = setup();
        const { result } = renderHook(() => useCreateUserMutation(), { wrapper });
        await act(() =>
            result.current.mutateAsync({
                first_name: "Nina",
                last_name: "Newbie",
                email: "nina@example.ch",
                username: "",
                examinations: [],
                language: "en",
            }),
        );
        expect(invalidated()).toEqual(expect.arrayContaining([queryKeys.referees(), queryKeys.profiles()]));
    });

    it("is offered as a referee and listed with the profiles once approved", async () => {
        (api.post as Mock).mockResolvedValue({ data: {} });
        const { wrapper, invalidated } = setup();
        const { result } = renderHook(() => useApproveAccountMutation(12), { wrapper });
        await act(() => result.current.mutateAsync({ groups: [], examinations: [] }));
        expect(invalidated()).toEqual(
            expect.arrayContaining([queryKeys.pendingAccounts(), queryKeys.referees(), queryKeys.profiles()]),
        );
    });
});
