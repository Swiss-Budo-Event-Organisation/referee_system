import { useState } from "react";
import { Button } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import ConfirmModal from "../../../components/ConfirmModal";
import { useDeleteGradeMutation } from "../hooks/useGradeQueries";
import { GradeType } from "../utils/Grades";

/** Deletes a grade after asking; for users with the delete permission. */
function DeleteGradeButton({ grade }: { grade: GradeType }) {
    const { t } = useTranslation("grades");
    const [asking, setAsking] = useState(false);
    const remove = useDeleteGradeMutation(grade);
    const confirm = () =>
        remove.mutate(undefined, {
            onSuccess: () => toast.success(t("delete.done")),
            onError: () => toast.error(t("delete.failed")),
            onSettled: () => setAsking(false),
        });
    return (
        <>
            <Button variant="outline-danger" size="sm" onClick={() => setAsking(true)}>
                {t("delete.button")} <span className="visually-hidden">{grade.referee_name}</span>
            </Button>
            <ConfirmModal
                show={asking}
                title={t("delete.title", { name: grade.referee_name })}
                body={t("delete.body")}
                confirmLabel={t("delete.button")}
                busy={remove.isPending}
                busyLabel={t("delete.busy")}
                onConfirm={confirm}
                onCancel={() => setAsking(false)}
            />
        </>
    );
}

export default DeleteGradeButton;
