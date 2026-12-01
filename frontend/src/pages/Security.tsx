import { useTranslation } from "react-i18next";
import SecuritySettings from "../features/Auth/components/SecuritySettings/SecuritySettings";

function Security() {
    const { t } = useTranslation();
    return (
        <>
            <h1 className="mb-4">{t("titles.security")}</h1>
            <SecuritySettings />
        </>
    );
}

export default Security;
