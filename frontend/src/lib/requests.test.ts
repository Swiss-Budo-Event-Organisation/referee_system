import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import api from "./api";
import { getAddress, getLicenses, getReferees } from "./requests";
import { getEvent } from "../features/Events/utils/Events";
import { getProfile } from "../features/Profile/utils/User";

vi.mock("./api", async (importOriginal) => {
    const actual = await importOriginal<typeof import("./api")>();
    const api = { get: vi.fn() };
    // The real getRequest, on the mocked client.
    const getRequest = async (url: string, signal: AbortSignal) => (await api.get(url, { signal })).data;
    return { ...actual, default: api, api, getRequest };
});

const signal = new AbortController().signal;

beforeEach(() => (api.get as Mock).mockResolvedValue({ data: [] }));

describe("the API paths", () => {
    it("start at the root, not at the page's path", async () => {
        // "api/licenses/" would load /events/1/api/licenses/ on the page /events/1.
        await getLicenses(signal);
        expect(api.get).toHaveBeenCalledWith("/api/licenses/", { signal });
    });

    it("end with a slash, as in the backend's api/urls.py", async () => {
        await getProfile(7, signal);
        await getEvent(1, signal);
        await getAddress(5, signal);
        await getReferees(signal);
        expect((api.get as Mock).mock.calls.map(([url]) => url)).toEqual([
            "/api/user/7/",
            "/api/events/1/",
            "/api/address/5/",
            "/api/referees/",
        ]);
    });
});
