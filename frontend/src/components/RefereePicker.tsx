import { ReactNode, useState } from "react";
import { Button, Form, InputGroup } from "react-bootstrap";
import { RefereeOptionType } from "../lib/types";

type Props = {
    /** The id of the select; its help gets "<id>-help". */
    id: string;
    label: string;
    /** The referees to choose from. */
    options: RefereeOptionType[];
    onAdd: (referee: RefereeOptionType) => void;
    /** The first option, while none is chosen. */
    placeholder: string;
    /** The text of the button. */
    addLabel: ReactNode;
    help?: string;
    disabled?: boolean;
    className?: string;
};

/** Choose a referee from a list and add them, e.g. one who did not apply. */
function RefereePicker({ id, label, options, onAdd, placeholder, addLabel, help, disabled, className }: Props) {
    const [selected, setSelected] = useState("");
    const helpId = help ? `${id}-help` : undefined;

    function add() {
        const referee = options.find((r) => String(r.id) === selected);
        if (!referee) return;
        onAdd(referee);
        setSelected("");
    }

    return (
        <Form.Group controlId={id} className={className}>
            <Form.Label>{label}</Form.Label>
            <InputGroup>
                <Form.Select
                    value={selected}
                    disabled={disabled}
                    onChange={(e) => setSelected(e.target.value)}
                    aria-describedby={helpId}
                >
                    <option value="">{placeholder}</option>
                    {options.map((r) => (
                        <option key={r.id} value={r.id}>
                            {r.name}
                        </option>
                    ))}
                </Form.Select>
                <Button variant="outline-primary" onClick={add} disabled={disabled || !selected}>
                    {addLabel}
                </Button>
            </InputGroup>
            {help && <Form.Text id={helpId}>{help}</Form.Text>}
        </Form.Group>
    );
}

export default RefereePicker;
