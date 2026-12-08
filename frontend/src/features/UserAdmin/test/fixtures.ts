import { UserProfileType } from "../utils/Users";

/** A user who shares nothing and has no license, unless changed. */
export function profile(id: number, name: string, changes: Partial<UserProfileType> = {}): UserProfileType {
    const [first_name, last_name = ""] = name.split(" ");
    return {
        id,
        username: first_name.toLowerCase(),
        first_name,
        last_name,
        name,
        is_active: true,
        highest_license: null,
        email: null,
        phone: null,
        mobile: null,
        dob: null,
        address: null,
        can_change: false,
        can_delete: false,
        can_set_active: false,
        ...changes,
    };
}
