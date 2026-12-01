import { useTranslation } from "react-i18next";
import { useContext } from "react";
import NotFound from "../components/NotFound";
import ApplicationsList from "../features/Profile/components/ApplicationsList";
import { UserContext } from "../layouts/UserContext";

function UserApplications() {
    const { t } = useTranslation();
    const { user } = useContext(UserContext);
    if (user.id === undefined) return <NotFound />;
    return (
        <>
            <h1 className="mb-4">{t("titles.applications")}</h1>
            <ApplicationsList user={user.id} />
        </>
    );
}

export default UserApplications;
