import { useState } from "react";
import { Button } from "react-bootstrap";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import ConfirmModal from "../../../components/ConfirmModal";
import { applyErrorMessages, cancelOwnApplication } from "../utils/Competition";

/** Withdraws the user's own application for the day, after asking. */
function WithdrawButton({ application, day }: { application: number; day: string }) {
    const { t } = useTranslation("events");
    const queryClient = useQueryClient();
    const [asking, setAsking] = useState(false);
    const withdraw = useMutation({
        mutationFn: () => cancelOwnApplication(application),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["registrations"] });
            queryClient.invalidateQueries({ queryKey: ["event"] });
            toast.success(t("withdraw.done"));
        },
        onError: (error) => applyErrorMessages(error, t("withdraw.failed")).forEach((message) => toast.error(message)),
        onSettled: () => setAsking(false),
    });
    return (
        <>
            <Button variant="outline-danger" onClick={() => setAsking(true)}>
                {t("withdraw.button")}
                <span className="visually-hidden"> {t("competition.forDay", { day })}</span>
            </Button>
            <ConfirmModal
                show={asking}
                title={t("withdraw.title", { day })}
                body={t("withdraw.body")}
                confirmLabel={t("withdraw.button")}
                busy={withdraw.isPending}
                onConfirm={() => withdraw.mutate()}
                onCancel={() => setAsking(false)}
            />
        </>
    );
}

export default WithdrawButton;
