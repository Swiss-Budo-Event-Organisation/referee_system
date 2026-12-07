import i18n, { type Language } from "../../../i18n";
import api, { getRequest } from "../../../lib/api";
import type { GuardFields } from "../../../lib/guard";
import type { ThemeLiteral } from "../../../lib/types";

/** A registration waiting for a staff member's approval. */
export type PendingAccountType = {
    id: number;
    username: string;
    first_name: string;
    last_name: string;
    email: string;
    date_joined: string;
    /** When the registration is deleted unless approved. */
    expires: string;
};

export type GroupType = { id: number; name: string };

export type NotificationChoice = "never" | "immediate" | "daily" | "weekly";

/** The account state in the user's full profile (profile.account). */
export type AccountStateType = {
    onboarded: boolean;
    email_confirmed: boolean;
    /** The new address the user changes to, until they confirm it. */
    pending_email?: string;
    /** Only staff members may subscribe. */
    approval_notifications: NotificationChoice;
    /** Of the interface and the e-mails; empty until the frontend saves the one shown. */
    language: Language | "";
    /** Of the interface; empty until the frontend saves the one shown. */
    theme: ThemeLiteral | "";
    /** Which push notifications the user gets on the devices they turned them on for. */
    push_invitations: boolean;
    push_applications: boolean;
    /** Only sent to those who may approve accounts. */
    push_pending_accounts: boolean;
};

const NOTIFICATIONS: NotificationChoice[] = ["never", "immediate", "daily", "weekly"];

/** The choices of approval_notifications, labelled in the language shown. */
export function notificationChoices(): { value: NotificationChoice; label: string }[] {
    return NOTIFICATIONS.map((value) => ({ value, label: i18n.t(`accounts:notifications.${value}`) }));
}

export type RegistrationData = {
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    password: string;
    password_repeat: string;
};

/** An examination the new user already holds, recorded on approval. */
/** An exam already passed, recorded without a grade. */
export type HeldExamination = { license: number; date: string };

export type ApprovalData = { groups: number[]; examinations: HeldExamination[] };

export async function register(data: RegistrationData, guard: GuardFields) {
    return api.post("/api/user/register/", { ...data, ...guard });
}

export async function getPendingAccounts(signal: AbortSignal): Promise<PendingAccountType[]> {
    return getRequest("/api/accounts/pending/", signal);
}

export async function getGroups(signal: AbortSignal): Promise<GroupType[]> {
    return getRequest("/api/accounts/groups/", signal);
}

export async function approveAccount(pk: number, data: ApprovalData) {
    return api.post(`/api/accounts/pending/${pk}/approve/`, data);
}

export async function deleteAccount(pk: number) {
    return api.delete(`/api/accounts/pending/${pk}/`);
}

export type SetPasswordData = { token: string; password: string; password_repeat: string };

/**
 * Sets a password with the token from an invitation or a password link; the
 * response names the username and whether the profile is complete.
 */
export async function setPassword(data: SetPasswordData): Promise<{ data: { username: string; onboarded: boolean } }> {
    return api.post("/api/accounts/set-password/", data);
}

export async function confirmEmail(token: string) {
    return api.post("/api/accounts/confirm-email/", { token });
}

export async function sendConfirmation() {
    return api.post("/api/accounts/confirm-email/send/");
}

export async function updateUser(pk: number, data: object) {
    return api.patch(`/api/user/${pk}/`, data);
}

/** The rules of AUTH_PASSWORD_VALIDATORS in the backend's settings, for the help of new-password fields. */
export function passwordHelp(): string {
    return i18n.t("accounts:passwordHelp");
}
