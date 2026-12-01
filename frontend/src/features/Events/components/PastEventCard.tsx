import { Link } from "react-router-dom";
import { Card, ListGroup } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import { LocationAddress } from "../../../components/Location";
import { extractDay, extractTime, formattedDateRange } from "../../../lib/helper";
import { ATTENDANCE_STATE, PastEventType } from "../utils/PastEvents";

type PastEventCardProps = {
    event: PastEventType;
    /** Whether to name the head referee of each competition with open attendance. */
    showHeadReferee?: boolean;
};

/** A past event, with links to it and to the attendance of its competitions that are still open. */
function PastEventCard({ event, showHeadReferee = false }: PastEventCardProps) {
    const { t } = useTranslation(["events", "grades"]);
    const open = event.open_competitions;
    const state = ATTENDANCE_STATE[event.attendance_complete ? "complete" : "missing"];
    return (
        <Card className="mb-3" as="article" aria-label={event.name} border={state.variant}>
            <Card.Header
                className={`d-flex flex-wrap justify-content-between align-items-center column-gap-3 row-gap-1 bg-${state.variant}-subtle border-${state.variant}`}
            >
                <Card.Title as="h2" className="h6 mb-0">
                    {event.name}
                </Card.Title>
                <span className={`badge text-bg-${state.variant}`}>
                    <i className={`bi ${state.icon} me-1`} aria-hidden="true" />
                    {state.label}
                </span>
            </Card.Header>
            <Card.Body className="d-flex flex-wrap align-items-center column-gap-3 row-gap-2">
                <div className="me-auto">
                    <div className="text-body-secondary">
                        <i className="bi bi-calendar-event" aria-hidden="true" />{" "}
                        {formattedDateRange(event.start, event.end)}
                        <span className="mx-2" aria-hidden="true">
                            ·
                        </span>
                        <i className="bi bi-geo-alt" aria-hidden="true" />{" "}
                        <LocationAddress location={event.location}>, </LocationAddress>
                    </div>
                    {event.info && <p className="mt-1 mb-0">{event.info}</p>}
                </div>
                <Link to={`/events/${event.id}`} className="btn btn-outline-primary ms-auto">
                    {t("card.open")}
                    <span className="visually-hidden">: {event.name}</span>
                </Link>
            </Card.Body>
            {open.length > 0 && (
                <ListGroup variant="flush" aria-label={t("past.openOf", { name: event.name })}>
                    {open.map((competition) => {
                        const day = extractDay(competition.start);
                        return (
                            <ListGroup.Item
                                key={competition.id}
                                className="d-flex flex-wrap align-items-center column-gap-3 row-gap-1"
                            >
                                <div className="me-auto">
                                    <strong>{day}</strong>{" "}
                                    <span className="text-body-secondary">{extractTime(competition.start)}</span>
                                    {competition.info && (
                                        <>
                                            {" "}
                                            <span aria-hidden="true">·</span> {competition.info}
                                        </>
                                    )}
                                    <div className="small text-body-secondary">
                                        {t("past.withoutAttendance", { count: competition.open_attendance })}
                                        {showHeadReferee && (
                                            <>
                                                <span aria-hidden="true"> · </span>
                                                {t("past.headReferee", {
                                                    name: competition.head_referee ?? t("grades:grade.none"),
                                                })}
                                            </>
                                        )}
                                    </div>
                                </div>
                                <Link
                                    to={`/competitions/${competition.id}/attendance`}
                                    className="btn btn-sm btn-primary ms-auto"
                                >
                                    <i className="bi bi-person-check" aria-hidden="true" /> {t("past.confirm")}
                                    <span className="visually-hidden">
                                        {" "}
                                        {t("past.confirmOf", { name: event.name, day })}
                                    </span>
                                </Link>
                            </ListGroup.Item>
                        );
                    })}
                </ListGroup>
            )}
        </Card>
    );
}

export default PastEventCard;
