import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { useConfirm } from "../../../hooks/useConfirm";
import { ConfirmOptions } from "../../../components/ConfirmModal";
import { EventAction, useEventActionMutation } from "./useEventFormQueries";

type Target = { id: number; name: string };

/**
 * Archive, delete or reactivate an event. Archiving and deleting ask first;
 * every action confirms with a message once done.
 */
export function useEventAction({ onDone, onError }: { onDone?: () => void; onError: (error: unknown) => void }) {
    const { t } = useTranslation("events");
    const { confirm, dialog } = useConfirm();
    // The name for the message once done, which comes after leaving the page.
    const name = useRef("");
    const mutation = useEventActionMutation({
        onSuccess: ({ action }) => {
            toast.success(t(done[action] as "edit.manage.archived", { name: name.current }));
            onDone?.();
        },
        onError,
    });

    const questions: Record<EventAction, ((name: string) => ConfirmOptions) | null> = {
        archive: (name) => ({
            title: t("edit.manage.archiveTitle", { name }),
            body: t("edit.manage.archiveBody"),
            confirmLabel: t("edit.manage.archive"),
            variant: "warning",
        }),
        delete: (name) => ({
            title: t("edit.manage.deleteTitle", { name }),
            body: t("edit.manage.deleteBody"),
            confirmLabel: t("edit.manage.delete"),
        }),
        reactivate: null,
    };
    const done: Record<EventAction, string> = {
        archive: "edit.manage.archived",
        delete: "edit.manage.deleted",
        reactivate: "edit.manage.reactivated",
    };

    async function run(event: Target, action: EventAction) {
        const question = questions[action];
        if (question && !(await confirm(question(event.name)))) return;
        name.current = event.name;
        mutation.mutate({ event: event.id, action });
    }

    return { run, dialog, busy: mutation.isPending };
}
