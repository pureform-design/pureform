import { describe, expect, it } from "vitest";

import { hex, icon, iconRef } from "./ast";
import type { StyleMap } from "./ast";
import {
    defineComponent,
    defineConfig,
    defineSlotComponent,
    iconDeclaration,
    mergeConfigs,
    meta,
} from "./define";
import {
    AliasCycleError,
    ConfigPathError,
    SlotConditionError,
    resolveIcon,
    validateConfig,
} from "./path";
import { typed } from "./typed";
import type { CoreConfig } from "./types";

const baseIcons = {
    close: icon("M19 6.41L17.59 5", { fallback: "×" }),
    check: icon("M9 16.17L4.83 12", {
        viewBox: "0 0 24 24",
        filledPath: "M9 16.17L4.83 12Z",
        fallback: "✓",
    }),
    confirm: iconRef("check"),
};

const makeConfig = (overrides: Partial<CoreConfig> = {}): CoreConfig => ({
    tokens: { colors: { primary: hex("#6750a4") } },
    semanticTokens: {},
    icons: baseIcons,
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
    ...overrides,
});

describe("icon AST and typed helpers", () => {
    it("constructs IconNode and IconRefNode", () => {
        expect(icon("M0 0")).toEqual({ type: "icon", path: "M0 0" });
        expect(
            icon(["M0 0", "M1 1"], { viewBox: "0 0 16 16", fallback: "+" }),
        ).toEqual({
            type: "icon",
            path: ["M0 0", "M1 1"],
            viewBox: "0 0 16 16",
            fallback: "+",
        });
        expect(iconRef("close")).toEqual({ type: "iconRef", name: "close" });
    });

    it("keeps IconNode and IconRefNode disjoint from StyleMap", () => {
        const style: StyleMap = {
            // @ts-expect-error IconNode is not a ValueNode
            color: icon("M0 0"),
            // @ts-expect-error IconRefNode is not a ValueNode
            backgroundColor: iconRef("close"),
        };
        expect(style).toBeDefined();
    });

    it("types pf.icon() against config.icons and passes icons through slotComponent", () => {
        const vocab = {
            tokens: { colors: { primary: hex("#6750a4") } },
            semanticTokens: {},
            icons: baseIcons,
        };
        const pf = typed(vocab);
        expect(pf.icon("close")).toEqual(iconRef("close"));
        // @ts-expect-error unknown icon name
        pf.icon("nonexistent");

        const snackbar = pf.slotComponent({
            name: "snackbar",
            slots: ["root", "close"],
            icons: {
                close: { value: pf.icon("close"), slot: "close" },
                // @ts-expect-error unknown slot name
                bad: { value: pf.icon("check"), slot: "ghost" },
            },
            recipe: () => ({ base: { root: {}, close: {} } }),
        });
        expect(snackbar.icons?.close).toEqual({
            value: iconRef("close"),
            slot: "close",
        });
    });

    it("normalizes ComponentIconEntry via iconDeclaration", () => {
        expect(iconDeclaration(iconRef("close"))).toEqual({
            value: iconRef("close"),
        });
        expect(
            iconDeclaration(
                meta(
                    { value: iconRef("close"), slot: "close", mirror: true },
                    {
                        description: "Dismiss",
                    },
                ),
            ),
        ).toEqual({
            value: iconRef("close"),
            slot: "close",
            mirror: true,
        });
    });
});

describe("icon resolution, validation, and merging", () => {
    it("resolves chained icon refs and theme overrides", () => {
        const cfg = makeConfig();
        expect(resolveIcon(cfg, iconRef("confirm"))).toEqual(baseIcons.check);

        const themeCheck = icon("M1 1", { fallback: "✔" });
        expect(
            resolveIcon(cfg, iconRef("confirm"), { check: themeCheck }),
        ).toEqual(themeCheck);
    });

    it("validates valid base and theme icon declarations", () => {
        const cfg = makeConfig({
            themes: {
                compact: {
                    icons: {
                        close: icon("M2 2", { fallback: "x" }),
                        closeAlias: iconRef("close"),
                    },
                    components: {
                        snackbar: {
                            icons: {
                                close: {
                                    value: iconRef("closeAlias"),
                                    slot: "close",
                                },
                            },
                        },
                    },
                },
            },
        });
        expect(() => defineConfig(cfg)).not.toThrow();
    });

    it("rejects missing icon references", () => {
        const cfg = makeConfig({
            components: {
                button: defineComponent({
                    name: "button",
                    icons: { trailing: iconRef("missing") },
                    recipe: { base: {} },
                }),
            },
        });
        expect(() => validateConfig(cfg)).toThrow(ConfigPathError);
    });

    it("rejects icon reference cycles", () => {
        const cfg = makeConfig({
            icons: {
                a: iconRef("b"),
                b: iconRef("a"),
            },
        });
        expect(() => validateConfig(cfg)).toThrow(AliasCycleError);
    });

    it("rejects unknown slot names in component and theme icon declarations", () => {
        const badBase = makeConfig({
            components: {
                snackbar: defineSlotComponent({
                    name: "snackbar",
                    slots: ["root", "close"],
                    icons: {
                        close: {
                            value: iconRef("close"),
                            slot: "nope" as "close",
                        },
                    },
                    recipe: { base: { root: {}, close: {} } },
                }),
            },
        });
        expect(() => validateConfig(badBase)).toThrow(SlotConditionError);

        const badTheme = makeConfig({
            themes: {
                alt: {
                    components: {
                        snackbar: {
                            icons: {
                                close: {
                                    value: iconRef("close"),
                                    slot: "nope",
                                },
                            },
                        },
                    },
                },
            },
        });
        expect(() => validateConfig(badTheme)).toThrow(SlotConditionError);
    });

    it("replaces IconDeclaration atomically in mergeConfigs", () => {
        const base = makeConfig();
        const merged = mergeConfigs(base, {
            icons: {
                close: icon("M9 9", { fallback: "X" }),
            },
            themes: {
                brand: {
                    components: {
                        snackbar: {
                            icons: {
                                close: { value: icon("M0 0"), mirror: true },
                            },
                        },
                    },
                },
            },
        });
        expect(merged.icons?.close).toEqual(icon("M9 9", { fallback: "X" }));
        const mergedAgain = mergeConfigs(merged, {
            themes: {
                brand: {
                    components: {
                        snackbar: {
                            icons: {
                                close: iconRef("check"),
                            },
                        },
                    },
                },
            },
        });
        expect(
            mergedAgain.themes?.brand?.components?.snackbar?.icons?.close,
        ).toEqual(iconRef("check"));
    });

    it("merges icon dictionaries by key even when an icon is named 'value'", () => {
        const base = makeConfig({
            icons: {
                value: icon("M0 0"),
                close: icon("M1 1"),
            },
        });
        const merged = mergeConfigs(base, {
            icons: {
                check: icon("M2 2"),
            },
        });
        expect(merged.icons?.value).toEqual(icon("M0 0"));
        expect(merged.icons?.close).toEqual(icon("M1 1"));
        expect(merged.icons?.check).toEqual(icon("M2 2"));
    });

    it("uses own-property checks when resolving theme icons with prototype key names", () => {
        const config = makeConfig({
            icons: {
                constructor: icon("M0 0"),
            },
        });
        expect(resolveIcon(config, iconRef("constructor"), {})).toEqual(
            icon("M0 0"),
        );
    });
});
