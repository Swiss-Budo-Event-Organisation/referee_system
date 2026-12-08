import { useTranslation } from "react-i18next";
import QueryStatus from "../components/QueryStatus";
import Dashboard from "../features/Dashboard/components/Dashboard";
import { useDashboardQuery } from "../features/Dashboard/hooks/useDashboardQuery";

/** The start page after login: an overview of what concerns the user. */
function DashboardPage() {
    const { t } = useTranslation(["common", "dashboard"]);
    const query = useDashboardQuery();
    return (
        <QueryStatus query={query} title={t("titles.dashboard")} loadError={t("dashboard:loadFailed")}>
            {(data) => (
                <>
                    <h1 className="mb-4">{t("titles.dashboard")}</h1>
                    <Dashboard data={data} />
                </>
            )}
        </QueryStatus>
    );
}

export default DashboardPage;
