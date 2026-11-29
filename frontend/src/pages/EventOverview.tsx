import { useTranslation } from "react-i18next";
import { useState, ChangeEvent, Suspense } from "react";
import { Form, InputGroup } from "react-bootstrap";
import EventList from "../features/Events/components/EventList";
import { useDebounce } from "../hooks/useDebounce";

function EventOverview() {
    const { t } = useTranslation(["common", "events"]);
    const [searchTerm, setSearchTerm] = useState("");

    const debouncedSearchTerm = useDebounce<string>(searchTerm, "");
    function updateSearch(e: ChangeEvent<HTMLInputElement>) {
        setSearchTerm(e.target.value.trimStart());
    }

    return (
        <>
            <h1 className="mb-4">{t("titles.upcomingEvents")}</h1>
            <Form
                onSubmit={(e) => {
                    e.preventDefault();
                }}
                role="search"
            >
                <InputGroup>
                    <InputGroup.Text>
                        <i className="bi bi-search" aria-hidden="true" />
                    </InputGroup.Text>
                    <Form.Control
                        aria-label={t("events:overview.searchLabel")}
                        type="search"
                        placeholder={t("events:overview.searchPlaceholder")}
                        onChange={updateSearch}
                        value={searchTerm}
                    />
                </InputGroup>
            </Form>
            <Suspense>
                <EventList searchTerm={debouncedSearchTerm} />
            </Suspense>
        </>
    );
}

export default EventOverview;
