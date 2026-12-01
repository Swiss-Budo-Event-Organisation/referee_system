import { useState } from "react";

/**
 * Whether a form's value changed since it was loaded or last saved: the
 * value is compared by its snapshot, by default its JSON. markSaved takes
 * the value that is saved now, e.g. what the server sent back.
 */
export function useDirtyState<T>(value: T, snapshot: (value: T) => string = JSON.stringify) {
    const [saved, setSaved] = useState(() => snapshot(value));
    return {
        dirty: snapshot(value) !== saved,
        markSaved: (next: T) => setSaved(snapshot(next)),
    };
}
