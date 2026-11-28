import { useEffect, useState } from "react";
import { Spinner } from "react-bootstrap";

type Props = {
    size?: string;
    center?: boolean;
    /** Milliseconds to wait before showing it, so fast loads do not flash a spinner. */
    delay?: number;
};

function LoadingIndicator({ size = "3rem", center = true, delay = center ? 200 : 0 }: Props) {
    const [visible, setVisible] = useState(delay === 0);
    useEffect(() => {
        if (delay === 0) return;
        const timer = setTimeout(() => setVisible(true), delay);
        return () => clearTimeout(timer);
    }, [delay]);
    const spinner = (
        <Spinner
            animation="border"
            role="status"
            style={{ width: size, height: size }}
            className={visible ? undefined : "invisible"}
        >
            <span className="visually-hidden">Loading…</span>
        </Spinner>
    );
    if (center) return <div className="text-center my-4">{spinner}</div>;
    return spinner;
}

export default LoadingIndicator;
