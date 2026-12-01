import { useCallback, useEffect, useState } from "react";
import { Alert } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import LoadError from "../../../../components/LoadError";
import LoadingIndicator from "../../../../components/LoadingIndicator";
import { useConfirm } from "../../../../hooks/useConfirm";
import { Authenticator, getAuthenticators } from "../../../../lib/allauth";
import { useReauth } from "../../hooks/useReauth";
import AuthenticatorApp from "./AuthenticatorApp";
import Password from "./Password";
import RecoveryCodes from "./RecoveryCodes";
import SecurityKeys from "./SecurityKeys";

/** The password and second factors of the logged-in user. */
function SecuritySettings() {
    const { t } = useTranslation(["auth", "common"]);
    const [authenticators, setAuthenticators] = useState<Authenticator[] | null>(null);
    const [failed, setFailed] = useState(false);
    const { withReauth, dialog } = useReauth();
    const { confirm, dialog: confirmDialog } = useConfirm();

    const reload = useCallback(() => {
        getAuthenticators()
            .then((res) => {
                if (res.status === 200) setAuthenticators(res.data ?? []);
                else setFailed(true);
            })
            .catch(() => setFailed(true));
    }, []);

    useEffect(reload, [reload]);

    if (failed) {
        return (
            <LoadError
                message={t("security.loadFailed")}
                onRetry={() => {
                    setFailed(false);
                    reload();
                }}
            />
        );
    }
    if (authenticators === null) return <LoadingIndicator />;

    const totp = authenticators.find((a) => a.type === "totp");
    const keys = authenticators.filter((a) => a.type === "webauthn");
    const recovery = authenticators.find((a) => a.type === "recovery_codes");
    const factors = keys.length + (totp ? 1 : 0);

    return (
        <>
            {factors === 1 && <Alert variant="warning">{t("security.oneFactor")}</Alert>}
            <Password />
            <SecurityKeys keys={keys} reload={reload} withReauth={withReauth} confirm={confirm} />
            <AuthenticatorApp active={totp} reload={reload} withReauth={withReauth} confirm={confirm} />
            <RecoveryCodes summary={recovery} withReauth={withReauth} confirm={confirm} />
            {confirmDialog}
            {dialog}
        </>
    );
}

export default SecuritySettings;
