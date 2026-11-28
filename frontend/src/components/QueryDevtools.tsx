import { lazy, Suspense } from "react";

// Only in the development server: import.meta.env.DEV is false in `vite build`,
// so the devtools are left out of the production bundle altogether.
const ReactQueryDevtools = import.meta.env.DEV
    ? lazy(() => import("@tanstack/react-query-devtools").then((m) => ({ default: m.ReactQueryDevtools })))
    : null;

/** TanStack Query's devtools, in development only. */
function QueryDevtools() {
    if (ReactQueryDevtools === null) return null;
    return (
        <Suspense>
            <ReactQueryDevtools />
        </Suspense>
    );
}

export default QueryDevtools;
