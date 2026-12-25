import { defineConfig, defineSlotComponent } from "@pureform/core";
import { hex, icon, iconRef } from "@pureform/core/ast";
import { describe, expect, it } from "vitest";

import { compileCss } from "./stylesheet";

describe("compileCss icons", () => {
    it("emits [data-pf-icon] rules, :root icon vars, and theme-scoped icon overrides using themeAttribute", () => {
        const config = defineConfig({
            tokens: { colors: { primary: hex("#6750a4") } },
            semanticTokens: {},
            icons: {
                close: icon("M19 6.41", { fallback: "×" }),
            },
            components: {
                snackbar: defineSlotComponent({
                    name: "snackbar",
                    slots: ["root", "close"],
                    icons: {
                        close: { value: iconRef("close"), slot: "close" },
                    },
                    recipe: { base: { root: {}, close: {} } },
                }),
            },
            themes: {
                compact: {
                    icons: {
                        close: icon("M2 2", { fallback: "x" }),
                    },
                },
            },
        });

        const css = compileCss(config, { themeAttribute: "data-pf-theme" });
        expect(css).toContain("[data-pf-icon]");
        expect(css).toContain("mask-image: var(--pf-icon);");
        expect(css).toContain("--pf-icon-s-close: url(");
        expect(css).toContain(
            "--pf-icon-c-snackbar--close: var(--pf-icon-s-close);",
        );
        expect(css).toContain('[data-pf-theme="compact"]');
        expect(css).toContain("M2 2");
    });
});
