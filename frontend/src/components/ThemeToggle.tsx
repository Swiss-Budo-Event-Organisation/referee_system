import { useContext } from "react";
import { Nav } from "react-bootstrap";
import { UserContext } from "../layouts/UserContext";

/** Switches between the light and the dark theme; the icon shows the theme it switches to. */
function ThemeToggle() {
    const { theme, toggleTheme } = useContext(UserContext);
    const next = theme === "dark" ? "light" : "dark";
    const label = `Switch to the ${next} theme`;
    return (
        <Nav.Link
            as="button"
            type="button"
            className="btn btn-link border-0 text-start"
            onClick={() => toggleTheme()}
            title={label}
        >
            <i className={next === "dark" ? "bi bi-moon-stars" : "bi bi-sun"} aria-hidden="true" />
            {/* Spelled out in the collapsed menu, where the icon alone looks lost. */}
            <span className="d-lg-none ms-2" aria-hidden="true">
                {next === "dark" ? "Dark theme" : "Light theme"}
            </span>
            <span className="visually-hidden">{label}</span>
        </Nav.Link>
    );
}

export default ThemeToggle;
