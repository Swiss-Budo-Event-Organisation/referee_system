import { ReactNode, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Alert, Button, Card, CardBody, CardHeader, CardText, CardTitle, Form, InputGroup, Nav } from "react-bootstrap";
import { ApplicationType, CompetitionOverviewType } from "../../../lib/types";
import { extractTime, formattedDateRange } from "../../../lib/helper";
import LoadingIndicator from "../../../components/LoadingIndicator";
import { LocationAddress } from "../../../components/Location";
import StatusBadge from "../../Events/components/StatusBadge";
import { applicationStatusClass, applicationStatusInfo } from "../../Events/utils/Application";
import { useApplicationQuery } from "../hooks/useUserQueries";
import { APPLICATION_TABS, ApplicationTab, filterApplications } from "../utils/Applications";
import { HistoricSearchType } from "../utils/User";
import HistoricSearchForm from "./HistoricSearchForm";
import InvitationModal from "./InvitationModal";
import ShowGrade from "../../Grades/components/GradeModal";
import { useOwnGradesQuery } from "../../Grades/hooks/useGradeQueries";
import { GradeType } from "../../Grades/utils/Grades";

const BROWSE = (
    <Link to="/events" className="text-nowrap">
        Browse upcoming events
    </Link>
);

/** What a tab without applications says, and where to go next. */
const EMPTY: Record<ApplicationTab, { text: string; next?: ReactNode }> = {
    upcoming: { text: "You have not applied for any upcoming competition.", next: BROWSE },
    invited: { text: "You have not been invited to any upcoming competition.", next: BROWSE },
    past: { text: "You have not been invited to any past competition." },
    all: { text: "You have not applied for any competition yet.", next: BROWSE },
};

/** The messages of a refused search, e.g. {"start_after": ["Enter a date…"]}. */
function errorMessages(error: unknown): string {
    const data = (error as { response?: { data?: unknown } })?.response?.data;
    if (data && typeof data === "object") {
        return Object.values(data as Record<string, unknown>)
            .flat()
            .join(" ");
    }
    return "The search failed. Please try again.";
}

function ApplicationsList({ user }: { user: number }) {
    const applicationQuery = useApplicationQuery(user);
    const [tab, setTab] = useState<ApplicationTab>("upcoming");
    const [search, setSearch] = useState("");
    // Searched on the server, in the All tab only.
    const [historic, setHistoric] = useState<HistoricSearchType | null>(null);
    const historicQuery = useApplicationQuery(user, historic);
    const searching = tab === "all" && historic !== null;
    const source = searching ? historicQuery : applicationQuery;
    // The loaded applications are filtered here, without asking the server again.
    const pages = source.data?.pages;
    const loaded = useMemo(() => pages?.flatMap((page) => page.results) ?? [], [pages]);
    const shown = useMemo(() => filterApplications(loaded, tab, search), [loaded, tab, search]);
    // The own grades by event; an application shows the grade of its event.
    const gradesQuery = useOwnGradesQuery();
    const gradeOf = useMemo(
        () => new Map((gradesQuery.data ?? []).filter((g) => g.event !== null).map((g) => [g.event!, g])),
        [gradesQuery.data],
    );
    if (applicationQuery.isLoading) return <LoadingIndicator />;
    if (applicationQuery.data == null) {
        if (!applicationQuery.isError) return <></>;
        return (
            <Alert variant="danger" className="d-flex flex-wrap align-items-center gap-2">
                <span className="me-auto">Your applications could not be loaded.</span>
                <Button variant="outline-danger" size="sm" onClick={() => applicationQuery.refetch()}>
                    Try again
                </Button>
            </Alert>
        );
    }
    const term = search.trim();
    const total = pages?.[0]?.count ?? 0;
    return (
        <>
            <InputGroup className="mb-3">
                <InputGroup.Text>
                    <i className="bi bi-search" aria-hidden="true" />
                </InputGroup.Text>
                <Form.Control
                    type="search"
                    placeholder="Search by event, location or date…"
                    aria-label="Search applications"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                    <Button variant="outline-secondary" onClick={() => setSearch("")}>
                        Clear
                    </Button>
                )}
            </InputGroup>
            <Nav
                variant="tabs"
                activeKey={tab}
                onSelect={(key) => key && setTab(key as ApplicationTab)}
                // One row of tabs that scrolls sideways on small screens.
                className="mb-3 flex-nowrap overflow-x-auto overflow-y-hidden text-nowrap pt-1 px-1"
                aria-label="Show applications"
            >
                {APPLICATION_TABS.map(({ key, title }) => (
                    <Nav.Item key={key}>
                        {/* The tabs filter one list, so they act as toggle buttons. */}
                        <Nav.Link eventKey={key} aria-pressed={tab === key}>
                            {title}
                        </Nav.Link>
                    </Nav.Item>
                ))}
            </Nav>
            {tab === "all" && <HistoricSearchForm onSearch={setHistoric} active={historic} />}
            {searching && historicQuery.isLoading && <LoadingIndicator />}
            {searching && historicQuery.isError && <Alert variant="danger">{errorMessages(historicQuery.error)}</Alert>}
            {searching && historicQuery.isSuccess && (
                <p className="small text-body-secondary" role="status">
                    {total === 0
                        ? "No application matches the historic search."
                        : `${total} application${total === 1 ? "" : "s"} found by the historic search.`}
                </p>
            )}
            {source.isSuccess &&
                (shown.length === 0 ? (
                    searching && total === 0 ? null : (
                        <p className="text-body-secondary" role="status">
                            {term ? (
                                `No application matching “${term}”.`
                            ) : (
                                <>
                                    <span>{EMPTY[tab].text}</span>
                                    {EMPTY[tab].next && <> {EMPTY[tab].next}</>}
                                </>
                            )}
                        </p>
                    )
                ) : (
                    shown.map((elem) => (
                        <Application
                            key={elem.id}
                            app={elem}
                            grade={gradeOf.get(elem.competition_overview?.event.id ?? -1)}
                        />
                    ))
                ))}
            {source.hasNextPage && (
                <div className="d-flex flex-column align-items-center gap-1 mt-3">
                    <span className="small text-body-secondary">
                        {loaded.length} of {total} applications loaded, the latest first.
                    </span>
                    <Button
                        variant="outline-primary"
                        onClick={() => source.fetchNextPage()}
                        disabled={source.isFetchingNextPage}
                    >
                        {source.isFetchingNextPage ? "Loading…" : "Load older applications"}
                    </Button>
                </div>
            )}
        </>
    );
}

