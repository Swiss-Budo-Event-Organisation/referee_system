/**
 * Protection of the public forms (registration and login) against bots; the
 * backend's accounts.guard checks it.
 *
 * - A form token, fetched when the form opens: a form sent without one, or
 *   right after it opened, was not filled in by a person.
 * - A honeypot field (see components/Honeypot) that people never see.
 * - An ALTCHA challenge (see components/BotCheck) the browser solves in the
 *   background: always for the registration, for the login only after a few
 *   failed attempts.
 */
import { isCancel } from "axios";
import api from "./api";

export type FormPurpose = "register" | "login";

/** Where the ALTCHA widget fetches its challenges. */
export const CHALLENGE_URL = `${import.meta.env.VITE_API_URL ?? ""}/api/user/challenge/`;

/** The name of the honeypot field, which must stay empty. */
export const HONEYPOT = "website";

/** What a guarded form sends besides its own fields. */
export type GuardFields = { form_token: string | null; website: string; altcha?: string };

export async function getFormToken(purpose: FormPurpose): Promise<string | null> {
    try {
        const res = await api.get("/api/user/form-guard/", { params: { purpose } });
        return res?.data?.token ?? null;
    } catch (error) {
        if (isCancel(error)) throw error;
        return null;
    }
}

/** The guard fields of a submitted form. */
export function guardFields(form: FormData, token: string | null, altcha?: string | null): GuardFields {
    const fields: GuardFields = { form_token: token, website: String(form.get(HONEYPOT) ?? "") };
    if (altcha) fields.altcha = altcha;
    return fields;
}
