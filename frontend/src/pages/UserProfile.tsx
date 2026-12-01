import { useTranslation } from "react-i18next";
import { useContext } from "react";
import NotFound from "../components/NotFound";
import ProfilePage from "../features/Profile/components/ProfilePage";
import { UserContext } from "../layouts/UserContext";

function UserProfile() {
    const { t } = useTranslation();
    const { user } = useContext(UserContext);
    if (user.id === undefined) return <NotFound />;
    return (
        <>
            <h1 className="mb-1">{t("titles.profile")}</h1>
            <ProfilePage pk={user.id} />
        </>
    );
}

export default UserProfile;
