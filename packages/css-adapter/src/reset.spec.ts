import { readFile } from "node:fs/promises";

import { defineComponent, defineSlotComponent } from "@pureform/core";
import { buttonConfig } from "@pureform/core/fixtures/button";
import { describe, expect, it } from "vitest";

import { compileComponentReset, componentSelectors } from "./reset";

const reset = await readFile(new URL("../reset.css", import.meta.url), "utf8");

const checkBalancedBraces = (css: string) => {
    let depth = 0;
    for (const char of css.replace(/\/\*[\s\S]*?\*\//g, "")) {
        if (char === "{") depth++;
        if (char === "}") depth--;
        expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
};

describe("reset.css", () => {
    it("sits in the reset layer, ahead of the components", () => {
        expect(reset).toMatch(/^@layer pureform\.reset \{$/m);
    });

    it("lets components draw a border by its width", () => {
        expect(reset).toContain("border: 0 solid;");
    });

    it("credits each source with its license", () => {
        for (const source of [
            "Panda CSS preflight",
            "modern-normalize",
            "A (more) Modern CSS Reset",
            "Josh W. Comeau",
        ]) {
            expect(reset).toContain(source);
        }
    });

    it("balances its braces", () => {
        expect(() => checkBalancedBraces(reset)).not.toThrow();
    });
});

describe("compileComponentReset", () => {
    const mixedConfig = {
        components: {
            ...buttonConfig.components,
            card: defineSlotComponent({
                name: "card",
                slots: ["root", "title"] as const,
                recipe: { base: { root: {}, title: {} } },
            }),
            badge: defineComponent({
                name: "badge",
                recipe: { base: {} },
            }),
        },
    };

    it("collects every component and slot base class in config order", () => {
        expect(componentSelectors(mixedConfig)).toEqual([
            ".button__root",
            ".button__label",
            ".button__leadingIcon",
            ".button__trailingIcon",
            ".card__root",
            ".card__title",
            ".badge",
        ]);
        expect(componentSelectors(mixedConfig, { classPrefix: "pf" })).toEqual([
            ".pf-button__root",
            ".pf-button__label",
            ".pf-button__leadingIcon",
            ".pf-button__trailingIcon",
            ".pf-card__root",
            ".pf-card__title",
            ".pf-badge",
        ]);
    });

    it("scopes reset rules strictly to pureform parts inside pureform.reset", () => {
        const css = compileComponentReset(mixedConfig);
        expect(css).toMatch(/^@layer pureform\.reset \{\n/);
        expect(css).toContain(":where([data-pf-part]) {");
        expect(css).not.toContain(".button__root");
        expect(css).toContain("border: 0 solid;");
        expect(css).toContain("box-sizing: border-box;");
        expect(css).not.toMatch(/^\s*\*\s*,/m);
        expect(css).not.toMatch(/^\s*html\b/m);
        expect(css).not.toMatch(/^\s*body\b/m);
        checkBalancedBraces(css);
    });

    it("respects custom layer names and layer: false", () => {
        expect(compileComponentReset(buttonConfig, { layer: "ui" })).toMatch(
            /^@layer ui\.reset \{/,
        );
        expect(compileComponentReset(buttonConfig, { layer: false })).toMatch(
            /^@layer reset \{/,
        );
    });

    it("keeps output size constant regardless of component count", () => {
        expect(compileComponentReset(mixedConfig)).toBe(
            compileComponentReset(buttonConfig),
        );
    });

    it("supports a custom selector override", () => {
        const css = compileComponentReset(buttonConfig, {
            selector: ":where(.pf-reset)",
        });
        expect(css).toContain(":where(.pf-reset) {");
        expect(css).not.toContain("data-pf-part");
    });

    it("returns an empty string when there are no components", () => {
        expect(compileComponentReset({ components: {} })).toBe("");
    });
});
