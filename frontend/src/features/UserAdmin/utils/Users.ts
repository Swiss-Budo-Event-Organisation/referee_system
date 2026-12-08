import i18n, { type Language } from "../../../i18n";
import { formatDate } from "../../../lib/helper";
import api, { getRequest } from "../../../lib/api";
import { AddressType } from "../../../lib/types";
import { HeldExamination } from "../../Accounts/utils/Accounts";

/**
 * A user as other users see them (api/profiles/). Each piece of personal
 * information is null unless the user shares it; the highest license is
 * null if they passed no exam.
 */
export type UserProfileType = {
    id: number;
    username: string;
    first_name: string;
    last_name: string;
    name: string;
    /** False for deactivated users, whom only staff members see. */
    is_active: boolean;
    highest_license: { id: number; name: string } | null;
    email: string | null;
    phone: string | null;
    mobile: string | null;
    dob: string | null;
    address: AddressType | null;
    /** Whether the logged-in user may edit this user. */
    can_change: boolean;
    /** Whether the logged-in user may delete this user (the delete_user permission). */
    can_delete: boolean;
    /** Whether the logged-in user may deactivate or reactivate this user (staff members). */
    can_set_active: boolean;
};

/**
 * What those who may change other users edit (api/users/<pk>/manage/),
 * shared or not. Empty phone numbers are "", a missing date of birth null.
 */
/** The second factors a user set up, shown to staff members. */
export type SecurityType = {
    totp: boolean;
    recovery_codes: boolean;
    passkeys: number;
};

export type ManagedUserType = {
    id: number;
    username: string;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    mobile: string;
    dob: string | null;
    /** Of the user's e-mails; empty until set. */
    language: Language | "";
    /** Null unless the current user is a staff member who may reset it. */
    security: SecurityType | null;
    /** The ids of the user's groups; null unless the current user is a staff member who may assign them. */
    groups: number[] | null;
};

export type ManagedUserData = Omit<ManagedUserType, "id" | "security" | "groups"> & {
    /** Left out to keep the groups, for those who may not assign them. */
    groups?: number[];
};

/** The permission to create users, who are then invited to set a password. */
export const ADD_USERS = "auth.add_user";

/**
 * A user to create: the username is taken from the e-mail address if
 * empty. Examinations they already passed may be recorded with them.
 */
export type NewUserData = {
    first_name: string;
    last_name: string;
    email: string;
    username: string;
    examinations: HeldExamination[];
    /** Of the invitation and later e-mails. */
    language: Language;
};

/** What the form to create users may offer: the licenses one may record examinations for. */
export type CreateUserOptions = { examinable_licenses: number[] };

export async function getCreateUserOptions(signal: AbortSignal): Promise<CreateUserOptions> {
    return getRequest("/api/accounts/users/", signal);
}

export async function createUser(data: NewUserData): Promise<{ data: { id: number; username: string } }> {
    return api.post("/api/accounts/users/", data);
}

export async function getUserProfiles(signal: AbortSignal): Promise<UserProfileType[]> {
    return getRequest("/api/profiles/", signal);
}

export async function getManagedUser(pk: number, signal: AbortSignal): Promise<ManagedUserType> {
    return getRequest(`/api/users/${pk}/manage/`, signal);
}

export async function updateManagedUser(pk: number, data: ManagedUserData) {
    return api.patch(`/api/users/${pk}/manage/`, data);
}

/** What confirms deleting an account: its name, typed; those who delete others may leave out the e-mail. */
export type DeleteConfirmation = { confirm: string; notify?: boolean };

/** Marks the account deleted; the backend keeps it in earlier invitations and anonymises it a year later. */
export async function deleteUser(pk: number, data: DeleteConfirmation) {
    return api.delete(`/api/users/${pk}/manage/`, { data });
}

/** Deactivates the user, who can then no longer log in, or reactivates them. */
export async function setUserActive(pk: number, active: boolean): Promise<{ id: number; is_active: boolean }> {
    return (await api.post(`/api/users/${pk}/active/`, { active })).data;
}

/** Deletes the logged-in user's own account. */
export async function deleteOwnAccount(confirm: string) {
    return api.post("/api/user/delete/", { confirm });
}

/** The second factors in words, e.g. "an authenticator app and 2 passkeys". */
export function describeFactors({ totp, recovery_codes, passkeys }: SecurityType): string {
    const parts = [
        totp && i18n.t("users:factors.totp"),
        recovery_codes && i18n.t("users:factors.recoveryCodes"),
        passkeys > 0 && i18n.t("users:factors.passkeys", { count: passkeys }),
    ].filter((part): part is string => Boolean(part));
    if (parts.length <= 1) return parts[0] ?? "";
    return i18n.t("users:factors.list", { first: parts.slice(0, -1).join(", "), last: parts[parts.length - 1] });
}

/** Removes the user's authenticator app, recovery codes and passkeys. */
export async function removeSecondFactors(pk: number): Promise<{ detail: string; removed: number }> {
    return (await api.post(`/api/users/${pk}/security/remove-factors/`)).data;
}

/** Sends the user a link to set a new password; older links stop working. */
export async function sendPasswordLink(pk: number): Promise<{ detail: string }> {
    return (await api.post(`/api/users/${pk}/security/password-link/`)).data;
}

/** The address on one line, e.g. "Main Street 1, 3000 Bern, Switzerland". */
export function formatAddress(address: AddressType): string {
    const street = [address.street, address.house_number].filter(Boolean).join(" ");
    const city = [address.area_code, address.city].filter(Boolean).join(" ");
    return [street, city, address.country].filter(Boolean).join(", ");
}

/** A date of birth (YYYY-MM-DD) as it is shown, e.g. "1 Jan 1990", the same in every time zone. */
export function formatBirthday(dob: string): string {
    return formatDate(dob);
}

/** Everything a search can find a user by, in lower case. */
function searchText(user: UserProfileType): string {
    const values = [
        user.name,
        user.username,
        user.highest_license?.name,
        user.email,
        user.phone,
        user.mobile,
        // Phone numbers are also found without their spaces.
        user.phone?.replace(/\s+/g, ""),
        user.mobile?.replace(/\s+/g, ""),
        user.dob && formatBirthday(user.dob),
        user.address && formatAddress(user.address),
    ];
    return values.filter(Boolean).join("\n").toLowerCase();
}

/**
 * The users matching the search: each of its words must appear in the
 * name, username, highest license or anything else they share. Case does
 * not matter; an empty search matches everyone.
 */
export function searchUsers(users: UserProfileType[], search: string): UserProfileType[] {
    const terms = search.toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length === 0) return users;
    return users.filter((user) => {
        const text = searchText(user);
        return terms.every((term) => text.includes(term));
    });
}
