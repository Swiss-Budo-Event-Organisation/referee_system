import { Alert, Button } from "react-bootstrap";
import { useTranslation } from "react-i18next";

type LoadErrorProps = {
    /** What could not be loaded, e.g. "The event could not be loaded." */
    message: string;
    /** Loads it again, e.g. a query's refetch. */
    onRetry: () => void;
    className?: string;
};

/** Data that failed to load, with a way to try again. */
function LoadError({ message, onRetry, className }: LoadErrorProps) {
    const { t } = useTranslation();
    return (
        <Alert variant="danger" className={`d-flex flex-wrap align-items-center gap-2 ${className ?? ""}`.trim()}>
            <span className="me-auto">{message}</span>
            <Button variant="outline-danger" size="sm" onClick={onRetry}>
                {t("actions.tryAgain")}
            </Button>
        </Alert>
    );
}

export default LoadError;
