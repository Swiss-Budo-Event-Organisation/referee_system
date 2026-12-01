import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useDirtyState } from "./useDirtyState";

describe("useDirtyState", () => {
    it("is clean until the value changes, and again once it is saved", () => {
        const { result, rerender } = renderHook(({ value }) => useDirtyState(value), {
            initialProps: { value: { name: "Swiss Open" } },
        });
        expect(result.current.dirty).toBe(false);

        rerender({ value: { name: "Zurich Cup" } });
        expect(result.current.dirty).toBe(true);

        act(() => result.current.markSaved({ name: "Zurich Cup" }));
        expect(result.current.dirty).toBe(false);
    });

    it("counts a change back to the saved value as none", () => {
        const { result, rerender } = renderHook(({ value }) => useDirtyState(value), {
            initialProps: { value: [1, 2] },
        });
        rerender({ value: [1, 2, 3] });
        expect(result.current.dirty).toBe(true);
        rerender({ value: [1, 2] });
        expect(result.current.dirty).toBe(false);
    });

    it("compares by the given snapshot", () => {
        const sorted = (value: number[]) => JSON.stringify([...value].sort());
        const { result, rerender } = renderHook(({ value }) => useDirtyState(value, sorted), {
            initialProps: { value: [2, 1] },
        });
        rerender({ value: [1, 2] });
        expect(result.current.dirty).toBe(false);
        rerender({ value: [1, 3] });
        expect(result.current.dirty).toBe(true);
    });
});
