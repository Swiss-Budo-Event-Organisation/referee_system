/**
 * The errors of the Django REST framework API, read from a failed request.
 * DRF answers a refused request with its messages by field, e.g.
 * {"email": ["..."]}, {"detail": "..."} or nested ones such as
 * {"competitions": {"0": {"invitor": ["..."]}}}.
 */
import i18n from "../i18n";

/** Field errors of a DRF response, e.g. {"email": ["..."]}; "general" for those of no field. */
export type FieldErrors = Record<string, string[]>;

type ResponseLike = { response?: { status?: number; data?: unknown } };

/** The HTTP status of a failed request, e.g. 404, or undefined without an answer. */
export function httpStatus(error: unknown): number | undefined {
    return (error as ResponseLike | null | undefined)?.response?.status;
}

/** The body of the answer to a failed request, if there is one. */
export function responseData(error: unknown): unknown {
    return (error as ResponseLike | null | undefined)?.response?.data;
}

/** The body of the answer as an object, or undefined if it is none (e.g. an HTML error page). */
function responseObject(error: unknown): Record<string, unknown> | undefined {
    const data = responseData(error);
    return data && typeof data === "object" ? (data as Record<string, unknown>) : undefined;
}

/** Every message of a DRF error, also the nested ones, in order. */
export function flattenMessages(value: unknown): string[] {
    if (Array.isArray(value)) return value.flatMap(flattenMessages);
    if (value && typeof value === "object") return Object.values(value).flatMap(flattenMessages);
    return [String(value)];
}

/**
 * The messages of a refused request, or the fallback if the answer has
 * none to show (no answer, or not a DRF error).
 */
export function errorMessages(error: unknown, fallback: string): string[] {
    const data = responseObject(error);
    return data ? flattenMessages(data) : [fallback];
}

/**
 * The code the backend adds to some errors, e.g. "form_expired". The message
 * is translated, so forms act on the code instead.
 */
export function errorCode(error: unknown): string | undefined {
    const code = responseObject(error)?.code;
    return typeof code === "string" ? code : undefined;
}

/** The "detail" of a DRF error, e.g. the reason of a 403, if it has one. */
export function errorDetail(error: unknown): string | undefined {
    const detail = responseObject(error)?.detail;
    return typeof detail === "string" ? detail : undefined;
}

/**
 * The errors of a DRF response by field. Nested errors such as
 * {"referee": {"phone": [...]}} are listed under the inner field.
 */
export function fieldErrors(error: unknown): FieldErrors {
    const data = responseObject(error);
    if (!data) return { general: [i18n.t("errors.tryAgain")] };
    const errors = { ...data };
    // The code next to a detail is for errorCode, not a field.
    if ("detail" in errors && typeof errors.code === "string") delete errors.code;
    return errorsByField(errors);
}

function errorsByField(data: Record<string, unknown>): FieldErrors {
    const errors: FieldErrors = {};
    for (const [field, value] of Object.entries(data)) {
        if (value && typeof value === "object" && !Array.isArray(value)) {
            Object.assign(errors, errorsByField(value as Record<string, unknown>));
            continue;
        }
        const key = field === "non_field_errors" || field === "detail" ? "general" : field;
        errors[key] = (Array.isArray(value) ? value : [value]).map(String);
    }
    return errors;
}
