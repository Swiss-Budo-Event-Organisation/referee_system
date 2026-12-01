import { ElementType, ReactNode, useId, useState } from "react";
import { Button, Card, CardBody, CardHeader, CardTitle, Collapse } from "react-bootstrap";

type CollapsibleCardProps = {
    title: string;
    /** The heading element of the title; card titles are h2 unless the card sits in a section. */
    as?: ElementType;
    /** Whether the card starts open; it starts collapsed by default. */
    defaultOpen?: boolean;
    /** Makes the card controlled: whether it is open. */
    open?: boolean;
    onToggle?: (open: boolean) => void;
    /** Buttons on the right of the header, e.g. a pen to edit. */
    actions?: ReactNode;
    children: ReactNode;
};

/** A card collapsed to its header until opened, to save space. */
function CollapsibleCard({
    title,
    as = "h2",
    defaultOpen = false,
    open,
    onToggle,
    actions,
    children,
}: CollapsibleCardProps) {
    const [ownOpen, setOwnOpen] = useState(defaultOpen);
    const isOpen = open ?? ownOpen;
    const bodyId = useId();

    function toggle() {
        setOwnOpen(!isOpen);
        onToggle?.(!isOpen);
    }

    return (
        <Card>
            <CardHeader className={`d-flex align-items-center column-gap-2${isOpen ? "" : " border-bottom-0"}`}>
                {/* The button sits in the heading: a heading inside a button would not be one. */}
                <CardTitle as={as} className="fs-6 mb-0 me-auto">
                    <Button
                        variant="link"
                        className="d-flex align-items-center gap-2 p-0 text-start text-reset text-decoration-none"
                        aria-expanded={isOpen}
                        aria-controls={bodyId}
                        onClick={toggle}
                    >
                        <i className={`bi bi-chevron-${isOpen ? "down" : "right"} small`} aria-hidden="true" />
                        {title}
                    </Button>
                </CardTitle>
                {actions}
            </CardHeader>
            <Collapse in={isOpen}>
                <div id={bodyId}>
                    <CardBody>{children}</CardBody>
                </div>
            </Collapse>
        </Card>
    );
}

export default CollapsibleCard;
