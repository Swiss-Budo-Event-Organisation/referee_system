import { ReactNode, useCallback, useRef, useState } from "react";
import { ConfirmModal, ConfirmOptions } from "../components/ConfirmModal";

/** The button chosen in a dialog with a further action (`extraLabel`). */
export type Choice = "confirm" | "extra" | "cancel";

/**
 * A promise-based replacement for window.confirm that shows a ConfirmModal.
 * `choose` also offers the further action of `extraLabel`. Render `dialog`
 * somewhere in the component.
 */
export function useConfirm(): {
    confirm: (options: ConfirmOptions) => Promise<boolean>;
    choose: (options: ConfirmOptions) => Promise<Choice>;
    dialog: ReactNode;
} {
    const [options, setOptions] = useState<ConfirmOptions | null>(null);
    const resolve = useRef<((choice: Choice) => void) | null>(null);

    const choose = useCallback(
        (next: ConfirmOptions) =>
            new Promise<Choice>((done) => {
                resolve.current = done;
                setOptions(next);
            }),
        [],
    );
    const confirm = useCallback(
        (next: ConfirmOptions) => choose({ ...next, extraLabel: undefined }).then((choice) => choice === "confirm"),
        [choose],
    );

    function close(choice: Choice) {
        resolve.current?.(choice);
        resolve.current = null;
        setOptions(null);
    }

    const dialog = options ? (
        <ConfirmModal
            show
            {...options}
            onConfirm={() => close("confirm")}
            onExtra={() => close("extra")}
            onCancel={() => close("cancel")}
        />
    ) : null;
    return { confirm, choose, dialog };
}
