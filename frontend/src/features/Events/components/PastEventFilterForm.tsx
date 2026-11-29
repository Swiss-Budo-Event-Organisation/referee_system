import { FormEvent, useMemo, useState } from "react";
import { Button, Col, Form, Row } from "react-bootstrap";
import CollapsibleCard from "../../../components/CollapsibleCard";
import MultiSelectDropdown from "../../../components/MultiSelectDropdown";
import { useCategoriesQuery } from "../hooks/useEventFormQueries";
import { categoryOptions } from "../utils/EventForm";
import { isEmptyFilter, NO_FILTER, PastEventsFilterType } from "../utils/PastEvents";

type PastEventFilterFormProps = {
    /** Called with the filter, or with null once it is reset. */
    onFilter: (filter: PastEventsFilterType | null) => void;
    /** The filter applied, null without one. */
    active: PastEventsFilterType | null;
};

/** The advanced filter of the past events. Every field is optional; it is collapsed unless a filter is applied. */
function PastEventFilterForm({ onFilter, active }: PastEventFilterFormProps) {
    const [filter, setFilter] = useState<PastEventsFilterType>(active ?? NO_FILTER);
    const set = (changes: Partial<PastEventsFilterType>) => setFilter((current) => ({ ...current, ...changes }));
    const categories = useCategoriesQuery().data;
    const options = useMemo(() => categoryOptions(categories ?? []), [categories]);

    function submit(e: FormEvent) {
        e.preventDefault();
        onFilter(isEmptyFilter(filter) ? null : filter);
    }

    function reset() {
        setFilter(NO_FILTER);
        onFilter(null);
    }

    return (
        <div className="mb-3">
            <CollapsibleCard title="Advanced filter" defaultOpen={active !== null}>
                <Form onSubmit={submit} aria-label="Advanced filter">
                    <p className="small text-body-secondary">
                        Narrows down the past events together with the search. Every field is optional.
                    </p>
                    <Row className="g-2">
                        <Form.Group as={Col} sm={6} lg={3} controlId="past-start-after">
                            <Form.Label className="small mb-1">Starting from</Form.Label>
                            <Form.Control
                                type="date"
                                value={filter.start_after}
                                max={filter.start_before || undefined}
                                onChange={(e) => set({ start_after: e.target.value })}
                            />
                        </Form.Group>
                        <Form.Group as={Col} sm={6} lg={3} controlId="past-start-before">
                            <Form.Label className="small mb-1">Starting until</Form.Label>
                            <Form.Control
                                type="date"
                                value={filter.start_before}
                                min={filter.start_after || undefined}
                                onChange={(e) => set({ start_before: e.target.value })}
                            />
                        </Form.Group>
                        <Form.Group as={Col} sm={6} lg={3} controlId="past-location">
                            <Form.Label className="small mb-1">Location</Form.Label>
                            <Form.Control
                                type="search"
                                value={filter.location}
                                placeholder="Name, address, city…"
                                onChange={(e) => set({ location: e.target.value })}
                            />
                        </Form.Group>
                        <Form.Group as={Col} sm={6} lg={3}>
                            <Form.Label className="small mb-1" htmlFor="past-category">
                                Category
                            </Form.Label>
                            <MultiSelectDropdown
                                id="past-category"
                                options={options}
                                selected={filter.category}
                                onChange={(category) => set({ category })}
                                placeholder="Any category"
                                searchPlaceholder="Search category…"
                            />
                        </Form.Group>
                        <Col xs={12} className="d-flex justify-content-end gap-2">
                            {(active !== null || !isEmptyFilter(filter)) && (
                                <Button variant="outline-secondary" onClick={reset}>
                                    Reset
                                </Button>
                            )}
                            <Button type="submit">
                                <i className="bi bi-funnel me-1" aria-hidden="true" /> Apply filter
                            </Button>
                        </Col>
                    </Row>
                </Form>
            </CollapsibleCard>
        </div>
    );
}

export default PastEventFilterForm;
