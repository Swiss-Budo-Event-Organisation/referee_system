import { RefObject, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

const APP = "Referee Admin";

/** The pages' titles by path, the most specific first. */
const TITLES: [RegExp, string][] = [
    [/^\/events\/new$/, "New event"],
    [/^\/events\/past$/, "Past events"],
    [/^\/events\/\d+\/details$/, "Applications overview"],
    [/^\/events\/\d+\/edit$/, "Edit event"],
    [/^\/events\/\d+$/, "Event"],
    [/^\/events$/, "Upcoming events"],
    [/^\/competitions\/\d+\/invitation$/, "Invitation"],
    [/^\/competitions\/\d+\/attendance\/grades$/, "Grades"],
    [/^\/competitions\/\d+\/attendance$/, "Attendance"],
    [/^\/users\/new$/, "Add user"],
    [/^\/users$/, "Users"],
    [/^\/profile$/, "Profile"],
    [/^\/applications$/, "My applications"],
    [/^\/security$/, "Security"],
    [/^\/onboarding$/, "Welcome"],
    [/^\/accounts\/pending$/, "Accounts awaiting approval"],
    [/^\/confirm-email$/, "Confirm your e-mail address"],
    [/^\/set-password$/, "Set your password"],
    [/^\/login$/, "Log in"],
    [/^\/logout$/, "Log out"],
    [/^\/register$/, "Register"],
];

/** The title of the page at the path, e.g. "Profile – Referee Admin". */
export function pageTitle(pathname: string): string {
    const path = pathname.replace(/\/+$/, "") || "/";
    const title = TITLES.find(([pattern]) => pattern.test(path))?.[1];
    return title ? `${title} – ${APP}` : APP;
}

/**
 * Names the document after the page shown and, when the user moves to
 * another page, moves the focus to the main content, so screen readers
 * announce the new page instead of staying on the link that was used.
 */
export function usePageTitle(main: RefObject<HTMLElement | null>) {
    const { pathname } = useLocation();
    const first = useRef(true);
    useEffect(() => {
        document.title = pageTitle(pathname);
        if (first.current) {
            first.current = false;
            return;
        }
        main.current?.focus({ preventScroll: true });
        window.scrollTo({ top: 0 });
    }, [pathname, main]);
}