function Application({ app, grade }: { app: ApplicationType; grade?: GradeType }) {
    const competition: CompetitionOverviewType | undefined = app.competition_overview;
    if (competition == null) return <></>;
    const description = applicationStatusInfo(app.status);
    return (
        <>
            <Card className={`${applicationStatusClass(app.status)} mb-3`}>
                <CardHeader className="d-flex flex-wrap justify-content-between align-items-center column-gap-3 row-gap-1">
                    <CardTitle as="h2" className="h6 mb-0">
                        {competition.event.name} &ndash; {formattedDateRange(competition.start)} &ndash;{" "}
                        {extractTime(competition.start)}
                    </CardTitle>
                    <StatusBadge status={app.status} />
                </CardHeader>
                {/* The button sits next to the text if there is room, else below it, on the right. */}
                <CardBody className="d-flex flex-wrap align-items-center column-gap-3 row-gap-2">
                    <div className="me-auto">
                        <CardText className="mb-1">
                            {
                                <LocationAddress location={competition.event.location}>
                                    &nbsp;&ndash;&nbsp;
                                </LocationAddress>
                            }
                        </CardText>
                        {competition.info && <CardText className="mb-1">{competition.info}</CardText>}
                        {description && <CardText className="small mb-0">{description}</CardText>}
                    </div>
                    {(app.has_invitation || grade) && (
                        <div className="ms-auto d-flex flex-wrap gap-2">
                            {grade && <ShowGrade grade={grade} title={competition.event.name} />}
                            {app.has_invitation && <ShowInvitation application={app.id} />}
                        </div>
                    )}
                </CardBody>
            </Card>
        </>
    );
}

/** A button opening the invitation the user received. */
function ShowInvitation({ application }: { application: number }) {
    const [show, setShow] = useState(false);
    return (
        <>
            <Button variant="outline-primary" onClick={() => setShow(true)}>
                <i className="bi bi-eye me-1" aria-hidden="true" /> Show the invitation
            </Button>
            <InvitationModal application={application} show={show} onHide={() => setShow(false)} />
        </>
    );
}

export default ApplicationsList;
