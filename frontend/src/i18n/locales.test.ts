import { describe, expect, it } from "vitest";
import { LANGUAGES } from ".";
import { resources } from "./resources";

type Tree = { [key: string]: string | Tree };

/** The texts of a namespace by their dotted key. */
function flatten(tree: Tree, prefix = ""): Record<string, string> {
    return Object.entries(tree).reduce<Record<string, string>>((out, [key, value]) => {
        const path = `${prefix}${key}`;
        return typeof value === "string" ? { ...out, [path]: value } : { ...out, ...flatten(value, `${path}.`) };
    }, {});
}

const PLURAL = /_(zero|one|two|few|many|other)$/;

/** The {{placeholders}} and <tags> of a text, which every translation must keep. */
function markers(text: string): string[] {
    return [...text.matchAll(/\{\{\s*(\w+)\s*\}\}|<\/?(\w+)>/g)].map((m) => m[0].replace(/\s/g, "")).sort();
}

const english = Object.fromEntries(
    Object.entries(resources.en).map(([ns, tree]) => [ns, flatten(tree as Tree)]),
) as Record<string, Record<string, string>>;

describe.each(LANGUAGES.filter((lang) => lang !== "en"))("the %s translation", (lang) => {
    const texts = Object.fromEntries(
        Object.entries(resources[lang]).map(([ns, tree]) => [ns, flatten(tree as Tree)]),
    ) as Record<string, Record<string, string>>;
    const categories = new Intl.PluralRules(lang).resolvedOptions().pluralCategories;

    it("has the namespaces of English", () => {
        expect(Object.keys(texts).sort()).toEqual(Object.keys(english).sort());
    });

    it.each(Object.keys(english))("has every text of %s, and no others", (ns) => {
        const base = (key: string) => key.replace(PLURAL, "");
        const expected = [...new Set(Object.keys(english[ns]).map(base))].sort();
        const actual = [...new Set(Object.keys(texts[ns]).map(base))].sort();
        expect(actual).toEqual(expected);
    });

    it.each(Object.keys(english))("has the plural forms of %s that the language needs", (ns) => {
        const plurals = new Set(
            Object.keys(english[ns])
                .filter((key) => PLURAL.test(key))
                .map((key) => key.replace(PLURAL, "")),
        );
        for (const key of plurals) {
            for (const category of categories) {
                expect(texts[ns], `${ns}:${key}`).toHaveProperty([`${key}_${category}`]);
            }
        }
    });

    it.each(Object.keys(english))("keeps the placeholders and tags of %s and leaves no text empty", (ns) => {
        for (const [key, text] of Object.entries(texts[ns])) {
            expect(text.trim(), `${ns}:${key}`).not.toBe("");
            const source = english[ns][key] ?? english[ns][key.replace(PLURAL, "_other")];
            expect(markers(text), `${ns}:${key}`).toEqual(markers(source));
        }
    });
});
