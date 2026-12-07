import { CSSProperties, KeyboardEvent, useEffect, useState } from "react";
import { Dropdown, Form } from "react-bootstrap";
import { useTranslation } from "react-i18next";

export type MultiSelectOption = {
    value: number;
    label: string;
    /** Indentation, e.g. for nested categories. */
    level?: number;
};

type MultiSelectDropdownProps = {
    id: string;
    options: MultiSelectOption[];
    selected: number[];
    onChange: (selected: number[]) => void;
    placeholder?: string;
    searchPlaceholder?: string;
    isInvalid?: boolean;
    disabled?: boolean;
    /** Passed on to the toggle, e.g. by FormField. */
    "aria-describedby"?: string;
    "aria-invalid"?: boolean;
    /** A button can't be aria-required, so the toggle is described as required instead. */
    "aria-required"?: boolean;
};

/**
 * A dropdown to pick several options, with a search field. Selected options
 * are ticked and the menu stays open while picking.
 *
 * The menu follows one pattern everywhere: the search field is a combobox
 * that controls a listbox of options to pick several from. The focus stays
 * in the search field; the arrow keys move through the options and Enter
 * picks or unpicks the one shown as active (the first match at the start).
 */
function MultiSelectDropdown({
    id,
    options,
    selected,
    onChange,
    placeholder,
    searchPlaceholder,
    isInvalid = false,
    disabled = false,
    "aria-describedby": describedBy,
    "aria-invalid": ariaInvalid,
    "aria-required": ariaRequired,
}: MultiSelectDropdownProps) {
    const { t } = useTranslation();
    const [query, setQuery] = useState("");
    const [active, setActive] = useState(0);
    placeholder ??= t("select.choose");
    searchPlaceholder ??= t("select.search");

    const term = query.trim().toLowerCase();
    const filtered = term ? options.filter((o) => o.label.toLowerCase().includes(term)) : options;
    const chosen = options.filter((o) => selected.includes(o.value));
    const summary = chosen.map((o) => o.label).join(", ");
    const requiredId = `${id}-required`;
    const listId = `${id}-options`;
    const optionId = (value: number) => `${id}-option-${value}`;
    const activeOption = filtered[Math.min(active, filtered.length - 1)];

    const activeId = activeOption ? optionId(activeOption.value) : undefined;

    // Keep the active option in sight while moving through a long list.
    useEffect(() => {
        if (activeId === undefined) return;
        document.getElementById(activeId)?.scrollIntoView?.({ block: "nearest" });
    }, [activeId]);
    const describedByIds = [ariaRequired ? requiredId : undefined, describedBy].filter(Boolean).join(" ") || undefined;

    function toggle(value: number) {
        onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]);
    }

    function handleSearchKey(e: KeyboardEvent<HTMLInputElement>) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (filtered.length === 0) return;
            const current = Math.min(active, filtered.length - 1);
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((current + step + filtered.length) % filtered.length);
        } else if (e.key === "Enter") {
            // Enter would submit the surrounding form; pick the active option instead.
            e.preventDefault();
            if (activeOption !== undefined) toggle(activeOption.value);
        }
    }

    return (
        <Dropdown
            autoClose="outside"
            onToggle={(show) => {
                if (!show) {
                    setQuery("");
                    setActive(0);
                }
            }}
        >
            <Dropdown.Toggle
                as="button"
                type="button"
                id={id}
                bsPrefix="form-select"
                className={`text-start text-truncate${isInvalid ? " is-invalid" : ""}`}
                disabled={disabled}
                aria-invalid={ariaInvalid || isInvalid || undefined}
                aria-describedby={describedByIds}
            >
                {chosen.length > 0 ? (
                    <>
                        <span className="badge rounded-pill text-bg-secondary me-2">
                            {chosen.length}
                            <span className="visually-hidden">{t("select.selected")}</span>
                        </span>
                        {summary}
                    </>
                ) : (
                    <span className="text-body-secondary">{placeholder}</span>
                )}
            </Dropdown.Toggle>
            {ariaRequired && (
                <span id={requiredId} className="visually-hidden">
                    {t("form.required")}
                </span>
            )}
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
                    <div id={listId} role="listbox" aria-multiselectable="true" aria-labelledby={id}>
                        {filtered.map((option) => {
                            const checked = selected.includes(option.value);
                            const isActive = option === activeOption;
                            return (
                                // The options are picked with the keys of the search field, which keeps the focus.
                                // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events
                                <div
                                    key={option.value}
                                    id={optionId(option.value)}
                                    role="option"
                                    aria-selected={checked}
                                    tabIndex={-1}
                                    className={`dropdown-item d-flex align-items-center${isActive ? " choice-active" : ""}`}
                                    // Keep the focus in the search field.
                                    onMouseDown={(e) => e.preventDefault()}
                                    onMouseEnter={() => setActive(filtered.indexOf(option))}
                                    onClick={() => toggle(option.value)}
                                >
                                    <i
                                        className={`bi bi-check-lg text-success me-2${checked ? "" : " invisible"}`}
                                        aria-hidden="true"
                                    />
                                    <span
                                        className="choice-level"
                                        style={{ "--level": option.level ?? 0 } as CSSProperties}
                                    >
                                        {option.label}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                )}
            </Dropdown.Menu>
        </Dropdown>
    );
}

export default MultiSelectDropdown;
