import axe from "axe-core";
import { expect } from "vitest";

/**
 * Runs axe on the rendered page and fails with a readable list of the
 * violations. jsdom does not lay out or paint, so the checks that need it
 * (colour contrast) are left to manual and browser testing.
 */
export async function expectNoAxeViolations(container: Element = document.body) {
    const results = await axe.run(container, {
        rules: {
            "color-contrast": { enabled: false },
        },
    });
    const violations = results.violations.map(
        (v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.map((n) => n.target.join(" ")).join("\n  ")}`,
    );
    expect(violations).toEqual([]);
}
