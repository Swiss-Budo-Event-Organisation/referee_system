import { useTranslation } from "react-i18next";
import PastEventList from "../features/Events/components/PastEventList";

function PastEvents() {
    const { t } = useTranslation();
    return (
        <>
            <h1 className="mb-4">{t("titles.pastEvents")}</h1>
            <PastEventList />
        </>
    );
}

export default PastEvents;
