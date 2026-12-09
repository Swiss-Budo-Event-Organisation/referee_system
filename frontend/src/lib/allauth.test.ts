import { beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../i18n";
import { makeToken } from "../test/utils";
import {
    addWebAuthn,
    challengeRequired,
    changePassword,
    creationOptions,
    deleteWebAuthn,
    endSessions,
    errorMessage,
    getWebAuthnCreationOptions,
    hasError,
    isLoggedIn,
    login,
    logout,
    mfaAuthenticate,
    mfaAuthenticateWebAuthn,
    needsReauthentication,
    passkeyLogin,
    pendingFlow,
    renameWebAuthn,
    requestPasswordReset,
    resetPassword,
    webauthnReauthenticate,
    type AllauthResponse,
} from "./allauth";
import { getUser, setTokens } from "./auth";
import { getCredential } from "./webauthn";

// allauth's client is a private axios instance; every instance shares this
// request mock, which answers as the server would.
const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("axios", async (importOriginal) => {
    const axios = (await importOriginal<{ default: object }>()).default;
    return { default: { ...axios, create: () => ({ request }) } };
});
vi.mock("./webauthn", () => ({ getCredential: vi.fn() }));

/** The server's answer: allauth's body, with the HTTP status. */
function answer(body: AllauthResponse<Record<string, unknown>> | string = { status: 200 }, status = 200) {
    request.mockResolvedValueOnce({ status, data: body });
}

/** The request the client sent as the nth call (from 0). */
function sent(n = 0) {
    return request.mock.calls[n][0] as {
        method: string;
        url: string;
        data?: unknown;
        headers: Record<string, string>;
    };
}

const now = () => Math.floor(Date.now() / 1000);
const options = { publicKey: { challenge: "abc" } };

beforeEach(async () => {
    // Forget the session token of the previous test.
    answer();
    await logout();
    request.mockReset();
    vi.mocked(getCredential).mockReset();
});

describe("the requests", () => {
    it("logs in without the old tokens and keeps the new ones", async () => {
        setTokens(makeToken(3), now() + 86400);
        const access = makeToken(7);
        answer({
            status: 200,
            meta: { is_authenticated: true, access_token: access, refresh_token_expires_at: now() + 60 },
        });

        const res = await login("john", "secret", { form_token: "token", website: "" });

        expect(sent()).toMatchObject({
            method: "post",
            url: "/auth/login",
            data: { username: "john", password: "secret", form_token: "token", website: "" },
        });
        expect(sent().headers.Authorization).toBeUndefined();
        expect(isLoggedIn(res)).toBe(true);
        expect(getUser()).toBe(7);
    });

    it("sends the session token back during the login, until it is complete", async () => {
        answer({ status: 401, meta: { is_authenticated: false, session_token: "session-1" } }, 401);
        await login("john", "secret");
        answer({ status: 200, meta: { access_token: makeToken(7) } });
        await mfaAuthenticate("123456");
        answer({ status: 200 });
        await requestPasswordReset("john@example.com");

        expect(sent(1)).toMatchObject({ url: "/auth/2fa/authenticate", data: { code: "123456" } });
        expect(sent(1).headers["X-Session-Token"]).toBe("session-1");
        // The access token ends the login's session.
        expect(sent(2).headers["X-Session-Token"]).toBeUndefined();
    });

    it("authenticates with the access token and asks for the language shown", async () => {
        const access = makeToken(7);
        setTokens(access, now() + 86400);
        await i18n.changeLanguage("de");
        answer();

        await changePassword("old", "new");

        expect(sent()).toMatchObject({
            method: "post",
            url: "/account/password/change",
            data: { current_password: "old", new_password: "new" },
        });
        expect(sent().headers).toMatchObject({ Authorization: `Bearer ${access}`, "Accept-Language": "de" });
    });

    it("leaves the access token out of the public forms", async () => {
        setTokens(makeToken(7), now() + 86400);
        answer({ status: 401 }, 401);

        const res = await resetPassword("key", "new-password");

        expect(sent()).toMatchObject({ url: "/auth/password/reset", data: { key: "key", password: "new-password" } });
        expect(sent().headers.Authorization).toBeUndefined();
        expect(res.status).toBe(401);
    });

    it("answers with the status when the body is not allauth's", async () => {
        answer("<html>Bad gateway</html>", 502);

        expect(await requestPasswordReset("john@example.com")).toEqual({ status: 502 });
    });

    it("logs out on the server and forgets the tokens", async () => {
        setTokens(makeToken(7), now() + 86400);
        answer({ status: 401 }, 401);

        await logout();

        expect(sent()).toMatchObject({ method: "delete", url: "/auth/session" });
        expect(getUser()).toBeUndefined();
    });

    it("forgets the tokens even when the server can't be reached", async () => {
        setTokens(makeToken(7), now() + 86400);
        request.mockRejectedValueOnce(new Error("Network Error"));

        await expect(logout()).rejects.toThrow("Network Error");
        expect(getUser()).toBeUndefined();
    });

    it("manages the passkeys and sessions", async () => {
        request.mockResolvedValue({ status: 200, data: { status: 200 } });

        await getWebAuthnCreationOptions(true);
        await getWebAuthnCreationOptions(false);
        await addWebAuthn("Laptop", { id: "credential" });
        await renameWebAuthn(4, "Phone");
        await deleteWebAuthn([4, 5]);
        await endSessions([1, 2]);

        expect(request.mock.calls.map(([config]) => [config.method, config.url, config.data])).toEqual([
            ["get", "/account/authenticators/webauthn?passwordless", undefined],
            ["get", "/account/authenticators/webauthn", undefined],
            ["post", "/account/authenticators/webauthn", { name: "Laptop", credential: { id: "credential" } }],
            ["put", "/account/authenticators/webauthn", { id: 4, name: "Phone" }],
            ["delete", "/account/authenticators/webauthn", { authenticators: [4, 5] }],
            ["delete", "/auth/sessions", { sessions: [1, 2] }],
        ]);
    });
});

describe("passkeys", () => {
    it("logs in with a passkey: fetches the options, then sends the credential", async () => {
        vi.mocked(getCredential).mockResolvedValueOnce({ id: "credential" });
        answer({ status: 200, data: { request_options: options } });
        answer({ status: 200, meta: { access_token: makeToken(7) } });
        const signal = new AbortController().signal;

        const res = await passkeyLogin({ mediation: "conditional", signal });

        expect(getCredential).toHaveBeenCalledWith(options, { mediation: "conditional", signal });
        expect(sent(0)).toMatchObject({ method: "get", url: "/auth/webauthn/login" });
        expect(sent(1)).toMatchObject({
            method: "post",
            url: "/auth/webauthn/login",
            data: { credential: { id: "credential" } },
        });
        expect(isLoggedIn(res)).toBe(true);
    });

    it("uses a passkey as the second factor and to reauthenticate", async () => {
        vi.mocked(getCredential).mockResolvedValue({ id: "credential" });
        request.mockResolvedValue({ status: 200, data: { status: 200, data: { request_options: options } } });

        await mfaAuthenticateWebAuthn();
        await webauthnReauthenticate();

        expect(request.mock.calls.map(([config]) => [config.method, config.url])).toEqual([
            ["get", "/auth/webauthn/authenticate"],
            ["post", "/auth/webauthn/authenticate"],
            ["get", "/auth/webauthn/reauthenticate"],
            ["post", "/auth/webauthn/reauthenticate"],
        ]);
    });

    it("fails with allauth's message when it sends no options", async () => {
        answer({ status: 400, errors: [{ message: "Passkeys are off.", code: "disabled" }] }, 400);

        await expect(passkeyLogin()).rejects.toThrow("Passkeys are off.");
        expect(getCredential).not.toHaveBeenCalled();
        expect(request).toHaveBeenCalledTimes(1);
    });
});

describe("reading the responses", () => {
    const flows = [
        { id: "login" },
        { id: "mfa_authenticate", is_pending: true },
        { id: "reauthenticate" },
        { id: "mfa_reauthenticate" },
    ];

    it("finds the pending step", () => {
        expect(pendingFlow({ status: 401, data: { flows } })).toEqual({ id: "mfa_authenticate", is_pending: true });
        expect(pendingFlow({ status: 401 })).toBeUndefined();
    });

    it("asks to reauthenticate only a logged in user", () => {
        expect(needsReauthentication({ status: 401, meta: { is_authenticated: true }, data: { flows } })).toEqual([
            { id: "reauthenticate" },
            { id: "mfa_reauthenticate" },
        ]);
        expect(needsReauthentication({ status: 401, meta: { is_authenticated: false }, data: { flows } })).toBeNull();
        expect(needsReauthentication({ status: 200, meta: { is_authenticated: true }, data: { flows } })).toBeNull();
        expect(
            needsReauthentication({
                status: 401,
                meta: { is_authenticated: true },
                data: { flows: [{ id: "login" }] },
            }),
        ).toBeNull();
    });

    it("is logged in only with an access token", () => {
        expect(isLoggedIn({ status: 200, meta: { access_token: "token" } })).toBe(true);
        expect(isLoggedIn({ status: 200, meta: { is_authenticated: true } })).toBe(false);
        expect(isLoggedIn({ status: 401, meta: { access_token: "token" } })).toBe(false);
    });

    it("joins the error messages, or falls back", () => {
        const res = {
            status: 400,
            errors: [
                { message: "Too short.", code: "password_too_short" },
                { message: "Too common.", code: "password_too_common" },
            ],
        };
        expect(errorMessage(res)).toBe("Too short. Too common.");
        expect(errorMessage({ status: 500 }, "Try again.")).toBe("Try again.");
        expect(errorMessage({ status: 500, errors: [] })).toBe(i18n.t("errors.generic"));
    });

    it("finds error codes and the request for a challenge", () => {
        const failed = { status: 400, errors: [{ message: "Solve it.", code: "challenge_required" }] };
        expect(hasError(failed, "challenge_required")).toBe(true);
        expect(hasError(failed, "invalid_code")).toBe(false);
        expect(challengeRequired(failed)).toBe(true);
        expect(challengeRequired({ status: 400, meta: { challenge_required: true } })).toBe(true);
        expect(challengeRequired({ status: 400 })).toBe(false);
    });

    it("hands out the creation options, or fails with the message", () => {
        expect(creationOptions({ status: 200, data: { creation_options: options } })).toBe(options);
        expect(() => creationOptions({ status: 401, errors: [{ message: "Log in again.", code: "x" }] })).toThrow(
            "Log in again.",
        );
    });
});
