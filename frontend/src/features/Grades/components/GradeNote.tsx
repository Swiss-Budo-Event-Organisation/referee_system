import { FormEvent, useId, useState } from "react";
import { Alert, Form } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import SubmitButton from "../../../components/SubmitButton";
import { useUpdateGradeMutation } from "../hooks/useGradeQueries";
import { GradeType } from "../utils/Grades";
import { errorMessages } from "../../../lib/errors";

type Props = {
    grade: GradeType;
    field: "personal_note" | "admin_note";
    label: string;
    help: string;
};

/** A note of a grade with a button to save it. */
function GradeNote({ grade, field, label, help }: Props) {
    const { t } = useTranslation(["grades", "common"]);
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
                    toast.success(t("note.saved", { label }));
                },
                onError: (error) => setErrors(errorMessages(error, t("note.saveFailed", { label }))),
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
                busyLabel={t("common:saving")}
                disabled={value === saved && !mutation.isPending}
            >
                {t("common:actions.save")} <span className="visually-hidden">{label}</span>
            </SubmitButton>
        </Form>
    );
}

export default GradeNote;
