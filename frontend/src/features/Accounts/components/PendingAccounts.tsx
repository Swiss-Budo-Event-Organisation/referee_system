import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Modal, Table } from "react-bootstrap";
import { Link } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import LoadError from "../../../components/LoadError";
import LoadingIndicator from "../../../components/LoadingIndicator";
import { formatDate } from "../../../lib/helper";
import { useCanApproveAccounts, useCanViewPendingAccounts } from "../../User/hooks/useUserQueries";
import { usePendingAccountsQuery } from "../hooks/useAccountQueries";
import { deleteAccount, fieldErrors, PendingAccountType } from "../utils/Accounts";
import ApproveModal from "./ApproveModal";

const fullName = (a: PendingAccountType) => `${a.first_name} ${a.last_name}`.trim() || a.username;

function AccountRow({ account, canApprove }: { account: PendingAccountType; canApprove: boolean }) {
    const { t } = useTranslation(["accounts", "common"]);
    const [approving, setApproving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const queryClient = useQueryClient();
    const name = fullName(account);
    const mutation = useMutation({
        mutationFn: () => deleteAccount(account.id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["accounts", "pending"] });
            toast.success(t("pending.deleted", { name }));
            setDeleting(false);
        },
        onError: (error) =>
            Object.values(fieldErrors(error))
                .flat()
                .forEach((m) => toast.error(m)),
    });
    return (
        <tr>
            <td>{name}</td>
            <td>{account.username}</td>
            <td>{account.email}</td>
            <td>{formatDate(new Date(account.date_joined))}</td>
            <td>{formatDate(new Date(account.expires))}</td>
            {canApprove && (
                <td className="text-end text-nowrap">
                    <Button
                        size="sm"
                        variant="outline-success"
                        className="me-2"
                        onClick={() => setApproving(true)}
                        aria-label={t("approve.title", { name })}
                    >
                        <i className="bi bi-check-lg me-1" aria-hidden="true" /> {t("approve.submit")}
                    </Button>
                    <Button
                        size="sm"
                        variant="outline-danger"
                        onClick={() => setDeleting(true)}
                        aria-label={t("pending.deleteName", { name })}
                    >
                        <i className="bi bi-trash me-1" aria-hidden="true" /> {t("common:actions.delete")}
                    </Button>
                    <ApproveModal account={account} show={approving} onHide={() => setApproving(false)} />
                    <Modal
                        show={deleting}
                        onHide={() => setDeleting(false)}
                        aria-labelledby={`delete-title-${account.id}`}
                    >
                        <Modal.Header closeButton>
                            <Modal.Title id={`delete-title-${account.id}`}>{t("pending.deleteTitle")}</Modal.Title>
                        </Modal.Header>
                        <Modal.Body className="text-start text-break">
                            {t("pending.deleteBody", { name, email: account.email })}
                        </Modal.Body>
                        <Modal.Footer>
                            <Button variant="secondary" onClick={() => setDeleting(false)}>
                                {t("common:actions.cancel")}
                            </Button>
                            <Button variant="danger" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
                                {t("common:actions.delete")}
                            </Button>
                        </Modal.Footer>
                    </Modal>
                </td>
            )}
        </tr>
    );
}

/** Registrations awaiting approval, for staff members. */
function PendingAccounts() {
    const { t } = useTranslation(["accounts", "common"]);
    const canView = useCanViewPendingAccounts();
    const canApprove = useCanApproveAccounts() === true;
    const accounts = usePendingAccountsQuery(canView === true);

    if (canView === undefined) return <LoadingIndicator />;
    if (!canView) {
        return (
            <>
                <h1>{t("common:titles.pendingAccounts")}</h1>
                <Alert variant="warning">{t("pending.forbidden")}</Alert>
            </>
        );
    }
    return (
        <>
            <h1>{t("common:titles.pendingAccounts")}</h1>
            <p className="text-body-secondary">
                <Trans t={t} i18nKey="pending.intro" components={{ anchor: <Link to="/profile" /> }} />
            </p>
            {accounts.isLoading && <LoadingIndicator />}
            {accounts.isError && <LoadError message={t("pending.loadFailed")} onRetry={() => accounts.refetch()} />}
            {accounts.data?.length === 0 && <p>{t("pending.none")}</p>}
            {accounts.data && accounts.data.length > 0 && (
                <Table responsive hover className="align-middle">
                    <caption className="visually-hidden">{t("common:titles.pendingAccounts")}</caption>
                    <thead>
                        <tr>
                            <th>{t("pending.name")}</th>
                            <th>{t("common:fields.username")}</th>
                            <th>{t("pending.email")}</th>
                            <th>{t("pending.registered")}</th>
                            <th>{t("pending.expires")}</th>
                            {canApprove && (
                                <th>
                                    <span className="visually-hidden">{t("common:actions.actions")}</span>
                                </th>
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {accounts.data.map((account) => (
                            <AccountRow key={account.id} account={account} canApprove={canApprove} />
                        ))}
                    </tbody>
                </Table>
            )}
        </>
    );
}

export default PendingAccounts;
