import { Card, Col, ListGroup, ListGroupItem } from "react-bootstrap";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { type CompetitionType } from "../../../lib/types";
import { extractDay, license } from "../../../lib/helper";
import LoadingIndicator from "../../../components/LoadingIndicator";
import SubmitButton from "../../../components/SubmitButton";
import { useLicenseQuery } from "../../../hooks/useQueries";
import { applyErrorMessages, applyForCompetition, registrationClosedReason } from "../utils/Competition";
import ListGroupItemIfLargerNumber from "./ListGroupItemIfLargerNumber";
import StatusBadge from "../../../components/StatusBadge";
import WithdrawButton from "./WithdrawButton";

function LicenseItem({ competition }: { competition: CompetitionType }) {
    const { t } = useTranslation(["events", "common", "grades"]);
    const licenseQuery = useLicenseQuery();
    if (licenseQuery.isLoading) {
        return (
            <ListGroupItem>
                <LoadingIndicator size="md" center={false} />
            </ListGroupItem>
        );
    }
    if (licenseQuery.isError) {
        return <ListGroupItem className="text-body-secondary">{t("competition.licenseFailed")}</ListGroupItem>;
    }
    return (
        <ListGroupItem>
            {t("competition.license", { license: license(competition.desired_level, licenseQuery.data) })}
            {competition.minimum_level === null
                ? ` ${t("competition.noLicense")}`
                : competition.desired_level != competition.minimum_level &&
                  ` ${t("competition.minimum", { license: license(competition.minimum_level, licenseQuery.data) })}`}
        </ListGroupItem>
    );
}

function CompetitionDetail({ competition }: { competition: CompetitionType }) {
    const { t } = useTranslation(["events", "common", "grades"]);
    const queryClient = useQueryClient();
    const closedReason = registrationClosedReason(competition);
    const day = extractDay(competition.start);
    const own = competition.own_application;

    const apply = useMutation({
        mutationFn: () => applyForCompetition(competition.id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["registrations"] });
            // Also the event itself, whose competitions carry the own application.
            queryClient.invalidateQueries({ queryKey: ["event", competition.event] });
            toast.success(t("competition.applied"));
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
                                {t("competition.mats", { count: competition.competition_fields ?? 0 })}
                            </ListGroupItemIfLargerNumber>
                            <ListGroupItemIfLargerNumber variable={competition.referees}>
                                {t("competition.referees", { count: competition.referees ?? 0 })}
                            </ListGroupItemIfLargerNumber>
                            <ListGroupItemIfLargerNumber variable={competition.observers}>
                                {t("competition.observers", { count: competition.observers ?? 0 })}
                            </ListGroupItemIfLargerNumber>
                            <LicenseItem competition={competition} />
                        </ListGroup>
                        <div className="d-flex flex-wrap align-items-center gap-2 mt-3">
                            {own ? (
                                <>
                                    <StatusBadge status={own.status} className="fs-6 me-auto" />
                                    {own.can_cancel && <WithdrawButton application={own.id} day={day} />}
                                </>
                            ) : closedReason ? (
                                <p className="text-body-secondary mb-0 me-auto">{closedReason}</p>
                            ) : (
                                <SubmitButton
                                    type="button"
                                    busy={apply.isPending}
                                    busyLabel={
                                        <>
                                            {t("competition.applying")}
                                            <span className="visually-hidden"> {t("competition.forDay", { day })}</span>
                                        </>
                                    }
                                    onClick={() => apply.mutate()}
                                >
                                    {t("competition.apply")}
                                    <span className="visually-hidden"> {t("competition.forDay", { day })}</span>
                                </SubmitButton>
                            )}
                            {competition.can_invite && (
                                <Link
                                    to={`/competitions/${competition.id}/invitation`}
                                    className="btn btn-outline-primary"
                                >
                                    <i className="bi bi-envelope" aria-hidden="true" /> {t("common:titles.invitation")}
                                    <span className="visually-hidden"> {t("competition.forDay", { day })}</span>
                                </Link>
                            )}
                            {competition.can_confirm_attendance && (
                                <Link
                                    to={`/competitions/${competition.id}/attendance`}
                                    className="btn btn-outline-primary"
                                >
                                    <i className="bi bi-clipboard-check" aria-hidden="true" /> {t("grades:page.title")}
                                    <span className="visually-hidden"> {t("competition.forDay", { day })}</span>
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
