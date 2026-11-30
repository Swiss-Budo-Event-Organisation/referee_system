import { ReactNode, useContext } from "react";
import { Container, Nav, Navbar, NavDropdown } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import LanguageSwitcher from "./LanguageSwitcher";
import ThemeToggle from "./ThemeToggle";
import { UserContext } from "../layouts/UserContext";
import { useCanViewPendingAccounts, useHasPermission, useProfileQuery } from "../features/User/hooks/useUserQueries";
import { useProfileLanguage } from "../features/User/hooks/useProfileLanguage";
import { useProfileTheme } from "../features/User/hooks/useProfileTheme";
import { ADD_USERS } from "../features/Users/utils/Users";
import { usePendingAccountsQuery } from "../features/Accounts/hooks/useAccountQueries";

/** Whether the path lies at or below the given one, ignoring a trailing slash. */
function within(pathname: string, path: string): boolean {
    const current = pathname.replace(/\/+$/, "");
    return current === path || current.startsWith(path + "/");
}

/** A link of the navigation bar, marked while its page is shown. */
function NavItem({ to, active, children }: { to: string; active: boolean; children: ReactNode }) {
    return (
        <Nav.Link as={Link} to={to} eventKey={to} active={active} aria-current={active ? "page" : undefined}>
            {children}
        </Nav.Link>
    );
}

/**
 * The account menu on the right: profile, applications, security settings
 * and logout. It is there while the user is logged in, so it also keeps the
 * language and the theme shown in step with their profile.
 */
function AccountMenu({ pk }: { pk: number }) {
    const { t } = useTranslation();
    useProfileLanguage(pk);
    useProfileTheme(pk);
    const { pathname } = useLocation();
    const profile = useProfileQuery(pk).data;
    const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ");
    const title = (
        <>
            <i className="bi bi-person-circle me-2" aria-hidden="true" />
            {profile?.first_name || profile?.username || t("nav.account")}
        </>
    );
    return (
        <NavDropdown
            title={title}
            id="account-menu"
            align="end"
            active={["/profile", "/applications", "/security"].some((path) => within(pathname, path))}
        >
            {profile && (
                <>
                    <NavDropdown.Header>
                        <div className="fw-semibold text-body">{name || profile.username}</div>
                        {name && <div className="small">{profile.username}</div>}
                    </NavDropdown.Header>
                    <NavDropdown.Divider />
                </>
            )}
            <NavDropdown.Item as={Link} to="/profile" eventKey="/profile" active={within(pathname, "/profile")}>
                <i className="bi bi-person me-2" aria-hidden="true" />
                {t("nav.profile")}
            </NavDropdown.Item>
            <NavDropdown.Item
                as={Link}
                to="/applications"
                eventKey="/applications"
                active={within(pathname, "/applications")}
            >
                <i className="bi bi-card-checklist me-2" aria-hidden="true" />
                {t("nav.applications")}
            </NavDropdown.Item>
            <NavDropdown.Item as={Link} to="/security" eventKey="/security" active={within(pathname, "/security")}>
                <i className="bi bi-shield-lock me-2" aria-hidden="true" />
                {t("nav.security")}
            </NavDropdown.Item>
            <NavDropdown.Divider />
            <NavDropdown.Item as={Link} to="/logout" eventKey="/logout">
                <i className="bi bi-box-arrow-right me-2" aria-hidden="true" />
                {t("nav.logout")}
            </NavDropdown.Item>
        </NavDropdown>
    );
}

/** A count shown as a badge, with what it counts for screen readers. */
function CountBadge({ count, label }: { count: number; label: string }) {
    if (count === 0) return null;
    return (
        <>
            {" "}
            <span className="badge rounded-pill text-bg-danger ms-1">{count}</span>{" "}
            <span className="visually-hidden">{label}</span>
        </>
    );
}

/** A page of a menu; left out unless shown. */
type MenuPage = { to: string; icon: string; title: string; show: boolean; badge?: ReactNode };

/**
 * A menu of pages, marked while one of them is shown. Of nested pages only
 * the most specific one is marked: "All users" is not marked on /users/new.
 * It is left out if it would have no page.
 */
