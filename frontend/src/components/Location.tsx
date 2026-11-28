import { ReactNode } from "react";
import { LocationType } from "../lib/types";
import { useAddressQuery } from "../hooks/useQueries";

export function LocationAddress({ location, children = <br /> }: { location: LocationType; children?: ReactNode }) {
    const addressQuery = useAddressQuery(location.address);
    const address = addressQuery.data;
    // Without the address, e.g. while loading or after an error, the name alone.
    if (address == null) return <>{location.name}</>;
    const street = [address.street, address.house_number].filter(Boolean).join(" ");
    const city = [address.area_code, address.city].filter(Boolean).join(" ");
    const lines = [location.name, street, city, address.country].filter(Boolean);
    return (
        <>
            {lines.map((line, index) => (
                <span key={index}>
                    {index > 0 && children}
                    {line}
                </span>
            ))}
        </>
    );
}
