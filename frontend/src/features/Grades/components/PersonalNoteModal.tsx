import { FormEvent, useState } from "react";
import { Alert, Button, Form, Modal } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import SubmitButton from "../../../components/SubmitButton";
import { errorMessages } from "../../../lib/errors";
import { useUpdateGradeMutation } from "../hooks/useGradeQueries";
import { GradeType } from "../utils/Grades";

type Props = {
    grade: GradeType;
    /** What the grade is for, e.g. the event's name. */
    title: string;
    onHide: () => void;
};

/** A modal to write or change the personal note of one of the user's grades. */
function PersonalNoteModal({ grade, title, onHide }: Props) {
    const { t } = useTranslation(["grades", "common"]);
    const id = `personal-note-${grade.id}`;
    const saved = grade.personal_note ?? "";
    const [value, setValue] = useState(saved);
    const [errors, setErrors] = useState<string[]>([]);
    const mutation = useUpdateGradeMutation();
    const label = t("grade.personalNote");

    function save(e: FormEvent) {
        e.preventDefault();
        mutation.mutate(
            { id: grade.id, data: { personal_note: value } },
            {
                onSuccess: () => {
                    toast.success(t("note.saved", { label }));
                    onHide();
                },
                onError: (error) => setErrors(errorMessages(error, t("note.saveFailed", { label }))),
            },
        );
    }

    return (
        <Modal show onHide={onHide} aria-labelledby={`${id}-title`}>
            <Form onSubmit={save}>
                <Modal.Header closeButton>
                    <Modal.Title id={`${id}-title`} as="h2" className="h5">
                        {t("grade.personalNoteFor", { title })}
                    </Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    <Form.Group controlId={`${id}-text`}>
                        <Form.Label>{label}</Form.Label>
                        <Form.Control
                            as="textarea"
                            rows={4}
                            value={value}
                            aria-describedby={`${id}-help`}
                            onChange={(e) => setValue(e.target.value)}
                        />
                        <Form.Text id={`${id}-help`}>{t("grade.personalNoteHelp")}</Form.Text>
                    </Form.Group>
                    {errors.length > 0 && (
                        <Alert variant="danger" role="alert" className="py-2 mt-3 mb-0">
                            {errors.join(" ")}
                        </Alert>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={onHide}>
                        {t("common:actions.cancel")}
                    </Button>
                    <SubmitButton
                        busy={mutation.isPending}
                        busyLabel={t("common:saving")}
                        disabled={value === saved && !mutation.isPending}
                    >
                        {t("common:actions.save")}
                    </SubmitButton>
                </Modal.Footer>
            </Form>
        </Modal>
    );
}

export default PersonalNoteModal;
