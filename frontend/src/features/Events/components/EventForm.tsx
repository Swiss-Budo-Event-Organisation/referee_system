import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import { Alert, Button, Card, Form, Row } from "react-bootstrap";
import { Link, useBlocker, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import i18n from "../../../i18n";
import api from "../../../lib/api";
import { LocationType } from "../../../lib/types";
import LoadingIndicator from "../../../components/LoadingIndicator";
import { ConfirmModal } from "../../../components/ConfirmModal";
import SubmitButton from "../../../components/SubmitButton";
import { useFocusOnError } from "../../../hooks/useFocusOnError";
import { useLicenseQuery } from "../../../hooks/useQueries";
import { useCategoriesQuery, useLocationsQuery, useRefereesQuery } from "../hooks/useEventFormQueries";
import {
    buildEventPayload,
    CompetitionDayForm,
    EditableEventType,
    emptyCompetitionDay,
    emptyErrors,
    emptyEventForm,
    eventToForm,
    EventForm as EventFormState,
    EventFormErrors,
    formChanged,
    hasErrors,
    NewLocationForm,
    nextCompetitionDay,
    parseServerErrors,
    validateEventForm,
} from "../utils/EventForm";
import CompetitionDayFields from "./CompetitionDayFields";
import FormField from "./FormField";

/** The label of a field, by its key in "events". */
const label = (key: string) => i18n.t(`events:${key}` as "events:form.name");

/** Ids and the keys of the labels of the fields, to link the error summary to them. */
const EVENT_FIELDS: Record<string, [string, string]> = {
    name: ["event-name", "form.name"],
    info: ["event-info", "day.info"],
};
const LOCATION_FIELDS: Record<string, [string, string]> = {
    name: ["location-name", "form.venueName"],
    description: ["location-description", "form.description"],
    street: ["location-street", "form.street"],
    houseNumber: ["location-house-number", "form.number"],
    areaCode: ["location-area-code", "form.areaCode"],
    city: ["location-city", "form.city"],
    country: ["location-country", "form.country"],
};
/** The field's id within a day (see CompetitionDayFields) and the key of its label. */
const DAY_FIELDS: Record<string, [string, string]> = {
    date: ["date", "day.date"],
    startTime: ["start", "day.start"],
    endTime: ["end", "day.end"],
    category: ["category", "day.categories"],
    invitor: ["invitor", "day.invitor"],
    minimumLevel: ["minimum-level", "day.minimumLevel"],
    desiredLevel: ["desired-level", "day.desiredLevel"],
    competitionFields: ["mats", "day.mats"],
    referees: ["referees", "day.referees"],
    observers: ["observers", "day.observers"],
    applicationOpen: ["application-open", "day.applicationOpen"],
    applicationClose: ["application-close", "day.applicationClose"],
    info: ["info", "day.info"],
};

type SummaryItem = { key: string; target: string | null; text: string };

/** One entry per field error, pointing at the field to correct. */
function summaryItems(errors: EventFormErrors, form: EventFormState, locationMode: string): SummaryItem[] {
    const items: SummaryItem[] = [];
    const add = (key: string, target: string | null, label: string, messages: string[]) =>
        messages.forEach((message) => items.push({ key: `${key}-${message}`, target, text: `${label}: ${message}` }));
    for (const [field, messages] of Object.entries(errors.event)) {
        if (field === "location") {
            add(
                "event-location",
                locationMode === "existing" ? "event-location" : "location-name",
                label("form.location"),
                messages,
            );
        } else {
            const [id, key] = EVENT_FIELDS[field] ?? [null, null];
            add(`event-${field}`, id, key ? label(key) : field, messages);
        }
    }
    for (const [field, messages] of Object.entries(errors.newLocation)) {
        const [id, key] = LOCATION_FIELDS[field] ?? [null, null];
        add(`location-${field}`, id, label("form.summaryLocation") + (key ? label(key) : field), messages);
    }
    for (const [index, dayErrors] of Object.entries(errors.competitions)) {
        const day = form.competitions[Number(index)];
        for (const [field, messages] of Object.entries(dayErrors)) {
            const [suffix, key] = DAY_FIELDS[field] ?? [null, null];
            const target = day && suffix ? `day-${day.key}-${suffix}` : null;
            const text = i18n.t("events:form.summaryDay", {
                number: Number(index) + 1,
                label: key ? label(key) : field,
            });
            add(`day-${index}-${field}`, target, text, messages);
        }
    }
    return items;
}

/** Where to go after saving: the event's detail page or its edit page. */
type NextPage = "detail" | "edit";

type SaveRequest = { payload: ReturnType<typeof buildEventPayload>; next: NextPage };

type Props = {
    /** The event to edit; without it a new event is created. */
    event?: EditableEventType;
};

function EventForm({ event }: Props) {
    const { t } = useTranslation(["events", "common"]);
    const editing = event !== undefined;
    /** The form as last loaded or saved, to tell whether leaving would lose changes. */
    const [initial, setInitial] = useState<EventFormState>(() => (event ? eventToForm(event) : emptyEventForm()));
    const [form, setForm] = useState<EventFormState>(initial);
    const [errors, setErrors] = useState<EventFormErrors>(emptyErrors);
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const formRef = useRef<HTMLFormElement>(null);
    useFocusOnError(formRef, errors, hasErrors(errors));

    // Ask before leaving with unsaved changes, but not on the way out after saving.
    const dirty = formChanged(initial, form);
    const leaveAfterSave = useRef(false);
    const blocker = useBlocker(
        ({ currentLocation, nextLocation }) =>
            dirty && !leaveAfterSave.current && currentLocation.pathname !== nextLocation.pathname,
    );
    useEffect(() => {
        if (!dirty) return;
        const warn = (e: BeforeUnloadEvent) => e.preventDefault();
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);

    const locations = useLocationsQuery();
    const categories = useCategoriesQuery();
    const referees = useRefereesQuery();
    const licenses = useLicenseQuery();

    // Without any locations there is nothing to choose from.
    const noLocations = locations.isSuccess && locations.data.length === 0;
    const locationMode = noLocations ? "new" : form.locationMode;

    const mutation = useMutation({
        mutationFn: ({ payload }: SaveRequest): Promise<EditableEventType> =>
            (editing
                ? api.put(`/api/events/${event.id}/edit/`, payload)
                : api.post("/api/events/create/", payload)
            ).then((res) => res.data),
        onSuccess: (saved, { next }) => {
            queryClient.invalidateQueries({ queryKey: ["events"] });
            queryClient.invalidateQueries({ queryKey: ["event", saved.id] });
            queryClient.invalidateQueries({ queryKey: ["locations"] });
            toast.success(editing ? t("form.saved", { name: saved.name }) : t("form.created", { name: saved.name }));
            if (next === "edit" && editing) {
                // Stay here; new days now have an id.
                const reloaded = eventToForm(saved);
                setInitial(reloaded);
                setForm(reloaded);
                setErrors(emptyErrors());
            } else {
                leaveAfterSave.current = true;
                navigate(next === "detail" ? `/events/${saved.id}` : `/events/${saved.id}/edit`);
            }
        },
        onError: (error) => {
            if (isAxiosError(error) && error.response?.status === 400) {
                setErrors(parseServerErrors(error.response.data));
            } else if (isAxiosError(error) && error.response?.status === 403) {
                const detail = error.response.data?.detail;
                const fallback = editing ? t("form.forbiddenEdit") : t("form.forbiddenCreate");
                setErrors({ ...emptyErrors(), general: [detail ?? fallback] });
            } else {
                setErrors({ ...emptyErrors(), general: [t("form.saveFailed")] });
            }
        },
    });

    const queries = [locations, categories, referees, licenses];
    if (queries.some((q) => q.isLoading)) return <LoadingIndicator />;
    if (queries.some((q) => q.isError)) {
        return <Alert variant="danger">{t("form.loadFailed")}</Alert>;
    }

    const disabled = mutation.isPending;
    const options = {
        categories: categories.data,
        referees: referees.data,
        licenses: licenses.data,
    };

    const update = (patch: Partial<EventFormState>) => setForm((prev) => ({ ...prev, ...patch }));
    const eventField = (field: "name" | "info" | "location") => ({
        value: form[field],
        onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
            update({ [field]: e.target.value }),
        isInvalid: Boolean(errors.event[field]),
        disabled,
    });
    const locationField = (field: keyof NewLocationForm) => ({
        value: form.newLocation[field],
        onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
            setForm((prev) => ({ ...prev, newLocation: { ...prev.newLocation, [field]: e.target.value } })),
        isInvalid: Boolean(errors.newLocation[field]),
        disabled,
    });

    function updateDay(index: number, patch: Partial<CompetitionDayForm>) {
        setForm((prev) => ({
            ...prev,
            competitions: prev.competitions.map((day, i) => (i === index ? { ...day, ...patch } : day)),
        }));
    }

    function insertDayAfter(index: number) {
        setForm((prev) => {
            const competitions = [...prev.competitions];
            competitions.splice(index + 1, 0, nextCompetitionDay(prev.competitions[index]));
            return { ...prev, competitions };
        });
        // Errors are stored by position, so they no longer line up.
        setErrors((prev) => ({ ...prev, competitions: {} }));
    }

    function addDay() {
        setForm((prev) => {
            const last = prev.competitions[prev.competitions.length - 1];
            const day = last ? nextCompetitionDay(last) : emptyCompetitionDay();
            return { ...prev, competitions: [...prev.competitions, day] };
        });
    }

    function removeDay(index: number) {
        setForm((prev) => ({ ...prev, competitions: prev.competitions.filter((_, i) => i !== index) }));
        setErrors((prev) => ({ ...prev, competitions: {} }));
    }

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        const current = { ...form, locationMode };
        const found = validateEventForm(current);
        setErrors(found);
        if (hasErrors(found)) return;
        // Each submit button names the page to show after saving.
        const submitter = (e.nativeEvent as SubmitEvent).submitter;
        const next: NextPage = submitter?.dataset.next === "edit" ? "edit" : "detail";
        mutation.mutate({ payload: buildEventPayload(current), next });
    }

    const items = summaryItems(errors, form, locationMode);

    return (
        <Form ref={formRef} noValidate onSubmit={handleSubmit} className="mb-5">
            <h1 className="mb-4">
                {editing ? t("form.editTitle", { name: event.name }) : t("common:titles.newEvent")}
            </h1>

            {(errors.general.length > 0 || items.length > 0) && (
                <Alert variant="danger" tabIndex={-1} data-error-summary>
                    {errors.general.map((message) => (
                        <div key={message}>{message}</div>
                    ))}
                    {items.length > 0 && (
                        <>
                            <div className="fw-semibold">{t("form.correct", { count: items.length })}</div>
                            <ul className="mb-0">
                                {items.map(({ key, target, text }) => (
                                    <li key={key}>
                                        {target ? (
                                            <Button
                                                variant="link"
                                                className="alert-link p-0 align-baseline text-start"
                                                onClick={() => document.getElementById(target)?.focus()}
                                            >
                                                {text}
                                            </Button>
                                        ) : (
                                            text
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                </Alert>
            )}

            <Card className="mb-4" as="section" aria-label={t("form.event")}>
                <Card.Header>
                    <strong>{t("form.event")}</strong>
                </Card.Header>
                <Card.Body>
                    <FormField id="event-name" label={t("form.name")} required errors={errors.event.name}>
                        <Form.Control type="text" placeholder={t("form.namePlaceholder")} {...eventField("name")} />
                    </FormField>
                    <FormField id="event-info" label={t("day.info")} errors={errors.event.info}>
                        <Form.Control as="textarea" rows={3} {...eventField("info")} />
                    </FormField>

                    <fieldset className="mb-2">
                        <legend className="form-label fs-6 mb-2">
                            {t("form.location")}
                            <span className="text-danger" aria-hidden="true">
                                {" "}
                                *
                            </span>
                        </legend>
                        <Form.Check
                            inline
                            type="radio"
                            name="location-mode"
                            id="location-existing"
                            label={t("form.existingLocation")}
                            checked={locationMode === "existing"}
                            disabled={disabled || noLocations}
                            onChange={() => update({ locationMode: "existing" })}
                        />
                        <Form.Check
                            inline
                            type="radio"
                            name="location-mode"
                            id="location-new"
                            label={t("form.newLocation")}
                            checked={locationMode === "new"}
                            disabled={disabled}
                            onChange={() => update({ locationMode: "new" })}
                        />
                    </fieldset>
                    {locationMode === "existing" ? (
                        <FormField id="event-location" label={t("form.venue")} required errors={errors.event.location}>
                            <Form.Select {...eventField("location")}>
                                <option value="">{t("common:select.choose")}</option>
                                {(locations.data as LocationType[]).map((l) => (
                                    <option key={l.id} value={l.id}>
                                        {l.name}
                                    </option>
                                ))}
                            </Form.Select>
                        </FormField>
                    ) : (
                        <>
                            {errors.event.location?.map((message) => (
                                <div key={message} className="invalid-feedback d-block mb-2">
                                    {message}
                                </div>
                            ))}
                            <Row>
                                <FormField
                                    id="location-name"
                                    label={t("form.venueName")}
                                    required
                                    md={6}
                                    errors={errors.newLocation.name}
                                >
                                    <Form.Control type="text" {...locationField("name")} />
                                </FormField>
                                <FormField
                                    id="location-description"
                                    label={t("form.description")}
                                    md={6}
                                    errors={errors.newLocation.description}
                                >
                                    <Form.Control
                                        type="text"
                                        placeholder={t("form.descriptionPlaceholder")}
                                        {...locationField("description")}
                                    />
                                </FormField>
                            </Row>
                            <Row>
                                <FormField
                                    id="location-street"
                                    label={t("form.street")}
                                    required
                                    md={9}
                                    errors={errors.newLocation.street}
                                >
                                    <Form.Control
                                        type="text"
                                        autoComplete="address-line1"
                                        {...locationField("street")}
                                    />
                                </FormField>
                                <FormField
                                    id="location-house-number"
                                    label={t("form.number")}
                                    md={3}
                                    errors={errors.newLocation.houseNumber}
                                >
                                    <Form.Control type="text" {...locationField("houseNumber")} />
                                </FormField>
                            </Row>
                            <Row>
                                <FormField
                                    id="location-area-code"
                                    label={t("form.areaCode")}
                                    md={3}
                                    errors={errors.newLocation.areaCode}
                                >
                                    <Form.Control
                                        type="text"
                                        autoComplete="postal-code"
                                        inputMode="numeric"
                                        {...locationField("areaCode")}
                                    />
                                </FormField>
                                <FormField
                                    id="location-city"
                                    label={t("form.city")}
                                    required
                                    md={5}
                                    errors={errors.newLocation.city}
                                >
                                    <Form.Control
                                        type="text"
                                        autoComplete="address-level2"
                                        {...locationField("city")}
                                    />
                                </FormField>
                                <FormField
                                    id="location-country"
                                    label={t("form.country")}
                                    md={4}
                                    errors={errors.newLocation.country}
                                >
                                    <Form.Control
                                        type="text"
                                        autoComplete="country-name"
                                        {...locationField("country")}
                                    />
                                </FormField>
                            </Row>
                        </>
                    )}
                </Card.Body>
            </Card>

            <h2 className="h4 mb-3">{t("form.days")}</h2>
            {form.competitions.map((day, index) => (
                <CompetitionDayFields
                    key={day.key}
                    day={day}
                    index={index}
                    errors={errors.competitions[index] ?? {}}
                    options={options}
                    disabled={disabled}
                    canRemove={form.competitions.length > 1}
                    onChange={(patch) => updateDay(index, patch)}
                    onCopy={() => insertDayAfter(index)}
                    onRemove={() => removeDay(index)}
                />
            ))}
            <Button variant="outline-primary" className="mb-4" onClick={addDay} disabled={disabled}>
                <i className="bi bi-plus-lg" aria-hidden="true" /> {t("form.addDay")}
            </Button>

            <div className="d-flex flex-wrap justify-content-end gap-2 border-top pt-3">
                <Link to={editing ? `/events/${event.id}` : "/events"} className="btn btn-outline-secondary me-auto">
                    {t("common:actions.cancel")}
                </Link>
                <Button type="submit" variant="outline-primary" disabled={disabled} data-next="edit">
                    {t("form.saveAndContinue")}
                </Button>
                <SubmitButton busy={disabled} busyLabel={t("common:saving")} data-next="detail">
                    {t("common:actions.save")}
                </SubmitButton>
            </div>
            <ConfirmModal
                show={blocker.state === "blocked"}
                title={t("form.discardTitle")}
                body={t("form.discardBody")}
                confirmLabel={t("common:unsaved.discard")}
                onConfirm={() => blocker.proceed?.()}
                onCancel={() => blocker.reset?.()}
            />
        </Form>
    );
}

export default EventForm;
