import { CSSProperties, KeyboardEvent, useState } from "react";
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
    placeholder ??= t("select.choose");
    searchPlaceholder ??= t("select.search");

    const term = query.trim().toLowerCase();
    const filtered = term ? options.filter((o) => o.label.toLowerCase().includes(term)) : options;
    const chosen = options.filter((o) => selected.includes(o.value));
    const summary = chosen.map((o) => o.label).join(", ");
    const requiredId = `${id}-required`;
    const describedByIds = [ariaRequired ? requiredId : undefined, describedBy].filter(Boolean).join(" ") || undefined;

    function toggle(value: number) {
        onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]);
    }

    function handleSearchKey(e: KeyboardEvent<HTMLInputElement>) {
        // Enter would submit the surrounding form; pick the first match instead.
        if (e.key === "Enter") {
            e.preventDefault();
            if (filtered.length > 0) toggle(filtered[0].value);
        }
    }

    return (
        <Dropdown
            autoClose="outside"
            onToggle={(show) => {
                if (!show) setQuery("");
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
                        placeholder={searchPlaceholder}
                        aria-label={searchPlaceholder}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={handleSearchKey}
                        // The user opened the menu to search in it.
                        // eslint-disable-next-line jsx-a11y-x/no-autofocus
                        autoFocus
                    />
                </div>
                {filtered.length === 0 && (
                    <Dropdown.ItemText className="text-body-secondary">{t("select.noMatches")}</Dropdown.ItemText>
                )}
                {filtered.map((option) => {
                    const checked = selected.includes(option.value);
                    return (
                        <Dropdown.Item
                            key={option.value}
                            as="button"
                            type="button"
                            role="menuitemcheckbox"
                            aria-checked={checked}
                            className="d-flex align-items-center"
                            onClick={() => toggle(option.value)}
                        >
                            <i
                                className={`bi bi-check-lg text-success me-2${checked ? "" : " invisible"}`}
                                aria-hidden="true"
                            />
                            <span className="choice-level" style={{ "--level": option.level ?? 0 } as CSSProperties}>
                                {option.label}
                            </span>
                        </Dropdown.Item>
                    );
                })}
            </Dropdown.Menu>
        </Dropdown>
    );
}

export default MultiSelectDropdown;
