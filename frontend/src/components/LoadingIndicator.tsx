import { useEffect, useState } from "react";
import { Spinner } from "react-bootstrap";
import { useTranslation } from "react-i18next";

type Props = {
    /** sm in a field, md in a line of text, lg (the default) for a page or card; see _tokens.scss. */
    size?: "sm" | "md" | "lg";
    center?: boolean;
    /** Milliseconds to wait before showing it, so fast loads do not flash a spinner. */
    delay?: number;
};

function LoadingIndicator({ size = "lg", center = true, delay = center ? 200 : 0 }: Props) {
    const { t } = useTranslation();
    const [visible, setVisible] = useState(delay === 0);
    useEffect(() => {
        if (delay === 0) return;
        const timer = setTimeout(() => setVisible(true), delay);
        return () => clearTimeout(timer);
    }, [delay]);
    const spinner = (
        <Spinner animation="border" role="status" className={`loading-indicator-${size}${visible ? "" : " invisible"}`}>
            <span className="visually-hidden">{t("loading")}</span>
        </Spinner>
    );
    if (center) return <div className="text-center my-4">{spinner}</div>;
    return spinner;
}

export default LoadingIndicator;
