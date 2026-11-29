import { useTranslation } from "react-i18next";
import UserList from "../features/Users/components/UserList";

function Users() {
    const { t } = useTranslation();
    return (
        <>
            <h1 className="mb-3">{t("titles.users")}</h1>
            <UserList />
        </>
    );
}

export default Users;
