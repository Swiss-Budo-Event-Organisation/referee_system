import { ReactNode } from "react";
import { Alert } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { isAxiosError } from "axios";
import { extractDay } from "../../../lib/helper";
import LoadError from "../../../components/LoadError";
import LoadingIndicator from "../../../components/LoadingIndicator";
import NotFound from "../../../components/NotFound";
import { useAttendanceQuery } from "../hooks/useGradeQueries";
import { Step, STEPS, stepPath } from "../utils/Attendance";
import { AttendanceOverviewType } from "../utils/Grades";

function Steps({ competition, current }: { competition: number; current: Step }) {
    const { t } = useTranslation("grades");
    return (
        <nav aria-label={t("page.steps")} className="mb-3">
            <ol className="nav nav-pills gap-2 ps-0">
                {STEPS.map(({ step, label }, index) => (
                    <li key={step} className="nav-item">
                        <Link
                            to={stepPath(competition, step)}
                            className={`nav-link${step === current ? " active" : ""}`}
                            aria-current={step === current ? "step" : undefined}
                        >
                            {index + 1}. {label}
                        </Link>
                    </li>
                ))}
            </ol>
        </nav>
    );
}

type Props = {
    pk: number;
    step: Step;
    children: (data: AttendanceOverviewType) => ReactNode;
};

/**
 * A step of confirming the attendance at a competition, for its head
 * referee and staff members: loads the referees and shows the steps.
 */
function AttendancePage({ pk, step, children }: Props) {
    const { t } = useTranslation("grades");
    const query = useAttendanceQuery(pk);
    if (query.isLoading) return <LoadingIndicator />;
    if (query.isError || !query.data) {
        const status = isAxiosError(query.error) ? query.error.response?.status : undefined;
        if (status === 404) return <NotFound />;
        return (
            <>
                <h1>{t("page.title")}</h1>
                {status === 403 ? (
                    <Alert variant="warning">{t("page.forbidden")}</Alert>
                ) : (
                    <LoadError message={t("page.loadFailed")} onRetry={() => query.refetch()} />
                )}
            </>
        );
    }
    const competition = query.data.competition;
    return (
        <>
            <Link to={`/events/${competition.event}`} className="d-inline-block mb-2">
                <i className="bi bi-arrow-left" aria-hidden="true" /> {t("page.back")}
            </Link>
            <h1 className="mb-1">{t("page.title")}</h1>
            <p className="mb-3">
                {competition.event_name}, {extractDay(competition.start)}
            </p>
            <Steps competition={competition.id} current={step} />
            {children(query.data)}
        </>
    );
}

export default AttendancePage;
