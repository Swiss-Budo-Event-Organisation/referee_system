import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Modal } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import SubmitButton from "../../../components/SubmitButton";
import { fieldErrors } from "../../Accounts/utils/Accounts";
import { deleteUser, UserProfileType } from "../utils/Users";

/** Asks before deleting another user, for those who may delete users. */
function DeleteUserModal({ user, show, onHide }: { user: UserProfileType; show: boolean; onHide: () => void }) {
    const { t } = useTranslation(["users", "common"]);
    const queryClient = useQueryClient();
    const mutation = useMutation({
        mutationFn: () => deleteUser(user.id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["profiles"] });
            toast.success(t("delete.done", { name: user.name }));
            onHide();
        },
    });
    const errors = mutation.isError ? Object.values(fieldErrors(mutation.error)).flat() : [];
    const titleId = `delete-user-title-${user.id}`;

    function hide() {
        mutation.reset();
        onHide();
    }

    return (
        <Modal show={show} onHide={hide} aria-labelledby={titleId}>
            <Modal.Header closeButton>
                <Modal.Title id={titleId}>{t("delete.title", { name: user.name })}</Modal.Title>
            </Modal.Header>
            <Modal.Body className="text-break">
                <p>{t("delete.body", { name: user.name, username: user.username })}</p>
                {errors.length > 0 && (
                    <Alert variant="danger" className="mb-0" role="alert">
                        {errors.join(" ")}
                    </Alert>
                )}
            </Modal.Body>
            <Modal.Footer>
                <Button variant="secondary" onClick={hide}>
                    {t("common:actions.cancel")}
                </Button>
                <SubmitButton
                    type="button"
                    variant="danger"
                    busy={mutation.isPending}
                    busyLabel={t("delete.deleting")}
                    onClick={() => mutation.mutate()}
                >
                    {t("common:actions.delete")}
                </SubmitButton>
            </Modal.Footer>
        </Modal>
    );
}

export default DeleteUserModal;
