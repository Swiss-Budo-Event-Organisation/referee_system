import { Badge } from "react-bootstrap";
import { applicationStatusLabel, applicationStatusVariant } from "../features/Events/utils/Application";

/** The status of an application as a coloured badge with its name; the label is a fallback for unknown statuses. */
function StatusBadge({ status, label, className }: { status: number; label?: string; className?: string }) {
    const variant = applicationStatusVariant(status);
    return (
        <Badge bg={variant} text={["warning", "info"].includes(variant) ? "dark" : undefined} className={className}>
            {applicationStatusLabel(status) || label}
        </Badge>
    );
}

export default StatusBadge;
