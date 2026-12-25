import { defineConfig, defineSlotComponent } from "@pureform/core";
import { hex, icon, iconRef } from "@pureform/core/ast";
import { componentShape } from "@pureform/generate";
import type { CodegenContext, ComponentShape } from "@pureform/generate";
import { compile } from "@tailwindcss/node";
import { describe, expect, it } from "vitest";

import { codegen } from "./codegen";
import type { TailwindCodegenOptions } from "./codegen";
import { compileTailwind } from "./tailwind";

const iconConfig = () =>
    defineConfig({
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
                    star: icon("M3 3", { filledPath: "M3 3Z" }),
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
    options: TailwindCodegenOptions = {},
): CodegenContext<TailwindCodegenOptions> => ({
    config,
    components: Object.keys(config.components),
    options,
    root: "/app",
    outDir: "/app/.pureform",
    shape: (name: string): ComponentShape =>
        componentShape(config.components[name]!),
    importPath: (from, to) => `${"../".repeat(from.split("/").length)}${to}`,
});

describe("tailwind-adapter icons", () => {
    it("emits [data-pf-icon] rules, :root icon vars, and theme overrides under default themeAttribute", async () => {
        const css = compileTailwind(iconConfig());
        expect(css).toContain("[data-pf-icon]");
        expect(css).toContain("[data-pf-icon][data-pf-filled]");
        expect(css).toContain("mask-image: var(--pf-icon);");
        expect(css).toContain(
            "mask-image: var(--pf-icon-filled, var(--pf-icon));",
        );
        expect(css).toContain("--pf-icon-s-close: url(");
        expect(css).toContain("M19 6.41");
        expect(css).toContain("--pf-icon-sf-star: url(");
        expect(css).toContain("M12 17Z");
        expect(css).toContain(
            "--pf-icon-c-snackbar--close: var(--pf-icon-s-close);",
        );
        expect(css).toContain(
            "--pf-icon-cf-snackbar--close: var(--pf-icon-sf-close, var(--pf-icon-s-close));",
        );
        expect(css).toContain("--pf-icon-c-snackbar--badge: url(");

        // Theme overrides under default `data-theme` including filledPath and re-declared iconRef vars.
        const themeBlock = css.match(/\[data-theme="compact"\] \{[^}]*\}/)?.[0];
        expect(themeBlock).toBeDefined();
        expect(themeBlock).toContain("--pf-icon-s-close: url(");
        expect(themeBlock).toContain("M2 2");
        expect(themeBlock).toContain(
            "--pf-icon-sf-close: var(--pf-icon-s-close);",
        );
        expect(themeBlock).toContain("--pf-icon-sf-star: url(");
        expect(themeBlock).toContain("M3 3Z");
        expect(themeBlock).toContain(
            "--pf-icon-c-snackbar--close: var(--pf-icon-s-close);",
        );
        expect(themeBlock).toContain(
            "--pf-icon-c-snackbar--badge: var(--pf-icon-s-star);",
        );

        // Verify Tailwind's compiler preserves the icon rules intact.
        const compiler = await compile(`@import "tailwindcss";\n${css}`, {
            base: import.meta.dirname,
            onDependency: () => {},
        });
        const built = compiler.build([]);
        expect(built).toContain("[data-pf-icon]");
        expect(built).toContain("--pf-icon-s-close:");
    });

    it("emits theme icon overrides under custom themeAttribute", () => {
        const css = compileTailwind(iconConfig(), {
            themeAttribute: "data-pf-theme",
            tokenPrefix: "app",
        });
        expect(css).not.toContain('[data-theme="compact"]');
        const themeBlock = css.match(
            /\[data-pf-theme="compact"\] \{[^}]*\}/,
        )?.[0];
        expect(themeBlock).toBeDefined();
        expect(themeBlock).toContain("--app-icon-s-close: url(");
        expect(themeBlock).toContain("M2 2");
        expect(themeBlock).toContain(
            "--app-icon-c-snackbar--close: var(--app-icon-s-close);",
        );
    });

    it("omits icon CSS and cssIcons when config has no icons, and emits a CssIconManifest when icons exist", async () => {
        const plain = plainConfig();
        const css = compileTailwind(plain);
        expect(css).not.toContain("[data-pf-icon]");
        expect(css).not.toContain("--pf-icon-");

        const plainOutput = await codegen.codegen(codegenContext(plain));
        expect(plainOutput.cssIcons).toBeUndefined();

        const iconOutput = await codegen.codegen(
            codegenContext(iconConfig(), { themeAttribute: "data-pf-theme" }),
        );
        expect(iconOutput.cssIcons).toEqual({
            semantic: ["close", "star"],
            components: { snackbar: ["badge", "close"] },
        });
        expect(iconOutput.themeAttribute).toBe("data-pf-theme");
    });
});
