import { NavDropdown } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { currentLanguage, LANGUAGE_NAMES, LANGUAGES } from "../i18n";
import { useChangeLanguage } from "../features/Profile/hooks/useProfileLanguage";

/**
 * The menu to pick the language of the interface. Its title shows the
 * language in use; each language is named in itself, so users find their
 * own even when they do not understand the current one. A logged-in user's
 * choice is saved on their profile.
 */
function LanguageSwitcher() {
    const { t } = useTranslation();
    const changeLanguage = useChangeLanguage();
    const current = currentLanguage();
    const title = (
        <>
            <i className="bi bi-translate" aria-hidden="true" />
            {/* The code in the navbar; spelled out in the collapsed menu, like the theme. */}
            <span className="ms-2 text-uppercase d-none d-lg-inline" aria-hidden="true">
                {current}
            </span>
            <span className="ms-2 d-lg-none" aria-hidden="true">
                {LANGUAGE_NAMES[current]}
            </span>
            <span className="visually-hidden">{t("language.menu", { language: LANGUAGE_NAMES[current] })}</span>
        </>
    );
    return (
        <NavDropdown title={title} id="language-menu" align="end">
            {LANGUAGES.map((language) => (
                <NavDropdown.Item
                    key={language}
                    as="button"
                    type="button"
                    lang={language}
                    active={language === current}
                    aria-current={language === current ? "true" : undefined}
                    onClick={() => changeLanguage(language)}
                >
                    {LANGUAGE_NAMES[language]}
                </NavDropdown.Item>
            ))}
        </NavDropdown>
    );
}

export default LanguageSwitcher;
