import { Suspense, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Outlet } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import { ThemeLiteral, UserType } from "../lib/types";
import { UserContext } from "./UserContext";
import { usePageTitle } from "./usePageTitle";
import { getUser } from "../lib/auth";
import { Header } from "../components/Header";
import { Footer } from "../components/Footer";

function MainLayout() {
    const { t } = useTranslation();
    const preferesDarkMode = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const defaultTheme: ThemeLiteral = preferesDarkMode ? "dark" : "light";
    const stored = localStorage.getItem("theme");
    const selectedTheme: ThemeLiteral = stored === "light" || stored === "dark" ? stored : defaultTheme;
    if (stored !== selectedTheme) localStorage.setItem("theme", selectedTheme);
    document.documentElement.setAttribute("data-bs-theme", selectedTheme);
    const id = getUser();
    const [user, setUser] = useState<UserType>({ id, isAuthenticated: id !== undefined });
    const [theme, setThemeState] = useState<ThemeLiteral>(selectedTheme);
    const main = useRef<HTMLElement>(null);
    usePageTitle(main);
    /** Shows the theme and remembers it in this browser. */
    function setTheme(next: ThemeLiteral): void {
        document.documentElement.setAttribute("data-bs-theme", next);
        localStorage.setItem("theme", next);
        setThemeState(next);
    }
    return (
        <UserContext.Provider value={{ user, setUser, theme, setTheme }}>
            <a
                href="#main"
                className="visually-hidden-focusable position-fixed top-0 start-0 m-2 px-3 py-2 bg-body border rounded shadow"
                style={{ zIndex: 1100 }}
            >
                {t("skipToMain")}
            </a>
            <header>
                <Header />
            </header>
            <Suspense>
                {/* Focused after moving to another page, so it is announced; not a tab stop. */}
                <main id="main" ref={main} tabIndex={-1} className="container">
                    <Outlet />
                </main>
            </Suspense>
            <ToastContainer autoClose={10000} />
            <Footer />
        </UserContext.Provider>
    );
}

export default MainLayout;
