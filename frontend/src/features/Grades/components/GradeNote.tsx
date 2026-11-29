import { FormEvent, useId, useState } from "react";
import { Alert, Form } from "react-bootstrap";
import { toast } from "react-toastify";
import SubmitButton from "../../../components/SubmitButton";
import { useUpdateGradeMutation } from "../hooks/useGradeQueries";
import { errorMessages, GradeType } from "../utils/Grades";

type Props = {
    grade: GradeType;
    field: "personal_note" | "admin_note";
    label: string;
    help: string;
};

/** A note of a grade with a button to save it. */
function GradeNote({ grade, field, label, help }: Props) {
    const id = useId();
    const saved = grade[field] ?? "";
    const [value, setValue] = useState(saved);
    const [errors, setErrors] = useState<string[]>([]);
    const mutation = useUpdateGradeMutation();

    function save(e: FormEvent) {
        e.preventDefault();
        mutation.mutate(
            { id: grade.id, data: { [field]: value } },
            {
                onSuccess: () => {
                    setErrors([]);
                    toast.success(`The ${label.toLowerCase()} was saved.`);
                },
                onError: (error) => setErrors(errorMessages(error, `The ${label.toLowerCase()} could not be saved.`)),
            },
        );
    }

    return (
        <Form onSubmit={save} className="mt-2">
            <Form.Group controlId={`${id}-note`} className="mb-2">
                <Form.Label>{label}</Form.Label>
                <Form.Control
                    as="textarea"
                    rows={2}
                    value={value}
                    aria-describedby={`${id}-help`}
                    onChange={(e) => setValue(e.target.value)}
                />
                <Form.Text id={`${id}-help`}>{help}</Form.Text>
            </Form.Group>
            {errors.length > 0 && (
                <Alert variant="danger" role="alert" className="py-2">
                    {errors.join(" ")}
                </Alert>
            )}
            <SubmitButton
                size="sm"
                variant="outline-primary"
                busy={mutation.isPending}
                busyLabel="Saving…"
                disabled={value === saved && !mutation.isPending}
            >
                Save <span className="visually-hidden">{label.toLowerCase()}</span>
            </SubmitButton>
        </Form>
    );
}

export default GradeNote;
