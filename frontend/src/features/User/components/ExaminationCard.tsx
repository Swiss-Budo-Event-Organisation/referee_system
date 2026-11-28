import { useState } from "react";
import { Button, CardText } from "react-bootstrap";
import CollapsibleCard from "../../../components/CollapsibleCard";
import { ExamType } from "../../../lib/types";
import { license } from "../../../lib/helper";
import LoadingIndicator from "../../../components/LoadingIndicator";
import { useLicenseQuery } from "../../../hooks/useQueries";
import { useExaminationQuery } from "../hooks/useUserQueries";
import ExaminationModal from "./ExaminationModal";

function ExaminationCard({ user }: { user: number }) {
    const examinationQuery = useExaminationQuery(user);
    return (
        <CollapsibleCard title="Examinations">
            {examinationQuery.isError && examinationQuery.data == null ? (
                <div className="d-flex flex-wrap align-items-center gap-2">
                    <CardText className="text-danger mb-0 me-auto">Your examinations could not be loaded.</CardText>
                    <Button variant="outline-secondary" size="sm" onClick={() => examinationQuery.refetch()}>
                        Try again
                    </Button>
                </div>
            ) : examinationQuery.data == null ? (
                <LoadingIndicator center={false} />
            ) : examinationQuery.data.length === 0 ? (
                <CardText className="text-body-secondary">No examinations yet.</CardText>
            ) : (
                examinationQuery.data.map((elem: ExamType) => <Examination exam={elem} key={elem.id} />)
            )}
        </CollapsibleCard>
    );
}
function Examination({ exam }: { exam: ExamType }) {
    const licenseQuery = useLicenseQuery();
    if (licenseQuery.isLoading) return <LoadingIndicator center={false}></LoadingIndicator>;
    const name = license(exam.license, licenseQuery.data);
    const summary = exam.passed ? (
        <>
            {name} ({exam.date}) <i className="bi bi-check text-success" aria-hidden="true" />
            <span className="visually-hidden">, passed</span>
        </>
    ) : (
        <>
            <span className="text-body-secondary">
                {name} ({exam.date})
            </span>{" "}
            <i className="bi bi-x text-danger" aria-hidden="true" />
            <span className="visually-hidden">, failed</span>
        </>
    );
    return (
        <CardText className="d-flex align-items-center column-gap-2">
            <span className="me-auto">{summary}</span>
            <ShowExamination exam={exam} name={`${name ?? "examination"} (${exam.date})`} />
        </CardText>
    );
}

/** A button opening the details of one of the user's examinations. */
function ShowExamination({ exam, name }: { exam: ExamType; name: string }) {
    const [show, setShow] = useState(false);
    return (
        <>
            <Button variant="outline-primary" size="sm" onClick={() => setShow(true)} aria-label={`Details of ${name}`}>
                <i className="bi bi-eye me-1" aria-hidden="true" /> Details
            </Button>
            <ExaminationModal exam={exam} show={show} onHide={() => setShow(false)} />
        </>
    );
}

export default ExaminationCard;
