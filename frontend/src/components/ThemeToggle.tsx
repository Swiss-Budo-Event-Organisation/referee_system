import { useContext } from "react";
import { Nav } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { UserContext } from "../layouts/UserContext";
import { useChangeTheme } from "../features/Profile/hooks/useProfileTheme";

/**
 * Switches between the light and the dark theme; the icon shows the theme it
 * switches to. A logged-in user's choice is saved on their profile.
 */
function ThemeToggle() {
    const { t } = useTranslation();
    const { theme } = useContext(UserContext);
    const changeTheme = useChangeTheme();
    const next = theme === "dark" ? "light" : "dark";
    const label = next === "dark" ? t("theme.switchToDark") : t("theme.switchToLight");
    return (
        <Nav.Link
            as="button"
            type="button"
            className="btn btn-link border-0 text-start"
            onClick={() => changeTheme(next)}
            title={label}
        >
            <i className={next === "dark" ? "bi bi-moon-stars" : "bi bi-sun"} aria-hidden="true" />
            {/* Spelled out in the collapsed menu, where the icon alone looks lost. */}
            <span className="d-lg-none ms-2" aria-hidden="true">
                {next === "dark" ? t("theme.dark") : t("theme.light")}
            </span>
            <span className="visually-hidden">{label}</span>
        </Nav.Link>
    );
}

export default ThemeToggle;
