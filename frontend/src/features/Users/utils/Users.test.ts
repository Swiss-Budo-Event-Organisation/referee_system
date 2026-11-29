import { describe, expect, it } from "vitest";
import { profile } from "../test/fixtures";
import { formatAddress, formatBirthday, searchUsers } from "./Users";

const anna = profile(1, "Anna Muster", {
    highest_license: { id: 3, name: "National A" },
    email: "anna@example.com",
    mobile: "079 123 45 67",
    address: { street: "Main Street", house_number: "1", area_code: "3000", city: "Bern", country: "Switzerland" },
});
const beat = profile(2, "Beat Keller", { highest_license: { id: 5, name: "Regional" }, dob: "1990-01-01" });
const users = [anna, beat];

describe("searchUsers", () => {
    it("finds everyone without a search", () => {
        expect(searchUsers(users, "  ")).toEqual(users);
    });

    it("searches the name, username and license, ignoring case", () => {
        expect(searchUsers(users, "KELLER")).toEqual([beat]);
        expect(searchUsers(users, "anna")).toEqual([anna]);
        expect(searchUsers(users, "regional")).toEqual([beat]);
    });

    it("searches what the users share", () => {
        expect(searchUsers(users, "example.com")).toEqual([anna]);
        expect(searchUsers(users, "Bern")).toEqual([anna]);
        expect(searchUsers(users, "1990")).toEqual([beat]);
        // Phone numbers are found with or without spaces.
        expect(searchUsers(users, "0791234567")).toEqual([anna]);
        expect(searchUsers(users, "079 123")).toEqual([anna]);
    });

    it("finds only users matching every word", () => {
        expect(searchUsers(users, "national bern")).toEqual([anna]);
        expect(searchUsers(users, "national keller")).toEqual([]);
    });
});

describe("formatting", () => {
    it("writes the address on one line, leaving out what is missing", () => {
        expect(formatAddress(anna.address!)).toBe("Main Street 1, 3000 Bern, Switzerland");
        expect(formatAddress({ street: "Hof", house_number: null, area_code: null, city: "Thun", country: null })).toBe(
            "Hof, Thun",
        );
    });

    it("shows the date of birth as given", () => {
        expect(formatBirthday("1990-01-01")).toBe("1 Jan 1990");
    });
});
