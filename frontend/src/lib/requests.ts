import api, { getRequest } from "./api";
import { AddressType, LicenseType, RefereeOptionType } from "./types";

export async function getAddress(pk: number, signal: AbortSignal): Promise<AddressType> {
    return getRequest(`/api/address/${pk}/`, signal);
}

/** Create the user's personal address, replacing their previous one. */
export async function createPersonalAddress(data: AddressType) {
    return api.post("/api/address/", { ...data, personal: true });
}

export async function updateAddress(pk: number, data: Partial<AddressType>) {
    return api.patch(`/api/address/${pk}/`, data);
}

export async function getLicenses(signal: AbortSignal): Promise<LicenseType[]> {
    return getRequest("/api/licenses/", signal);
}

export async function getReferees(signal: AbortSignal): Promise<RefereeOptionType[]> {
    return getRequest("/api/referees/", signal);
}
