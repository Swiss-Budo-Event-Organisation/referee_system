import { useTranslation } from "react-i18next";
import CreateUserForm from "../features/UserAdmin/components/CreateUserForm";

function UserCreate() {
    const { t } = useTranslation();
    return (
        <>
            <h1 className="mb-3">{t("titles.addUser")}</h1>
            <CreateUserForm />
        </>
    );
}

export default UserCreate;
