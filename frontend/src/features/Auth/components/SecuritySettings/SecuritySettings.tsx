import { Alert } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import LoadError from "../../../../components/LoadError";
import LoadingIndicator from "../../../../components/LoadingIndicator";
import { useConfirm } from "../../../../hooks/useConfirm";
import { useAuthenticatorsQuery } from "../../hooks/useAuthenticatorsQuery";
import { useReauth } from "../../hooks/useReauth";
import AuthenticatorApp from "./AuthenticatorApp";
import OtherSessions from "./OtherSessions";
import Password from "./Password";
import RecoveryCodes from "./RecoveryCodes";
import SecurityKeys from "./SecurityKeys";

/** The password, the second factors and the other sessions of the logged-in user. */
function SecuritySettings() {
    const { t } = useTranslation(["auth", "common"]);
    const query = useAuthenticatorsQuery();
    const { withReauth, dialog } = useReauth();
    const { confirm, dialog: confirmDialog } = useConfirm();

    // Also when loading them again after a change failed; trying again shows the spinner.
    if (query.isError && !query.isFetching) {
        return <LoadError message={t("security.loadFailed")} onRetry={() => query.refetch()} />;
    }
    if (query.data === undefined) return <LoadingIndicator />;

    const authenticators = query.data;
    const totp = authenticators.find((a) => a.type === "totp");
    const keys = authenticators.filter((a) => a.type === "webauthn");
    const recovery = authenticators.find((a) => a.type === "recovery_codes");
    const factors = keys.length + (totp ? 1 : 0);

    return (
        <>
            {factors === 1 && <Alert variant="warning">{t("security.oneFactor")}</Alert>}
            <Password />
            <SecurityKeys keys={keys} withReauth={withReauth} confirm={confirm} />
            <AuthenticatorApp active={totp} withReauth={withReauth} confirm={confirm} />
            <RecoveryCodes summary={recovery} withReauth={withReauth} confirm={confirm} />
            <OtherSessions confirm={confirm} />
            {confirmDialog}
            {dialog}
        </>
    );
}

export default SecuritySettings;
