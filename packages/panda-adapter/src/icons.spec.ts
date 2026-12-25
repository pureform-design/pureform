import { defineConfig, defineSlotComponent } from "@pureform/core";
import { alias, hex, icon, iconRef, px, when } from "@pureform/core/ast";
import { componentShape } from "@pureform/generate";
import type { CodegenContext, ComponentShape } from "@pureform/generate";
import { describe, expect, it } from "vitest";

import { codegen } from "./codegen";
import type { PandaCodegenOptions } from "./codegen";
import { compilePreset } from "./preset";

const iconConfig = () =>
    defineConfig({
        tokens: {
            colors: {
                primary: hex("#6750a4"),
                ink: hex("#111111"),
                paper: hex("#eeeeee"),
            },
        },
        semanticTokens: {
            colors: {
                text: when(
                    "dark",
                    alias("tokens", "colors", "paper"),
                    alias("tokens", "colors", "ink"),
                ),
            },
        },
        icons: {
            close: icon("M19 6.41", { fallback: "×" }),
            star: icon("M12 17", { filledPath: "M12 17Z", fallback: "★" }),
        },
        components: {
            snackbar: defineSlotComponent({
                name: "snackbar",
                slots: ["root", "close"],
                tokens: { radius: px(8) },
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
                    star: icon("M3 3", { filledPath: "M3 3Z" }),
                },
                components: {
                    snackbar: {
                        tokens: { radius: px(4) },
                        icons: {
                            badge: iconRef("star"),
                        },
                    },
                },
            },
        },
    });

const plainConfig = () =>
    defineConfig({
        tokens: { colors: { primary: hex("#6750a4") } },
        semanticTokens: {},
        components: {
            snackbar: defineSlotComponent({
                name: "snackbar",
                slots: ["root", "close"],
                recipe: { base: { root: {}, close: {} } },
            }),
        },
    });

const codegenContext = (
    config: ReturnType<typeof defineConfig>,
    options: PandaCodegenOptions = {},
): CodegenContext<PandaCodegenOptions> => ({
    config,
    components: Object.keys(config.components),
    options,
    root: "/app",
    outDir: "/app/.pureform",
    shape: (name: string): ComponentShape =>
        componentShape(config.components[name]!),
    importPath: (from, to) => `${"../".repeat(from.split("/").length)}${to}`,
});

describe("panda-adapter icons", () => {
    it("emits [data-pf-icon] base rules, :root icon vars, and preserves colorScheme", () => {
        const preset = compilePreset(iconConfig());
        const globalCss = preset.globalCss as Record<
            string,
            Record<string, string>
        >;

        expect(globalCss["[data-pf-icon]"]).toMatchObject({
            display: "inline-block",
            backgroundColor: "currentColor",
            maskImage: "var(--pf-icon)",
            WebkitMaskImage: "var(--pf-icon)",
        });
        expect(globalCss["[data-pf-icon][data-pf-filled]"]).toMatchObject({
            maskImage: "var(--pf-icon-filled, var(--pf-icon))",
            WebkitMaskImage: "var(--pf-icon-filled, var(--pf-icon))",
        });

        const root = globalCss[":root"]!;
        expect(root.colorScheme).toBe("light dark");
        expect(root["--pf-icon-s-close"]).toMatch(
            /^url\("data:image\/svg\+xml,/,
        );
        expect(root["--pf-icon-s-close"]).toContain("M19 6.41");
        expect(root["--pf-icon-sf-star"]).toContain("M12 17Z");
        expect(root["--pf-icon-c-snackbar--close"]).toBe(
            "var(--pf-icon-s-close)",
        );
        expect(root["--pf-icon-cf-snackbar--close"]).toBe(
            "var(--pf-icon-sf-close, var(--pf-icon-s-close))",
        );
        expect(root["--pf-icon-c-snackbar--badge"]).toContain("M1 1");
    });

    it("emits theme icon overrides under data-panda-theme with filledPath and re-declared iconRef vars", () => {
        const defaultPreset = compilePreset(iconConfig());
        const defaultTheme = (
            defaultPreset.globalCss as Record<string, Record<string, string>>
        )["[data-panda-theme=compact]"]!;

        expect(defaultTheme["--components-snackbar-radius"]).toBe("4px");
        expect(defaultTheme["--pf-icon-s-close"]).toContain("M2 2");
        expect(defaultTheme["--pf-icon-sf-close"]).toBe(
            "var(--pf-icon-s-close)",
        );
        expect(defaultTheme["--pf-icon-s-star"]).toContain("M3 3");
        expect(defaultTheme["--pf-icon-sf-star"]).toContain("M3 3Z");
        expect(defaultTheme["--pf-icon-c-snackbar--close"]).toBe(
            "var(--pf-icon-s-close)",
        );
        expect(defaultTheme["--pf-icon-cf-snackbar--close"]).toBe(
            "var(--pf-icon-sf-close, var(--pf-icon-s-close))",
        );
        expect(defaultTheme["--pf-icon-c-snackbar--badge"]).toBe(
            "var(--pf-icon-s-star)",
        );
        expect(defaultTheme["--pf-icon-cf-snackbar--badge"]).toBe(
            "var(--pf-icon-sf-star, var(--pf-icon-s-star))",
        );

        const prefixedPreset = compilePreset(iconConfig(), {
            tokenPrefix: "app",
        });
        const prefixedGlobal = prefixedPreset.globalCss as Record<
            string,
            Record<string, string>
        >;
        expect(
            prefixedGlobal["[data-panda-theme=compact]"]!["--app-icon-s-close"],
        ).toContain("M2 2");
        expect(
            prefixedGlobal["[data-panda-theme=compact]"]![
                "--app-icon-c-snackbar--close"
            ],
        ).toBe("var(--app-icon-s-close)");
    });

    it("omits icon CSS and cssIcons when config has no icons, and emits a CssIconManifest when icons exist", async () => {
        const plain = plainConfig();
        const preset = compilePreset(plain);
        const globalCss = preset.globalCss as Record<string, unknown>;
        expect(globalCss["[data-pf-icon]"]).toBeUndefined();
        expect(globalCss["[data-pf-icon][data-pf-filled]"]).toBeUndefined();
        expect(globalCss[":root"]).toBeUndefined();

        const plainOutput = await codegen.codegen(codegenContext(plain));
        expect(plainOutput.cssIcons).toBeUndefined();

        const iconOutput = await codegen.codegen(codegenContext(iconConfig()));
        expect(iconOutput.cssIcons).toEqual({
            semantic: ["close", "star"],
            components: { snackbar: ["badge", "close"] },
        });
        expect(iconOutput.themeAttribute).toBe("data-panda-theme");

        // Panda's stylesheet comes from compilePreset(fullConfig), so allow-listing a subset of
        // components in codegen must still preserve semantic icons emitted by the preset.
        const subsetOutput = await codegen.codegen({
            ...codegenContext(iconConfig()),
            components: [],
        });
        expect(subsetOutput.cssIcons).toEqual({
            semantic: ["close", "star"],
            components: { snackbar: ["badge", "close"] },
        });
    });
});
