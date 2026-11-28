import { ComponentProps, MouseEvent, ReactNode } from "react";
import { Button, Spinner } from "react-bootstrap";

type SubmitButtonProps = Omit<ComponentProps<typeof Button>, "children"> & {
    /** Whether the form is being sent; the button then stays in place and ignores clicks. */
    busy?: boolean;
    /** Shown while busy, e.g. "Saving…". */
    busyLabel?: ReactNode;
    children: ReactNode;
};

/**
 * A submit button that keeps its place while the form is sent, so focus and
 * layout stay put. While busy it shows a small spinner and is marked
 * aria-disabled rather than disabled: a disabled button would drop the focus.
 */
function SubmitButton({
    busy = false,
    busyLabel,
    children,
    type = "submit",
    className,
    onClick,
    ...props
}: SubmitButtonProps) {
    function handleClick(event: MouseEvent<HTMLButtonElement>) {
        if (busy) {
            event.preventDefault();
            return;
        }
        onClick?.(event);
    }
    return (
        <Button
            type={type}
            aria-disabled={busy || undefined}
            aria-busy={busy || undefined}
            className={`${className ?? ""}${busy ? " disabled" : ""}`.trim() || undefined}
            onClick={handleClick}
            {...props}
        >
            {busy && <Spinner animation="border" size="sm" className="me-2" aria-hidden="true" />}
            {busy && busyLabel ? busyLabel : children}
        </Button>
    );
}

export default SubmitButton;
