import { describe, expect, it } from "vitest";

import {
    formatUsageManifest,
    manifestEntryToUsage,
    parseUsageManifest,
    USAGE_MANIFEST_VERSION,
} from "./manifest";

describe("parseUsageManifest", () => {
    it("parses, deduplicates, and sorts a valid v1 manifest", () => {
        const manifest = parseUsageManifest({
            schemaVersion: 1,
            exports: {
                "./docs": {
                    components: ["text", "card", "text"],
                    variants: {
                        card: { variant: ["outlined", "filled", "outlined"] },
                    },
                    tokens: {
                        vars: ["pf-colors-primary", "pf-colors-primary"],
                        keepTokens: ["radii.medium", "colors.primary"],
                        runtimeTheme: false,
                        dynamic: false,
                    },
                    packages: ["@pureform-mdx/core", "@pureform-mdx/core"],
                },
                ".": {
                    components: ["card"],
                },
            },
        });

        expect(manifest).toEqual({
            schemaVersion: USAGE_MANIFEST_VERSION,
            exports: {
                ".": { components: ["card"] },
                "./docs": {
                    components: ["card", "text"],
                    variants: { card: { variant: ["filled", "outlined"] } },
                    tokens: {
                        vars: ["pf-colors-primary"],
                        keepTokens: ["colors.primary", "radii.medium"],
                        runtimeTheme: false,
                        dynamic: false,
                    },
                    packages: ["@pureform-mdx/core"],
                },
            },
        });
    });

    it("rejects unsupported schemaVersion or malformed entries", () => {
        expect(() =>
            parseUsageManifest({ schemaVersion: 2, exports: {} }),
        ).toThrow(/schemaVersion/);
        expect(() =>
            parseUsageManifest({
                schemaVersion: 1,
                exports: { ".": { components: [123] } },
            }),
        ).toThrow(/components/);
        expect(() =>
            parseUsageManifest({
                schemaVersion: 1,
                exports: { ".": { components: [], tokens: { vars: "nope" } } },
            }),
        ).toThrow(/tokens\.vars/);
    });
});

