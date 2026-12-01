import { LANGUAGE_NAMES, LANGUAGES } from "../../../i18n/index";

/**
 * The options of a select for the language of a user's e-mails, each
 * language named in itself. An empty choice is offered when `unset` labels it.
 */
function LanguageOptions({ unset }: { unset?: string }) {
    return (
        <>
            {unset !== undefined && <option value="">{unset}</option>}
            {LANGUAGES.map((language) => (
                <option key={language} value={language} lang={language}>
                    {LANGUAGE_NAMES[language]}
                </option>
            ))}
        </>
    );
}

export default LanguageOptions;
