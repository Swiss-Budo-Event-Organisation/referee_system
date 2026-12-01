import axios from "axios";
import { currentLanguage } from "../i18n";
import { refreshToken, validToken } from "./auth";

export const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL,
});

// Requests are not de-duplicated here: react-query already does it for the
// queries, and its signal cancels them. Aborting by URL and method would also
// cancel different saves to the same resource.
api.interceptors.request.use(async (config) => {
    const token = await validToken();
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    // The backend answers in the language shown, not the browser's.
    config.headers["Accept-Language"] = currentLanguage();
    return config;
});

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const config = error.config;
        // The access token may have been rejected before it expired, e.g.
        // after a restart of the server. Try once more with a fresh one.
        if (config && error.response?.status === 401 && !config._retried) {
            config._retried = true;
            const token = await refreshToken();
            if (token) {
                config.headers.Authorization = `Bearer ${token}`;
                return api.request(config);
            }
        }
        return Promise.reject(error);
    },
);

export async function getRequest<T>(url: string, signal: AbortSignal): Promise<T> {
    return (await api.get<T>(url, { signal })).data;
}

export default api;
