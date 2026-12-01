import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Alert } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import LoadingIndicator from "../../../components/LoadingIndicator";
import { confirmEmail } from "../utils/Accounts";
import { fieldErrors } from "../../../lib/errors";

type State =
    | { status: "loading" }
    | { status: "done"; message: string; registration: boolean }
    | { status: "failed"; message: string };

/**
 * Confirms the e-mail address with the token from the link in an e-mail:
 * of a user, or of a new registration, which then waits for approval.
 */
function ConfirmEmail({ token, loggedIn }: { token: string | null; loggedIn: boolean }) {
    const { t } = useTranslation(["accounts", "common", "auth"]);
    const [state, setState] = useState<State>(
        token ? { status: "loading" } : { status: "failed", message: t("link.incomplete") },
    );

    useEffect(() => {
        if (!token) return;
        let active = true;
        confirmEmail(token)
            .then(
                (res) =>
                    active &&
                    setState({
                        status: "done",
                        message: res?.data?.detail ?? t("confirmEmail.done"),
                        registration: Boolean(res?.data?.registration),
                    }),
            )
            .catch(
                (error) =>
                    active &&
                    setState({
                        status: "failed",
                        message: fieldErrors(error).general?.[0] ?? t("link.invalid"),
                    }),
            );
        return () => {
            active = false;
        };
    }, [token, t]);

    const next = loggedIn ? (
        <Link to="/events">{t("confirmEmail.continue")}</Link>
    ) : (
        <Link to="/login">{t("confirmEmail.logIn")}</Link>
    );
    return (
        <>
            <h1>{t("common:titles.confirmEmail")}</h1>
            {state.status === "loading" && <LoadingIndicator />}
            {state.status === "done" && (
                <>
                    <Alert variant="success">{state.message}</Alert>
                    {state.registration ? <Link to="/login">{t("auth:login.back")}</Link> : next}
                </>
            )}
            {state.status === "failed" && (
                <>
                    <Alert variant="warning">
                        {state.message} {t("confirmEmail.newLink")}
                    </Alert>
                    {next}
                </>
            )}
        </>
    );
}

export default ConfirmEmail;
