import { useState } from "react";
import { Button, CardText } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import CollapsibleCard from "../../../components/CollapsibleCard";
import { ExamType } from "../../../lib/types";
import { formatDate, license } from "../../../lib/helper";
import LoadingIndicator from "../../../components/LoadingIndicator";
import { useLicenseQuery } from "../../../hooks/useQueries";
import { useExaminationQuery } from "../hooks/useUserQueries";
import ExaminationModal from "./ExaminationModal";

function ExaminationCard({ user }: { user: number }) {
    const { t } = useTranslation(["user", "common"]);
    const examinationQuery = useExaminationQuery(user);
    return (
        <CollapsibleCard title={t("exams.title")}>
            {examinationQuery.isError && examinationQuery.data == null ? (
                <div className="d-flex flex-wrap align-items-center gap-2">
                    <CardText className="text-danger mb-0 me-auto">{t("exams.loadFailed")}</CardText>
                    <Button variant="outline-danger" size="sm" onClick={() => examinationQuery.refetch()}>
                        {t("common:actions.tryAgain")}
                    </Button>
                </div>
            ) : examinationQuery.data == null ? (
                <LoadingIndicator center={false} />
            ) : examinationQuery.data.length === 0 ? (
                <CardText className="text-body-secondary">{t("exams.none")}</CardText>
            ) : (
                examinationQuery.data.map((elem: ExamType) => <Examination exam={elem} key={elem.id} />)
            )}
        </CollapsibleCard>
    );
}
function Examination({ exam }: { exam: ExamType }) {
    const { t } = useTranslation(["user", "common"]);
    const licenseQuery = useLicenseQuery();
    if (licenseQuery.isLoading) return <LoadingIndicator center={false}></LoadingIndicator>;
    const name = license(exam.license, licenseQuery.data);
    const date = exam.date ? formatDate(exam.date) : "–";
    const summary = exam.passed ? (
        <>
            {name} ({date}) <i className="bi bi-check text-success" aria-hidden="true" />
            <span className="visually-hidden">{t("exams.passedSuffix")}</span>
        </>
    ) : (
        <>
            <span className="text-body-secondary">
                {name} ({date})
            </span>{" "}
            <i className="bi bi-x text-danger" aria-hidden="true" />
            <span className="visually-hidden">{t("exams.failedSuffix")}</span>
        </>
    );
    return (
        <CardText className="d-flex align-items-center column-gap-2">
            <span className="me-auto">{summary}</span>
            <ShowExamination exam={exam} name={`${name ?? t("exams.examination")} (${date})`} />
        </CardText>
    );
}

/** A button opening the details of one of the user's examinations. */
function ShowExamination({ exam, name }: { exam: ExamType; name: string }) {
    const { t } = useTranslation(["user", "common"]);
    const [show, setShow] = useState(false);
    return (
        <>
            <Button
                variant="outline-primary"
                size="sm"
                onClick={() => setShow(true)}
                aria-label={t("exams.detailsOf", { name })}
            >
                <i className="bi bi-eye me-1" aria-hidden="true" /> {t("exams.details")}
            </Button>
            <ExaminationModal exam={exam} show={show} onHide={() => setShow(false)} />
        </>
    );
}

export default ExaminationCard;
