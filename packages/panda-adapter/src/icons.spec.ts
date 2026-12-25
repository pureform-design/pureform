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
        expect(root["--pf-icon-close"]).toMatch(/^url\("data:image\/svg\+xml,/);
        expect(root["--pf-icon-close"]).toContain("M19 6.41");
        expect(root["--pf-icon-star-filled"]).toContain("M12 17Z");
        expect(root["--pf-icon-snackbar-close"]).toBe("var(--pf-icon-close)");
        expect(root["--pf-icon-snackbar-close-filled"]).toBe(
            "var(--pf-icon-close-filled, var(--pf-icon-close))",
        );
        expect(root["--pf-icon-snackbar-badge"]).toContain("M1 1");
    });

    it("emits theme icon overrides under default and custom themeAttribute with filledPath and re-declared iconRef vars", () => {
        const defaultPreset = compilePreset(iconConfig());
        const defaultTheme = (
            defaultPreset.globalCss as Record<string, Record<string, string>>
        )["[data-panda-theme=compact]"]!;

        expect(defaultTheme["--components-snackbar-radius"]).toBe("4px");
        expect(defaultTheme["--pf-icon-close"]).toContain("M2 2");
        expect(defaultTheme["--pf-icon-close-filled"]).toBe(
            "var(--pf-icon-close)",
        );
        expect(defaultTheme["--pf-icon-star"]).toContain("M3 3");
        expect(defaultTheme["--pf-icon-star-filled"]).toContain("M3 3Z");
        expect(defaultTheme["--pf-icon-snackbar-close"]).toBe(
            "var(--pf-icon-close)",
        );
        expect(defaultTheme["--pf-icon-snackbar-close-filled"]).toBe(
            "var(--pf-icon-close-filled, var(--pf-icon-close))",
        );
        expect(defaultTheme["--pf-icon-snackbar-badge"]).toBe(
            "var(--pf-icon-star)",
        );
        expect(defaultTheme["--pf-icon-snackbar-badge-filled"]).toBe(
            "var(--pf-icon-star-filled, var(--pf-icon-star))",
        );

        const customPreset = compilePreset(iconConfig(), {
            themeAttribute: "data-pf-theme",
            tokenPrefix: "app",
        });
        const customGlobal = customPreset.globalCss as Record<
            string,
            Record<string, string>
        >;
        expect(customGlobal["[data-panda-theme=compact]"]).toBeUndefined();
        expect(
            customGlobal["[data-pf-theme=compact]"]!["--app-icon-close"],
        ).toContain("M2 2");
        expect(
            customGlobal["[data-pf-theme=compact]"]![
                "--app-icon-snackbar-close"
            ],
        ).toBe("var(--app-icon-close)");
    });

    it("omits icon CSS and cssIcons when config has no icons, and sets cssIcons: true when icons exist", async () => {
        const plain = plainConfig();
        const preset = compilePreset(plain);
        const globalCss = preset.globalCss as Record<string, unknown>;
        expect(globalCss["[data-pf-icon]"]).toBeUndefined();
        expect(globalCss["[data-pf-icon][data-pf-filled]"]).toBeUndefined();
        expect(globalCss[":root"]).toBeUndefined();

        const plainOutput = await codegen.codegen(codegenContext(plain));
        expect(plainOutput.cssIcons).toBeUndefined();

        const iconOutput = await codegen.codegen(
            codegenContext(iconConfig(), { themeAttribute: "data-pf-theme" }),
        );
        expect(iconOutput.cssIcons).toBe(true);
        expect(iconOutput.themeAttribute).toBe("data-pf-theme");
    });
});