function PageMenu({ id, title, pages }: { id: string; title: ReactNode; pages: MenuPage[] }) {
    const { pathname } = useLocation();
    const shown = pages.filter((page) => page.show);
    if (shown.length === 0) return null;
    return (
        <NavDropdown title={title} id={id} active={shown.some((page) => within(pathname, page.to))}>
            {shown.map((page) => {
                const active =
                    within(pathname, page.to) &&
                    !shown.some((other) => other.to.startsWith(page.to + "/") && within(pathname, other.to));
                return (
                    <NavDropdown.Item
                        key={page.to}
                        as={Link}
                        to={page.to}
                        eventKey={page.to}
                        active={active}
                        aria-current={active ? "page" : undefined}
                    >
                        <i className={`bi ${page.icon} me-2`} aria-hidden="true" />
                        {page.title}
                        {page.badge}
                    </NavDropdown.Item>
                );
            })}
        </NavDropdown>
    );
}

/** The menu of the events: upcoming and past ones, and creating one for those who may. */
function EventsMenu() {
    const { t } = useTranslation();
    const canCreate = useHasPermission("competition.add_event") === true;
    const pages = [
        { to: "/events", icon: "bi-calendar-event", title: t("nav.upcomingEvents"), show: true },
        { to: "/events/past", icon: "bi-clock-history", title: t("nav.pastEvents"), show: true },
        { to: "/events/new", icon: "bi-calendar-plus", title: t("nav.newEvent"), show: canCreate },
    ];
    return <PageMenu id="events-menu" title={t("nav.events")} pages={pages} />;
}

/**
 * The menu of the user pages: the list of all users for every logged-in
 * user, adding a user for those who may, and the accounts awaiting
 * approval, with how many are waiting, for those who may see them.
 */
function UsersMenu() {
    const { t } = useTranslation();
    const canViewPending = useCanViewPendingAccounts() === true;
    const canAdd = useHasPermission(ADD_USERS) === true;
    const count = usePendingAccountsQuery(canViewPending).data?.length ?? 0;
    const pages = [
        { to: "/users", icon: "bi-people", title: t("nav.allUsers"), show: true },
        { to: "/users/new", icon: "bi-person-plus", title: t("nav.addUser"), show: canAdd },
        {
            to: "/users/pending",
            icon: "bi-person-check",
            title: t("nav.pendingAccounts"),
            show: canViewPending,
            badge: <CountBadge count={count} label={t("nav.waiting")} />,
        },
    ];
    const title = (
        <>
            {t("nav.users")}
            <CountBadge count={count} label={t("nav.accountsWaiting")} />
        </>
    );
    return <PageMenu id="users-menu" title={title} pages={pages} />;
}

export function Header() {
    const { t } = useTranslation();
    const { user } = useContext(UserContext);
    const { pathname } = useLocation();
    const loggedIn = Boolean(user.isAuthenticated);
    return (
        <Navbar expand="lg" className="bg-body-tertiary border-bottom shadow-sm" fixed="top" collapseOnSelect>
            <Container>
                <Navbar.Brand as={Link} to="/" className="fw-semibold">
                    <i className="bi bi-person-badge me-2 text-primary" aria-hidden="true" />
                    {t("app")}
                </Navbar.Brand>
                <Navbar.Toggle aria-controls="main-navbar" />
                <Navbar.Collapse id="main-navbar">
                    <Nav className="me-auto">
                        {loggedIn && (
                            <>
                                <EventsMenu />
                                <UsersMenu />
                            </>
                        )}
                    </Nav>
                    <Nav className="align-items-lg-center gap-lg-1">
                        <LanguageSwitcher />
                        <ThemeToggle />
                        {loggedIn && user.id !== undefined && <AccountMenu pk={user.id} />}
                        {!loggedIn && (
                            <NavItem to="/login" active={within(pathname, "/login")}>
                                <i className="bi bi-box-arrow-in-right me-2" aria-hidden="true" />
                                {t("nav.login")}
                            </NavItem>
                        )}
                    </Nav>
                </Navbar.Collapse>
            </Container>
        </Navbar>
    );
}
