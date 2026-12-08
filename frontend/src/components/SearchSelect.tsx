import { KeyboardEvent, useEffect, useState } from "react";
import { Dropdown, Form } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { matchesSearch } from "../lib/helper";

export type SearchSelectOption = {
    value: number;
    label: string;
};

type SearchSelectProps = {
    id: string;
    options: SearchSelectOption[];
    /** The chosen option, or null while none is chosen. */
    value: number | null;
    onChange: (value: number) => void;
    placeholder?: string;
    searchPlaceholder?: string;
    disabled?: boolean;
    size?: "sm";
    /** Passed on to the toggle, e.g. by a help text. */
    "aria-describedby"?: string;
    /** Names the toggle when there is no visible label for it. */
    "aria-label"?: string;
};

/**
 * A dropdown to choose one option from a long list, with a search field.
 *
 * The menu follows the pattern of `MultiSelectDropdown`: the search field is
 * a combobox that controls a listbox of options. The focus stays in the
 * search field; the arrow keys move through the options and Enter chooses
 * the one shown as active (the first match at the start). Choosing closes
 * the menu and returns the focus to the toggle.
 */
function SearchSelect({
    id,
    options,
    value,
    onChange,
    placeholder,
    searchPlaceholder,
    disabled = false,
    size,
    "aria-describedby": describedBy,
    "aria-label": ariaLabel,
}: SearchSelectProps) {
    const { t } = useTranslation();
    const [show, setShow] = useState(false);
    const [query, setQuery] = useState("");
    const [active, setActive] = useState(0);
    placeholder ??= t("select.choose");
    searchPlaceholder ??= t("select.search");

    const filtered = options.filter((o) => matchesSearch(o.label, query));
    const chosen = options.find((o) => o.value === value);
    const listId = `${id}-options`;
    const optionId = (v: number) => `${id}-option-${v}`;
    const activeOption = filtered[Math.min(active, filtered.length - 1)];
    const activeId = activeOption ? optionId(activeOption.value) : undefined;

    // Keep the active option in sight while moving through a long list.
    useEffect(() => {
        if (!show || activeId === undefined) return;
        document.getElementById(activeId)?.scrollIntoView?.({ block: "nearest" });
    }, [show, activeId]);

    function toggleMenu(next: boolean) {
        setShow(next);
        if (!next) {
            setQuery("");
            setActive(0);
        }
    }

    function choose(option: SearchSelectOption) {
        onChange(option.value);
        toggleMenu(false);
        document.getElementById(id)?.focus();
    }

    function handleSearchKey(e: KeyboardEvent<HTMLInputElement>) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (filtered.length === 0) return;
            const current = Math.min(active, filtered.length - 1);
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((current + step + filtered.length) % filtered.length);
        } else if (e.key === "Enter") {
            // Enter would submit the surrounding form; choose the active option instead.
            e.preventDefault();
            if (activeOption !== undefined) choose(activeOption);
        }
    }

    return (
        <Dropdown show={show} onToggle={toggleMenu} className="flex-grow-1">
            <Dropdown.Toggle
                as="button"
                type="button"
                id={id}
                bsPrefix="form-select"
                className={`text-start text-truncate${size ? ` form-select-${size}` : ""}`}
                disabled={disabled}
                aria-label={ariaLabel}
                aria-describedby={describedBy}
            >
                {chosen ? chosen.label : <span className="text-body-secondary">{placeholder}</span>}
            </Dropdown.Toggle>
            <Dropdown.Menu className="w-100 pt-0 shadow choice-menu">
                <div className="p-2 border-bottom sticky-top bg-body">
                    <Form.Control
                        type="search"
                        size="sm"
                        role="combobox"
                        aria-expanded={filtered.length > 0}
                        aria-controls={filtered.length > 0 ? listId : undefined}
                        aria-autocomplete="list"
                        aria-activedescendant={activeId}
                        placeholder={searchPlaceholder}
                        aria-label={searchPlaceholder}
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setActive(0);
                        }}
                        onKeyDown={handleSearchKey}
                        // The user opened the menu to search in it.
                        // eslint-disable-next-line jsx-a11y-x/no-autofocus
                        autoFocus
                    />
                </div>
                {filtered.length === 0 ? (
                    <Dropdown.ItemText className="text-body-secondary">{t("select.noMatches")}</Dropdown.ItemText>
                ) : (
                    // Named by the toggle, which takes the field's label.
                    <div id={listId} role="listbox" aria-labelledby={id}>
                        {filtered.map((option) => {
                            const isActive = option === activeOption;
                            return (
                                // The options are chosen with the keys of the search field, which keeps the focus.
                                // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events
                                <div
                                    key={option.value}
                                    id={optionId(option.value)}
                                    role="option"
                                    aria-selected={option.value === value}
                                    tabIndex={-1}
                                    className={`dropdown-item d-flex align-items-center${isActive ? " choice-active" : ""}`}
                                    // Keep the focus in the search field.
                                    onMouseDown={(e) => e.preventDefault()}
                                    onMouseEnter={() => setActive(filtered.indexOf(option))}
                                    onClick={() => choose(option)}
                                >
                                    <i
                                        className={`bi bi-check-lg text-success me-2${option.value === value ? "" : " invisible"}`}
                                        aria-hidden="true"
                                    />
                                    {option.label}
                                </div>
                            );
                        })}
                    </div>
                )}
            </Dropdown.Menu>
        </Dropdown>
    );
}

export default SearchSelect;
