import { defineConfig, defineSlotComponent } from "@pureform/core";
import { hex, icon, iconRef } from "@pureform/core/ast";
import { describe, expect, it } from "vitest";

import { precomputeIcons } from "./icons";

describe("precomputeIcons", () => {
    it("pre-resolves base and themed icons into flat O(1) lookup tables", () => {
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
                        badge: icon(["M0 0", "M1 1"], {
                            viewBox: "0 0 16 16",
                        }),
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

        const tables = precomputeIcons(config);
        expect(tables.base?.semantic.close).toEqual({
            viewBox: "0 0 24 24",
            paths: ["M19 6.41"],
            fallback: "×",
        });
        expect(tables.base?.components.snackbar?.close).toEqual({
            viewBox: "0 0 24 24",
            paths: ["M19 6.41"],
            fallback: "×",
        });
        expect(tables.base?.components.snackbar?.badge).toEqual({
            viewBox: "0 0 16 16",
            paths: ["M0 0", "M1 1"],
        });
        expect(tables.compact?.components.snackbar?.close).toEqual({
            viewBox: "0 0 24 24",
            paths: ["M2 2"],
            fallback: "x",
        });
    });
});
