import { defineConfig, defineSlotComponent } from "@pureform/core";
import { hex, icon, iconRef } from "@pureform/core/ast";
import { describe, expect, it } from "vitest";

import {
    collectCssIconManifest,
    compileIconVars,
    compileThemeIconVars,
    componentFilledIconVarName,
    componentIconVarName,
    filledIconVarName,
    hasConfigIcons,
    iconVarName,
    svgDataUri,
} from "./icons";

describe("CSS-native icon lowering", () => {
    it("encodes SVG paths into a data URI, preserves whitespace separators, and handles multiple paths", () => {
        const uri = svgDataUri(["M0\n0", "M1\r\n1"], "0 0 16 16");
        expect(uri).toMatch(/^url\("data:image\/svg\+xml,%3Csvg /);
        expect(uri).toContain("viewBox=%220 0 16 16%22");
        expect(uri).toContain("d=%22M0 0%22");
        expect(uri).toContain("d=%22M1 1%22");
    });

    it("emits disjoint semantic, component, and filled icon CSS vars with ref forwarding", () => {
        const config = defineConfig({
            tokens: { colors: { primary: hex("#6750a4") } },
            semanticTokens: {},
            icons: {
                close: icon("M19 6.41", { fallback: "×" }),
                "snackbar-close": icon("M5 5"),
                star: icon("M12 17", { filledPath: "M12 17Z", fallback: "★" }),
                "star-filled": icon("M8 8"),
            },
            components: {
                snackbar: defineSlotComponent({
                    name: "snackbar",
                    slots: ["root", "close"],
                    icons: {
                        close: { value: iconRef("close"), slot: "close" },
                        badge: icon("M1 1"),
                    },
                    recipe: { base: { root: {}, close: {} } },
                }),
            },
            themes: {
                compact: {
                    icons: {
                        close: icon("M2 2", { fallback: "x" }),
                    },
                    components: {
                        snackbar: {
                            icons: {
                                badge: iconRef("star"),
                            },
                        },
                    },
                },
            },
        });

        const baseVars = compileIconVars(config);
        expect(baseVars[iconVarName("close")]).toMatch(
            /^url\("data:image\/svg\+xml,/,
        );
        expect(baseVars[iconVarName("snackbar-close")]).toContain("M5 5");
        expect(baseVars[filledIconVarName("star")]).toContain("M12 17Z");
        expect(baseVars[iconVarName("star-filled")]).toContain("M8 8");
        expect(baseVars[componentIconVarName("snackbar", "close")]).toBe(
            "var(--pf-icon-s-close)",
        );
        expect(baseVars[componentFilledIconVarName("snackbar", "close")]).toBe(
            "var(--pf-icon-sf-close, var(--pf-icon-s-close))",
        );
        expect(baseVars[componentIconVarName("snackbar", "badge")]).toContain(
            "M1 1",
        );

        const themeVars = compileThemeIconVars(config.themes!.compact!, config);
        expect(themeVars["--pf-icon-s-close"]).toContain("M2 2");
        expect(themeVars["--pf-icon-sf-close"]).toBe("var(--pf-icon-s-close)");
        // Component refs targeting an overridden semantic icon are re-declared on the theme
        // selector so nested `[data-theme="..."]` wrappers recompute `var(...)` instead of
        // inheriting `:root`'s computed value.
        expect(themeVars["--pf-icon-c-snackbar--close"]).toBe(
            "var(--pf-icon-s-close)",
        );
        expect(themeVars["--pf-icon-cf-snackbar--close"]).toBe(
            "var(--pf-icon-sf-close, var(--pf-icon-s-close))",
        );
        expect(themeVars["--pf-icon-c-snackbar--badge"]).toBe(
            "var(--pf-icon-s-star)",
        );
        expect(themeVars["--pf-icon-cf-snackbar--badge"]).toBe(
            "var(--pf-icon-sf-star, var(--pf-icon-s-star))",
        );

        const prefixed = compileIconVars(config, "app");
        expect(prefixed["--app-icon-s-close"]).toBeDefined();
        expect(prefixed["--app-icon-c-snackbar--close"]).toBe(
            "var(--app-icon-s-close)",
        );
    });

    it("detects theme-only icons in hasConfigIcons and collects sorted CssIconManifest", () => {
        const empty = defineConfig({
            tokens: { colors: { primary: hex("#6750a4") } },
            semanticTokens: {},
            components: {},
        });
        expect(collectCssIconManifest(empty)).toBeUndefined();

        const config = defineConfig({
            tokens: { colors: { primary: hex("#6750a4") } },
            semanticTokens: {},
            icons: { star: icon("M1 1") },
            components: {
                snackbar: defineSlotComponent({
                    name: "snackbar",
                    slots: ["root", "close"],
                    icons: { close: icon("M0 0") },
                    recipe: { base: { root: {}, close: {} } },
                }),
            },
            themes: {
                compact: {
                    icons: { close: icon("M0 0") },
                    components: {
                        snackbar: { icons: { badge: icon("M2 2") } },
                    },
                },
            },
        });
        expect(hasConfigIcons(config)).toBe(true);
        expect(collectCssIconManifest(config)).toEqual({
            semantic: ["close", "star"],
            components: {
                snackbar: ["badge", "close"],
            },
        });
    });

    it("preserves __proto__ component entries as own properties in CssIconManifest", () => {
        const protoSpec = defineSlotComponent({
            name: "__proto__",
            slots: ["root", "close"],
            icons: { close: icon("M0 0") },
            recipe: { base: { root: {}, close: {} } },
        });
        const config = defineConfig({
            tokens: { colors: { primary: hex("#6750a4") } },
            semanticTokens: {},
            components: Object.fromEntries([["__proto__", protoSpec]]),
        });
        const manifest = collectCssIconManifest(config);
        expect(manifest?.components).toBeDefined();
        expect(Object.hasOwn(manifest!.components!, "__proto__")).toBe(true);
        expect(manifest!.components!["__proto__"]).toEqual(["close"]);
    });
});
