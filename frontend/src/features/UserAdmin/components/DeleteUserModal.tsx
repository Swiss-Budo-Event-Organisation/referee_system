import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import DeleteAccountModal from "../../../components/DeleteAccountModal";
import { fieldErrors } from "../../../lib/errors";
import { useDeleteUserMutation } from "../hooks/useUserAdminQueries";
import { UserProfileType } from "../utils/Users";

/** Asks before deleting another user, for those who may delete users. */
function DeleteUserModal({ user, show, onHide }: { user: UserProfileType; show: boolean; onHide: () => void }) {
    const { t } = useTranslation(["users", "common"]);
    const mutation = useDeleteUserMutation(user.id, {
        onSuccess: () => {
            toast.success(t("delete.done", { name: user.name }));
            onHide();
        },
    });
    const errors = mutation.isError ? Object.values(fieldErrors(mutation.error)).flat() : [];

    function hide() {
        mutation.reset();
        onHide();
    }

    return (
        <DeleteAccountModal
            show={show}
            onHide={hide}
            name={user.name}
            title={t("delete.title", { name: user.name })}
            body={<p>{t("delete.body", { name: user.name, username: user.username })}</p>}
            withNotify
            busy={mutation.isPending}
            errors={errors}
            onDelete={(confirm, notify) => mutation.mutate({ confirm, notify })}
        />
    );
}

export default DeleteUserModal;