describe("formatUsageManifest & manifestEntryToUsage", () => {
    it("serializes deterministically with sorted keys and converts entries to Usage", () => {
        const text = formatUsageManifest({
            schemaVersion: 1,
            exports: {
                "./b": { components: ["text", "card"] },
                ".": {
                    components: ["button"],
                    variants: { button: { variant: ["tonal", "filled"] } },
                    tokens: {
                        vars: ["colors-primary"],
                        keepTokens: ["colors.primary"],
                    },
                },
            },
        });
        expect(text.endsWith("\n")).toBe(true);
        const parsed = parseUsageManifest(JSON.parse(text));
        expect(Object.keys(parsed.exports)).toEqual([".", "./b"]);
        expect(manifestEntryToUsage(parsed.exports["."]!)).toEqual({
            components: ["button"],
            variants: { button: { variant: ["filled", "tonal"] } },
            appVars: ["colors-primary"],
            keepTokens: ["colors.primary"],
        });
    });

    it("parses and deterministically formats entry defaults", () => {
        const formatted = formatUsageManifest({
            schemaVersion: USAGE_MANIFEST_VERSION,
            exports: {
                ".": {
                    components: [],
                    defaults: { button: { variant: ["tonal", "filled"] } },
                    packages: ["@example/lib-b"],
                },
                "./dynamic": {
                    components: [],
                    defaults: "*",
                },
            },
        });
        const parsed = parseUsageManifest(JSON.parse(formatted));
        expect(parsed.exports["."]?.defaults).toEqual({
            button: { variant: ["filled", "tonal"] },
        });
        expect(parsed.exports["./dynamic"]?.defaults).toBe("*");
        expect(() =>
            parseUsageManifest({
                schemaVersion: USAGE_MANIFEST_VERSION,
                exports: { ".": { components: [], defaults: "bad" } },
            }),
        ).toThrow(/defaults/);
    });

    it("parses, validates, and deterministically formats per-symbol summaries", () => {
        const formatted = formatUsageManifest({
            schemaVersion: USAGE_MANIFEST_VERSION,
            exports: {
                ".": {
                    components: ["button", "card", "dialog", "ripple", "scrim"],
                    symbols: {
                        Zeta: {
                            always: { components: ["card"] },
                            full: { components: ["card"] },
                            opaque: true,
                        },
                        ActionCard: {
                            always: {
                                components: ["card", "ripple"],
                                variants: { card: { variant: ["outlined"] } },
                            },
                            when: [
                                {
                                    when: {
                                        kind: "truthy",
                                        prop: "confirmAction",
                                    },
                                    use: {
                                        components: [
                                            "scrim",
                                            "dialog",
                                            "dialog",
                                        ],
                                    },
                                    forward: [
                                        {
                                            prop: "actionVariant",
                                            component: "button",
                                            group: "variant",
                                        },
                                    ],
                                },
                                {
                                    when: {
                                        kind: "equals",
                                        prop: "mode",
                                        values: ["b", "a", "b"],
                                    },
                                    use: {
                                        components: ["button"],
                                        packages: ["@example/ext"],
                                    },
                                },
                            ],
                            forward: [
                                {
                                    prop: "variant",
                                    component: "card",
                                    group: "variant",
                                },
                                {
                                    prop: "variant",
                                    component: "card",
                                    group: "variant",
                                },
                            ],
                            full: {
                                components: [
                                    "scrim",
                                    "button",
                                    "card",
                                    "dialog",
                                    "ripple",
                                ],
                            },
                        },
                    },
                },
            },
        });

        const parsed = parseUsageManifest(JSON.parse(formatted));
        expect(Object.keys(parsed.exports["."]!.symbols!)).toEqual([
            "ActionCard",
            "Zeta",
        ]);
        expect(parsed.exports["."]!.symbols!["ActionCard"]).toEqual({
            always: {
                components: ["card", "ripple"],
                variants: { card: { variant: ["outlined"] } },
            },
            when: [
                {
                    when: { kind: "truthy", prop: "confirmAction" },
                    use: { components: ["dialog", "scrim"] },
                    forward: [
                        {
                            prop: "actionVariant",
                            component: "button",
                            group: "variant",
                        },
                    ],
                },
                {
                    when: { kind: "equals", prop: "mode", values: ["a", "b"] },
                    use: {
                        components: ["button"],
                        packages: ["@example/ext"],
                    },
                },
            ],
            forward: [{ prop: "variant", component: "card", group: "variant" }],
            full: {
                components: ["button", "card", "dialog", "ripple", "scrim"],
            },
        });
        expect(parsed.exports["."]!.symbols!["Zeta"]?.opaque).toBe(true);

        expect(() =>
            parseUsageManifest({
                schemaVersion: USAGE_MANIFEST_VERSION,
                exports: {
                    ".": {
                        components: [],
                        symbols: {
                            Bad: {
                                always: { components: [] },
                                full: { components: [] },
                                when: [
                                    {
                                        when: { kind: "unknown", prop: "x" },
                                        use: { components: [] },
                                    },
                                ],
                            },
                        },
                    },
                },
            }),
        ).toThrow(/kind/);
    });

    it("parses, validates, and deterministically formats exported wrappers", () => {
        const formatted = formatUsageManifest({
            schemaVersion: USAGE_MANIFEST_VERSION,
            exports: {
                ".": {
                    components: ["card"],
                    wrappers: {
                        useDocsSlots: {
                            params: { 0: "component", 1: "selection" },
                            defaultSelection: "defaults",
                            keep: ["text", "card", "text"],
                            keepTokens: ["radii.*", "colors.primary"],
                        },
                        DocsBox: {
                            props: {
                                size: { kind: "variant", group: "size" },
                                entry: "component",
                                tone: {
                                    kind: "variant",
                                    group: "variant",
                                    component: "button",
                                },
                            },
                            optionsArg: 0,
                        },
                        useMdxTokens: {
                            safe: true,
                            dynamicTokens: false,
                        },
                    },
                },
            },
        });

        const parsed = parseUsageManifest(JSON.parse(formatted));
        expect(Object.keys(parsed.exports["."]!.wrappers!)).toEqual([
            "DocsBox",
            "useDocsSlots",
            "useMdxTokens",
        ]);
        expect(parsed.exports["."]!.wrappers!["useDocsSlots"]).toEqual({
            params: { 0: "component", 1: "selection" },
            defaultSelection: "defaults",
            keep: ["card", "text"],
            keepTokens: ["colors.primary", "radii.*"],
        });
        expect(parsed.exports["."]!.wrappers!["DocsBox"]).toEqual({
            props: {
                entry: "component",
                size: { kind: "variant", group: "size" },
                tone: {
                    kind: "variant",
                    group: "variant",
                    component: "button",
                },
            },
            optionsArg: 0,
        });
        expect(parsed.exports["."]!.wrappers!["useMdxTokens"]).toEqual({
            safe: true,
            dynamicTokens: false,
        });

        expect(() =>
            parseUsageManifest({
                schemaVersion: USAGE_MANIFEST_VERSION,
                exports: {
                    ".": {
                        components: [],
                        wrappers: {
                            Bad: { params: { 0: "invalid-symbol" } },
                        },
                    },
                },
            }),
        ).toThrow(/grammar symbol/);

        expect(() =>
            parseUsageManifest({
                schemaVersion: USAGE_MANIFEST_VERSION,
                exports: {
                    ".": {
                        components: [],
                        wrappers: {
                            Bad: { params: { "-1": "component" } },
                        },
                    },
                },
            }),
        ).toThrow(/non-negative integer/);

        expect(() =>
            parseUsageManifest({
                schemaVersion: USAGE_MANIFEST_VERSION,
                exports: {
                    ".": {
                        components: [],
                        wrappers: {
                            Bad: { defaultSelection: "weird" },
                        },
                    },
                },
            }),
        ).toThrow(/defaultSelection/);
    });
});
