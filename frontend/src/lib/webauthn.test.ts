import { afterEach, describe, expect, it, vi } from "vitest";
import { autofillSupported, createCredential, getCredential, webauthnSupported } from "./webauthn";

const options = { publicKey: { challenge: "abc" } };
const credential = { toJSON: () => ({ id: "credential" }) };

/** A browser with WebAuthn's JSON methods; jsdom has none. */
function stubBrowser({ conditional }: { conditional?: boolean } = {}) {
    const pkc = {
        parseRequestOptionsFromJSON: vi.fn((json) => ({ parsed: "request", ...json })),
        parseCreationOptionsFromJSON: vi.fn((json) => ({ parsed: "creation", ...json })),
        ...(conditional === undefined ? {} : { isConditionalMediationAvailable: async () => conditional }),
    };
    const credentials = { get: vi.fn(async () => credential), create: vi.fn(async () => credential) };
    vi.stubGlobal("PublicKeyCredential", pkc);
    vi.stubGlobal("navigator", { ...navigator, credentials });
    return { pkc, credentials };
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("support", () => {
    it("is missing without PublicKeyCredential", async () => {
        expect(webauthnSupported()).toBe(false);
        expect(await autofillSupported()).toBe(false);
    });

    it("is missing in browsers without the JSON methods", async () => {
        vi.stubGlobal("PublicKeyCredential", { isConditionalMediationAvailable: async () => true });
        expect(webauthnSupported()).toBe(false);
        expect(await autofillSupported()).toBe(false);
    });

    it("offers passkeys, and in the autofill when the browser can", async () => {
        stubBrowser({ conditional: true });
        expect(webauthnSupported()).toBe(true);
        expect(await autofillSupported()).toBe(true);
    });

    it("offers no autofill when the browser can't, or can't tell", async () => {
        stubBrowser({ conditional: false });
        expect(await autofillSupported()).toBe(false);
        stubBrowser();
        expect(webauthnSupported()).toBe(true);
        expect(await autofillSupported()).toBe(false);
    });
});

describe("credentials", () => {
    it("uses a passkey with the parsed options and answers with its JSON", async () => {
        const { pkc, credentials } = stubBrowser();
        const signal = new AbortController().signal;

        const result = await getCredential(options, { mediation: "conditional", signal });

        expect(pkc.parseRequestOptionsFromJSON).toHaveBeenCalledWith(options.publicKey);
        expect(credentials.get).toHaveBeenCalledWith({
            publicKey: { parsed: "request", challenge: "abc" },
            mediation: "conditional",
            signal,
        });
        expect(result).toEqual({ id: "credential" });
    });

    it("adds a passkey with the parsed options and answers with its JSON", async () => {
        const { pkc, credentials } = stubBrowser();

        const result = await createCredential(options);

        expect(pkc.parseCreationOptionsFromJSON).toHaveBeenCalledWith(options.publicKey);
        expect(credentials.create).toHaveBeenCalledWith({ publicKey: { parsed: "creation", challenge: "abc" } });
        expect(result).toEqual({ id: "credential" });
    });

    it("fails when no passkey was chosen", async () => {
        const { credentials } = stubBrowser();
        credentials.get.mockResolvedValueOnce(null as never);
        credentials.create.mockResolvedValueOnce(null as never);

        await expect(getCredential(options)).rejects.toThrow("No passkey was chosen.");
        await expect(createCredential(options)).rejects.toThrow("No passkey was chosen.");
    });

    it("passes on the browser's error, e.g. when the user cancels", async () => {
        const { credentials } = stubBrowser();
        credentials.get.mockRejectedValueOnce(new DOMException("Cancelled", "NotAllowedError"));

        await expect(getCredential(options)).rejects.toThrow("Cancelled");
    });
});
