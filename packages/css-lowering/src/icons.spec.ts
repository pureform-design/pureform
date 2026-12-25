import { defineConfig, defineSlotComponent } from "@pureform/core";
import { hex, icon, iconRef } from "@pureform/core/ast";
import { describe, expect, it } from "vitest";

import {
    compileIconVars,
    compileThemeIconVars,
    componentIconVarName,
    iconVarName,
    svgDataUri,
} from "./icons";

describe("CSS-native icon lowering", () => {
    it("encodes SVG paths into a data URI and handles multiple paths", () => {
        const uri = svgDataUri(["M0 0", "M1 1"], "0 0 16 16");
        expect(uri).toMatch(/^url\("data:image\/svg\+xml,%3Csvg /);
        expect(uri).toContain("viewBox=%220 0 16 16%22");
        expect(uri).toContain("d=%22M0 0%22");
        expect(uri).toContain("d=%22M1 1%22");
    });

    it("emits semantic and component icon CSS vars with ref forwarding and filled variants", () => {
        const config = defineConfig({
            tokens: { colors: { primary: hex("#6750a4") } },
            semanticTokens: {},
            icons: {
                close: icon("M19 6.41", { fallback: "×" }),
                star: icon("M12 17", { filledPath: "M12 17Z", fallback: "★" }),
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
        expect(baseVars[`${iconVarName("star")}-filled`]).toContain("M12 17Z");
        expect(baseVars[componentIconVarName("snackbar", "close")]).toBe(
            "var(--pf-icon-close)",
        );
        expect(
            baseVars[`${componentIconVarName("snackbar", "close")}-filled`],
        ).toBe("var(--pf-icon-close-filled, var(--pf-icon-close))");
        expect(baseVars[componentIconVarName("snackbar", "badge")]).toContain(
            "M1 1",
        );

        const themeVars = compileThemeIconVars(config.themes!.compact!, config);
        expect(themeVars["--pf-icon-close"]).toContain("M2 2");
        expect(themeVars["--pf-icon-close-filled"]).toBe(
            "var(--pf-icon-close)",
        );
        // Component refs targeting an overridden semantic icon are re-declared on the theme
        // selector so nested `[data-theme="..."]` wrappers recompute `var(...)` instead of
        // inheriting `:root`'s computed value.
        expect(themeVars["--pf-icon-snackbar-close"]).toBe(
            "var(--pf-icon-close)",
        );
        expect(themeVars["--pf-icon-snackbar-close-filled"]).toBe(
            "var(--pf-icon-close-filled, var(--pf-icon-close))",
        );
        expect(themeVars["--pf-icon-snackbar-badge"]).toBe(
            "var(--pf-icon-star)",
        );
        expect(themeVars["--pf-icon-snackbar-badge-filled"]).toBe(
            "var(--pf-icon-star-filled, var(--pf-icon-star))",
        );

        const prefixed = compileIconVars(config, "app");
        expect(prefixed["--app-icon-close"]).toBeDefined();
        expect(prefixed["--app-icon-snackbar-close"]).toBe(
            "var(--app-icon-close)",
        );
    });
});
