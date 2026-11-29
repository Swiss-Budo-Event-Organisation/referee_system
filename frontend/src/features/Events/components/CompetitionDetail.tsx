import { Card, Col, ListGroup, ListGroupItem } from "react-bootstrap";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { type CompetitionType } from "../../../lib/types";
import { extractDay, license } from "../../../lib/helper";
import LoadingIndicator from "../../../components/LoadingIndicator";
import SubmitButton from "../../../components/SubmitButton";
import { useLicenseQuery } from "../../../hooks/useQueries";
import { applyErrorMessages, applyForCompetition, registrationClosedReason } from "../utils/Competition";
import ListGroupItemIfLargerNumber from "./ListGroupItem";

function LicenseItem({ competition }: { competition: CompetitionType }) {
    const licenseQuery = useLicenseQuery();
    if (licenseQuery.isLoading) {
        return (
            <ListGroupItem>
                <LoadingIndicator size="1.5rem" center={false} />
            </ListGroupItem>
        );
    }
    if (licenseQuery.isError) {
        return <ListGroupItem className="text-body-secondary">License could not be loaded</ListGroupItem>;
    }
    return (
        <ListGroupItem>
            License: {license(competition.desired_level, licenseQuery.data)}
            {competition.minimum_level === null
                ? " (no license required)"
                : competition.desired_level != competition.minimum_level &&
                  ` (minimum: ${license(competition.minimum_level, licenseQuery.data)})`}
        </ListGroupItem>
    );
}

function CompetitionDetail({ competition }: { competition: CompetitionType }) {
    const queryClient = useQueryClient();
    const closedReason = registrationClosedReason(competition);
    const day = extractDay(competition.start);

    const apply = useMutation({
        mutationFn: () => applyForCompetition(competition.id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["registrations"] });
            queryClient.invalidateQueries({ queryKey: ["event", competition.event, "applications"] });
            toast.success("Your application was received and registered.");
        },
        onError: (error) => applyErrorMessages(error).forEach((message) => toast.error(message)),
    });

    return (
        <>
            <Col>
                <Card>
                    <Card.Header as="h2" className="h6 mb-0 py-2">
                        {day}
                    </Card.Header>
                    <Card.Body>
                        {competition.info && <Card.Text>{competition.info}</Card.Text>}
                        <ListGroup variant="flush">
                            <ListGroupItemIfLargerNumber variable={competition.competition_fields}>
                                Mats: {competition.competition_fields}
                            </ListGroupItemIfLargerNumber>
                            <ListGroupItemIfLargerNumber variable={competition.referees}>
                                Referees: {competition.referees}
                            </ListGroupItemIfLargerNumber>
                            <ListGroupItemIfLargerNumber variable={competition.observers}>
                                Observers: {competition.observers}
                            </ListGroupItemIfLargerNumber>
                            <LicenseItem competition={competition} />
                        </ListGroup>
                        <div className="d-flex flex-wrap align-items-center gap-2 mt-3">
                            {closedReason ? (
                                <p className="text-body-secondary mb-0 me-auto">{closedReason}</p>
                            ) : (
                                <SubmitButton
                                    type="button"
                                    busy={apply.isPending}
                                    busyLabel={
                                        <>
                                            Applying…<span className="visually-hidden"> for {day}</span>
                                        </>
                                    }
                                    onClick={() => apply.mutate()}
                                >
                                    Apply<span className="visually-hidden"> for {day}</span>
                                </SubmitButton>
                            )}
                            {competition.can_invite && (
                                <Link
                                    to={`/competitions/${competition.id}/invitation`}
                                    className="btn btn-outline-primary"
                                >
                                    <i className="bi bi-envelope" aria-hidden="true" /> Invitation
                                    <span className="visually-hidden"> for {day}</span>
                                </Link>
                            )}
                            {competition.can_confirm_attendance && (
                                <Link
                                    to={`/competitions/${competition.id}/attendance`}
                                    className="btn btn-outline-primary"
                                >
                                    <i className="bi bi-clipboard-check" aria-hidden="true" /> Attendance and grades
                                    <span className="visually-hidden"> for {day}</span>
                                </Link>
                            )}
                        </div>
                    </Card.Body>
                </Card>
            </Col>
        </>
    );
}

export default CompetitionDetail;
