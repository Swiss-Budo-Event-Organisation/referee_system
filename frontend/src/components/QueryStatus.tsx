import { ReactNode } from "react";
import { Alert } from "react-bootstrap";
import { httpStatus } from "../lib/errors";
import LoadError from "./LoadError";
import LoadingIndicator from "./LoadingIndicator";
import NotFound from "./NotFound";

/** The parts of a react-query result QueryStatus reads. */
type QueryLike<T> = {
    data: T | undefined;
    isLoading: boolean;
    isError: boolean;
    error: unknown;
    refetch: () => unknown;
};

type Props<T> = {
    query: QueryLike<T>;
    /** The page's h1, also shown above an error. */
    title: string;
    /** What could not be loaded, e.g. "The event could not be loaded." */
    loadError: string;
    /** Why the user may not see it, for a 403; without it a 403 shows loadError. */
    forbidden?: string;
    /** The page once the data is loaded. */
    children: (data: T) => ReactNode;
};

/**
 * The states of the query a page shows: loading, not found (404), forbidden
 * (403) and other errors with a way to try again, under the page's h1.
 */
function QueryStatus<T>({ query, title, loadError, forbidden, children }: Props<T>) {
    if (query.isLoading) return <LoadingIndicator />;
    if (query.isError || query.data === undefined) {
        const status = httpStatus(query.error);
        if (status === 404) return <NotFound />;
        return (
            <>
                <h1>{title}</h1>
                {status === 403 && forbidden ? (
                    <Alert variant="warning">{forbidden}</Alert>
                ) : (
                    <LoadError message={loadError} onRetry={() => query.refetch()} />
                )}
            </>
        );
    }
    return children(query.data);
}

export default QueryStatus;
