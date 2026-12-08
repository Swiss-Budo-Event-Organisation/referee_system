import { ReactNode, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { RefereeOptionType } from "../lib/types";
import SearchSelect from "./SearchSelect";

type Props = {
    /** The id of the field; its help gets "<id>-help". */
    id: string;
    label: string;
    /** The referees to choose from. */
    options: RefereeOptionType[];
    onAdd: (referee: RefereeOptionType) => void;
    /** Shown while none is chosen. */
    placeholder: string;
    /** The text of the button. */
    addLabel: ReactNode;
    help?: string;
    disabled?: boolean;
    className?: string;
};

/** Search a referee in a list and add them, e.g. one who did not apply. */
function RefereePicker({ id, label, options, onAdd, placeholder, addLabel, help, disabled, className }: Props) {
    const [selected, setSelected] = useState<number | null>(null);
    const helpId = help ? `${id}-help` : undefined;
    // A referee added elsewhere in the meantime can't be added again.
    const referee = options.find((r) => r.id === selected);

    function add() {
        if (!referee) return;
        onAdd(referee);
        setSelected(null);
    }

    return (
        <Form.Group className={className}>
            <Form.Label htmlFor={id}>{label}</Form.Label>
            <div className="d-flex gap-2">
                <SearchSelect
                    id={id}
                    options={options.map((r) => ({ value: r.id, label: r.name }))}
                    value={referee ? referee.id : null}
                    onChange={setSelected}
                    placeholder={placeholder}
                    disabled={disabled}
                    aria-describedby={helpId}
                />
                <Button variant="outline-primary" className="text-nowrap" onClick={add} disabled={disabled || !referee}>
                    {addLabel}
                </Button>
            </div>
            {help && <Form.Text id={helpId}>{help}</Form.Text>}
        </Form.Group>
    );
}

export default RefereePicker;
