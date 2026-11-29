import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import { resources } from "./resources";

/** The languages of the interface, by their code. */
export const LANGUAGES = ["en", "de", "fr"] as const;
export type Language = (typeof LANGUAGES)[number];

/** Each language in itself, as offered in the language menu. */
export const LANGUAGE_NAMES: Record<Language, string> = { en: "English", de: "Deutsch", fr: "Français" };

/** Key of the language the user picked in localStorage. */
export const LANGUAGE_KEY = "language";

/** The locale of dates and numbers: Swiss German and French, British English. */
const LOCALES: Record<Language, string> = { en: "en-GB", de: "de-CH", fr: "fr-CH" };

/** The language shown, one of LANGUAGES. */
export function currentLanguage(): Language {
    const language = i18n.resolvedLanguage;
    return (LANGUAGES as readonly string[]).includes(language ?? "") ? (language as Language) : "en";
}

/** The locale for formatting dates in the language shown, e.g. "de-CH". */
export function locale(): string {
    return LOCALES[currentLanguage()];
}

/**
 * Shows the interface in the language and remembers the choice in this
 * browser. Until the user picks one, the browser's preferred language is
 * used, so nothing is stored on detection.
 */
export function changeLanguage(language: Language) {
    localStorage.setItem(LANGUAGE_KEY, language);
    return i18n.changeLanguage(language);
}

i18n.on("languageChanged", () => {
    document.documentElement.setAttribute("lang", currentLanguage());
});

i18n.use(LanguageDetector)
    .use(initReactI18next)
    .init({
        resources,
        supportedLngs: LANGUAGES,
        // "de-CH" and "fr-BE" are shown in German and French.
        nonExplicitSupportedLngs: true,
        load: "languageOnly",
        fallbackLng: "en",
        defaultNS: "common",
        ns: Object.keys(resources.en),
        detection: {
            order: ["localStorage", "navigator"],
            lookupLocalStorage: LANGUAGE_KEY,
            caches: [],
        },
        interpolation: {
            // React escapes the text itself.
            escapeValue: false,
        },
    });

export default i18n;
