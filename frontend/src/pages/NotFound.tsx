import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

function NotFound() {
    const { t } = useTranslation();
    return (
        <div>
            <h1>{t("notFound.title")}</h1>
            <p>{t("notFound.text")}</p>
            <Link to="/events" className="btn btn-outline-primary">
                <i className="bi bi-arrow-left me-1" aria-hidden="true" /> {t("notFound.toEvents")}
            </Link>
        </div>
    );
}

export default NotFound;
