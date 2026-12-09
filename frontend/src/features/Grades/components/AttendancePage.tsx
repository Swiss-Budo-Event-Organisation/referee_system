import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate } from "react-router-dom";
import { extractDay } from "../../../lib/helper";
import QueryStatus from "../../../components/QueryStatus";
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
 * A step of confirming the attendance at a competition, for the admins and
 * head referees of the event and staff members: loads the referees and
 * shows the steps. Observers only get the grades step.
 */
function AttendancePage({ pk, step, children }: Props) {
    const { t } = useTranslation("grades");
    const query = useAttendanceQuery(pk);
    return (
        <QueryStatus
            query={query}
            title={t("page.title")}
            loadError={t("page.loadFailed")}
            forbidden={t("page.forbidden")}
        >
            {(data) => (
                <>
                    <Link to={`/events/${data.competition.event}`} className="d-inline-block mb-2">
                        <i className="bi bi-arrow-left" aria-hidden="true" /> {t("page.back")}
                    </Link>
                    <h1 className="mb-1">{t("page.title")}</h1>
                    <p className="mb-3">
                        {data.competition.event_name}, {extractDay(data.competition.start)}
                    </p>
                    {data.can_confirm_attendance && <Steps competition={data.competition.id} current={step} />}
                    {/* Observers only enter grades. */}
                    {data.can_confirm_attendance || step === "grades" ? (
                        children(data)
                    ) : (
                        <Navigate to={stepPath(data.competition.id, "grades")} replace />
                    )}
                </>
            )}
        </QueryStatus>
    );
}

export default AttendancePage;
