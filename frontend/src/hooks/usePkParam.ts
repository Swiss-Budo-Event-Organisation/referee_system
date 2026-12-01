import { useParams } from "react-router-dom";

/** The id in a page's path (the route's :pk), or undefined unless it is a whole number. */
export function pkParam(pk: string | undefined): number | undefined {
    if (!pk) return undefined;
    const id = Number(pk);
    return Number.isInteger(id) ? id : undefined;
}

/** The :pk of the current route as a number, or undefined if it is none. */
export function usePkParam(): number | undefined {
    return pkParam(useParams().pk);
}
