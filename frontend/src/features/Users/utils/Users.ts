import { getRequest } from "../../../lib/api";
import { AddressType } from "../../../lib/types";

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
    highest_license: { id: number; name: string } | null;
    email: string | null;
    phone: string | null;
    mobile: string | null;
    dob: string | null;
    address: AddressType | null;
};

export async function getUserProfiles(signal: AbortSignal): Promise<UserProfileType[]> {
    return getRequest("/api/profiles/", signal);
}

/** The address on one line, e.g. "Main Street 1, 3000 Bern, Switzerland". */
export function formatAddress(address: AddressType): string {
    const street = [address.street, address.house_number].filter(Boolean).join(" ");
    const city = [address.area_code, address.city].filter(Boolean).join(" ");
    return [street, city, address.country].filter(Boolean).join(", ");
}

/** A date of birth (YYYY-MM-DD) as it is shown, e.g. "1 Jan 1990", the same in every time zone. */
export function formatBirthday(dob: string): string {
    const [year, month, day] = dob.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("en-GB", { dateStyle: "medium" });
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
