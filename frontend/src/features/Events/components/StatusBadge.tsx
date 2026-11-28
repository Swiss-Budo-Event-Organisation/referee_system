import { Badge } from "react-bootstrap";
import { applicationStatusLabel, applicationStatusVariant } from "../utils/Application";

/** The status of an application as a coloured badge with its name. */
function StatusBadge({ status, label, className }: { status: number; label?: string; className?: string }) {
    const variant = applicationStatusVariant(status);
    return (
        <Badge bg={variant} text={["warning", "info"].includes(variant) ? "dark" : undefined} className={className}>
            {label ?? applicationStatusLabel(status)}
        </Badge>
    );
}

export default StatusBadge;
