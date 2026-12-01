import { ReactNode } from "react";
import { Container, Row } from "react-bootstrap";
import { isAxiosError } from "axios";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import CompetitionDetail from "./CompetitionDetail";
import { CompetitionType } from "../../../lib/types";
import LoadError from "../../../components/LoadError";
import LoadingIndicator from "../../../components/LoadingIndicator";
import { useEventQuery } from "../hooks/useEventsQueries";
import NotFound from "../../../components/NotFound";
import EventSummary from "./EventSummary";
import EventGrades from "../../Grades/components/EventGrades";

function Structure({ count, children }: { count: number; children: ReactNode }) {
    if (count < 2) {
        return children;
    }
    return (
        <Container className="px-0 mt-2">
            <Row xs={1} lg={2} className="g-2">
                {children}
            </Row>
        </Container>
    );
}

function EventDetailRender({ pk }: { pk: number }) {
    const { t } = useTranslation(["events", "common"]);
    const eventQuery = useEventQuery(pk);

    if (eventQuery.isLoading) return <LoadingIndicator />;
    if (eventQuery.isError || !eventQuery.data) {
        const status = isAxiosError(eventQuery.error) ? eventQuery.error.response?.status : undefined;
        if (status === 404) return <NotFound />;
        return (
            <>
                <h1>{t("common:titles.event")}</h1>
                <LoadError message={t("edit.loadError")} onRetry={() => eventQuery.refetch()} />
            </>
        );
    }
    const event = eventQuery.data;
    const competitions = event.competitions ?? [];
    return (
        <>
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-4">
                <div>
                    <h1 className="mb-1">{event.name}</h1>
                    <EventSummary event={event} />
                </div>
                <div className="d-flex flex-wrap gap-2">
                    {event.can_view_details && (
                        <Link to={`/events/${pk}/details`} className="btn btn-outline-primary">
                            <i className="bi bi-list-check" aria-hidden="true" />{" "}
                            {t("common:titles.applicationsOverview")}
                        </Link>
                    )}
                    {event.can_edit && (
                        <Link to={`/events/${pk}/edit`} className="btn btn-outline-primary">
                            <i className="bi bi-pencil" aria-hidden="true" /> {t("common:actions.edit")}
                        </Link>
                    )}
                </div>
            </div>
            {competitions.length === 0 ? (
                <p className="text-body-secondary" role="status">
                    {t("detail.noDays")}
                </p>
            ) : (
                <Structure count={competitions.length}>
                    {competitions.map((elem: CompetitionType) => (
                        <CompetitionDetail competition={elem} key={elem.id} />
                    ))}
                </Structure>
            )}
            <EventGrades event={pk} />
        </>
    );
}

export default EventDetailRender;
