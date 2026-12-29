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
});
