import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDebounce } from "./useDebounce";

describe("useDebounce", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    function setup(delay?: number) {
        return renderHook(({ value }) => useDebounce(value, "", delay), { initialProps: { value: "z" } });
    }

    it("starts with the default and takes the value after 700 ms", () => {
        const { result } = setup();
        expect(result.current).toBe("");
        act(() => vi.advanceTimersByTime(699));
        expect(result.current).toBe("");
        act(() => vi.advanceTimersByTime(1));
        expect(result.current).toBe("z");
    });

    it("waits until the value stops changing", () => {
        const { result, rerender } = setup();
        act(() => vi.advanceTimersByTime(500));
        rerender({ value: "zu" });
        act(() => vi.advanceTimersByTime(500));
        rerender({ value: "zur" });
        act(() => vi.advanceTimersByTime(500));
        // Never 700 ms without a change yet.
        expect(result.current).toBe("");
        act(() => vi.advanceTimersByTime(200));
        expect(result.current).toBe("zur");
    });

    it("takes another delay", () => {
        const { result } = setup(100);
        act(() => vi.advanceTimersByTime(100));
        expect(result.current).toBe("z");
    });

    it("stops its timer when unmounted", () => {
        const { unmount } = setup();
        expect(vi.getTimerCount()).toBe(1);
        unmount();
        expect(vi.getTimerCount()).toBe(0);
    });
});
