import { ChangeEvent, Dispatch, SetStateAction } from "react";
import { Form, Row } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import FormField, { RequiredMark } from "../../../components/FormField";
import { LocationType } from "../../../lib/types";
import { EventForm, EventFormErrors, NewLocationForm } from "../utils/EventForm";

type Props = {
    form: EventForm;
    setForm: Dispatch<SetStateAction<EventForm>>;
    errors: EventFormErrors;
    locations: LocationType[];
    /** "new" also when there is no location to choose from. */
    locationMode: EventForm["locationMode"];
    noLocations: boolean;
    disabled: boolean;
};

/** The event's location: one of the saved locations, or a new one with its address. */
function LocationFields({ form, setForm, errors, locations, locationMode, noLocations, disabled }: Props) {
    const { t } = useTranslation(["events", "common"]);
    const update = (patch: Partial<EventForm>) => setForm((prev) => ({ ...prev, ...patch }));
    const locationSelect = {
        value: form.location,
        onChange: (e: ChangeEvent<HTMLSelectElement>) => update({ location: e.target.value }),
        isInvalid: Boolean(errors.event.location),
        disabled,
    };
    const locationField = (field: keyof NewLocationForm) => ({
        value: form.newLocation[field],
        onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
            setForm((prev) => ({ ...prev, newLocation: { ...prev.newLocation, [field]: e.target.value } })),
        isInvalid: Boolean(errors.newLocation[field]),
        disabled,
    });

    return (
        <>
            <fieldset className="mb-2">
                <legend className="form-label fs-6 mb-2">
                    {t("form.location")}
                    <RequiredMark />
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
                    <Form.Select {...locationSelect}>
                        <option value="">{t("common:select.choose")}</option>
                        {locations.map((l) => (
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
                            <Form.Control type="text" autoComplete="address-line1" {...locationField("street")} />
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
                            <Form.Control type="text" autoComplete="address-level2" {...locationField("city")} />
                        </FormField>
                        <FormField
                            id="location-country"
                            label={t("form.country")}
                            md={4}
                            errors={errors.newLocation.country}
                        >
                            <Form.Control type="text" autoComplete="country-name" {...locationField("country")} />
                        </FormField>
                    </Row>
                </>
            )}
        </>
    );
}

export default LocationFields;
