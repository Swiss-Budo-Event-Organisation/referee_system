import { ReactNode, useCallback, useRef, useState } from "react";
import { ConfirmModal, ConfirmOptions } from "../components/ConfirmModal";

/**
 * A promise-based replacement for window.confirm that shows a ConfirmModal.
 * Render `dialog` somewhere in the component.
 */
export function useConfirm(): { confirm: (options: ConfirmOptions) => Promise<boolean>; dialog: ReactNode } {
    const [options, setOptions] = useState<ConfirmOptions | null>(null);
    const resolve = useRef<((confirmed: boolean) => void) | null>(null);

    const confirm = useCallback(
        (next: ConfirmOptions) =>
            new Promise<boolean>((done) => {
                resolve.current = done;
                setOptions(next);
            }),
        [],
    );

    function close(confirmed: boolean) {
        resolve.current?.(confirmed);
        resolve.current = null;
        setOptions(null);
    }

    const dialog = options ? (
        <ConfirmModal show {...options} onConfirm={() => close(true)} onCancel={() => close(false)} />
    ) : null;
    return { confirm, dialog };
}
