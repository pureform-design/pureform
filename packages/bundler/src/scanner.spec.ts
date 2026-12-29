import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { parseUsageManifest } from "@pureform/generate";
import { build } from "vite";
import { afterEach, describe, expect, it } from "vitest";

import { findUsage, scanPackageUsage } from "./prune";
import { pureformScanner } from "./vite";

const tempDirs: string[] = [];

const makeDir = (files: Record<string, string | object>): string => {
    const dir = mkdtempSync(join(tmpdir(), "pureform-scanner-"));
    tempDirs.push(dir);
    for (const [rel, content] of Object.entries(files)) {
        const full = join(dir, rel);
        mkdirSync(dirname(full), { recursive: true });
        writeFileSync(
            full,
            typeof content === "string"
                ? content
                : JSON.stringify(content, null, 2),
        );
    }
    return dir;
};

afterEach(() => {
    while (tempDirs.length > 0) {
        rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
});

describe("scanPackageUsage", () => {
    it("scans each subpath independently, records transitive Pureform packages, and honors keep/exclude", () => {
        const root = makeDir({
            "package.json": {
                name: "@example/docs",
                type: "module",
                exports: {
                    ".": { import: "./dist/index.mjs" },
                    "./provider": { import: "./dist/provider.mjs" },
                    "./mdx": { types: "./mdx.d.ts" },
                },
            },
            "src/index.tsx": `
                import { Card } from "@pureform/solid-web/card";
                import { MdxDocs } from "@example/mdx/docs";
                import { useDocsClass } from "./styling";
                export const DocPage = () => <><Card variant="outlined" class={useDocsClass("doc-callout")} /><MdxDocs /></>;
                export const color = "var(--pf-colors-primary)";
            `,
            "src/provider.tsx": `
                import { tokenVar } from "@pureform/styling-web/theme-vars";
                export const surface = tokenVar("colors.surface");
            `,
            "src/styling.ts": `
                import { useRegistry } from "@pureform/solid-web";
                export const useDocsClass = (name: string) => {
                    const registry = useRegistry();
                    return registry.entry(name);
                };
            `,
            "node_modules/@example/mdx/package.json": {
                name: "@example/mdx",
                type: "module",
                exports: {
                    "./docs": { import: "./dist/docs.mjs" },
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            },
            "node_modules/@example/mdx/dist/pureform.usage.json": {
                schemaVersion: 1,
                exports: { "./docs": { components: ["tabs"] } },
            },
        });

        // Without exclude, strict mode throws with actionable guidance.
        expect(() => scanPackageUsage({ root })).toThrow(/exclude/i);

        // With exclude + keep, each subpath is isolated cleanly.
        const result = scanPackageUsage({
            root,
            exclude: ["src/styling.ts"],
            keep: { ".": ["doc-callout"] },
        });
        expect(result.warnings).toEqual([]);
        expect(Object.keys(result.manifest.exports)).toEqual([
            ".",
            "./provider",
        ]);
        expect(result.manifest.exports["."]).toEqual({
            components: ["card", "doc-callout", "ripple"],
            variants: {
                card: {
                    actionsAlign: [],
                    variant: ["outlined"],
                    width: [],
                },
            },
            tokens: { vars: ["pf-colors-primary"] },
            packages: ["@example/mdx/docs"],
        });
        expect(result.manifest.exports["./provider"]).toEqual({
            components: [],
            tokens: { keepTokens: ["colors.surface"] },
        });
    });
});

describe("pureformScanner Vite plugin", () => {
    it("emits pureform.usage.json from build.lib.entry and round-trips into consumer findUsage", async () => {
        const workspace = makeDir({
            "lib/package.json": {
                name: "@example/ui-lib",
                type: "module",
                exports: {
                    ".": { import: "./dist/index.mjs" },
                    "./docs": { import: "./dist/docs.mjs" },
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            },
            "lib/src/index.tsx": `
                import { Card } from "@pureform/solid-web/card";
                export const InfoCard = () => <Card variant="outlined" />;
            `,
            "lib/src/docs.tsx": `
                import { Tabs } from "@pureform/solid-web/tabs";
                export const DocTabs = () => <Tabs />;
            `,
            "app/src/main.tsx": `
                import { Button } from "@pureform/solid-web/button";
                import { InfoCard } from "@example/ui-lib";
                export const App = () => <><Button variant="filled" /><InfoCard /></>;
            `,
        });

        const libRoot = join(workspace, "lib");
        const appRoot = join(workspace, "app");

        await build({
            root: libRoot,
            logLevel: "silent",
            plugins: [pureformScanner()],
            build: {
                outDir: "dist",
                emptyOutDir: true,
                lib: {
                    entry: {
                        index: "src/index.tsx",
                        docs: "src/docs.tsx",
                    },
                    formats: ["es"],
                    fileName: (_format, entryName) => `${entryName}.mjs`,
                },
                rollupOptions: {
                    external: [/^@pureform\//, /^react\//],
                },
            },
        });

        const manifestPath = join(libRoot, "dist/pureform.usage.json");
        expect(existsSync(manifestPath)).toBe(true);
        const manifest = parseUsageManifest(
            JSON.parse(readFileSync(manifestPath, "utf8")),
        );
        expect(manifest.exports["."]?.components).toEqual(["card", "ripple"]);
        expect(manifest.exports["./docs"]?.components).toContain("tabs");
        expect(manifest.exports["./docs"]?.components).not.toContain("card");

        // Install the built library into app/node_modules/@example/ui-lib and run consumer findUsage.
        const installedDir = join(appRoot, "node_modules/@example/ui-lib");
        mkdirSync(join(installedDir, "dist"), { recursive: true });
        writeFileSync(
            join(installedDir, "package.json"),
            readFileSync(join(libRoot, "package.json")),
        );
        writeFileSync(
            join(installedDir, "dist/pureform.usage.json"),
            readFileSync(manifestPath),
        );

        const consumer = findUsage(appRoot, join(appRoot, ".pureform"), {});
        expect(consumer.warnings).toEqual([]);
        expect(consumer.usage?.components).toEqual([
            "button",
            "card",
            "ripple",
        ]);
        expect(consumer.usage?.variants?.["card"]?.["variant"]).toEqual([
            "outlined",
        ]);
    });

    it("supports custom usageOutputPath", async () => {
        const libRoot = makeDir({
            "package.json": { name: "@example/custom-out", type: "module" },
            "src/index.tsx": `
                import { Text } from "@pureform/solid-web/text";
                export const Label = () => <Text />;
            `,
        });

        await build({
            root: libRoot,
            logLevel: "silent",
            plugins: [
                pureformScanner({
                    usageOutputPath: "meta/pureform.usage.json",
                }),
            ],
            build: {
                outDir: "dist",
                emptyOutDir: true,
                lib: {
                    entry: "src/index.tsx",
                    formats: ["es"],
                    fileName: () => "index.mjs",
                },
                rollupOptions: {
                    external: [/^@pureform\//, /^react\//],
                },
            },
        });

        expect(existsSync(join(libRoot, "dist/meta/pureform.usage.json"))).toBe(
            true,
        );
    });

    it("throws on nonexistent entry files and ignores root condition keys in package.json#exports", () => {
        const root = makeDir({
            "package.json": {
                name: "@example/cond-exports",
                type: "module",
                exports: {
                    solid: "./dist/solid.js",
                    default: "./dist/index.js",
                },
            },
            "src/solid.ts": `export const helper = true;`,
            "src/index.tsx": `
                import { Text } from "@pureform/solid-web/text";
                export const Label = () => <Text />;
            `,
        });

        const derived = scanPackageUsage({ root });
        expect(Object.keys(derived.manifest.exports)).toEqual(["."]);
        expect(derived.manifest.exports["."]?.components).toEqual(["text"]);

        expect(() =>
            scanPackageUsage({
                root,
                entries: { ".": "src/does-not-exist.tsx" },
            }),
        ).toThrow(/does not exist/);
    });

    it("collects imported CSS vars, detects prefixed dynamic vars, preserves explicit subpaths, and keeps explicit tokens on strict:false bailout", () => {
        const root = makeDir({
            "src/docs/index.tsx": `
                import "./styles.css";
                import { Text } from "@pureform/solid-web/text";
                export const read = (name: string) =>
                    getComputedStyle(document.documentElement).getPropertyValue("--colors-" + name);
                export const Doc = () => <Text />;
            `,
            "src/docs/styles.css": `
                @import "./nested.css";
                @import url(./unquoted.css);
                .doc { color: var(--pf-colors-primary); }
            `,
            "src/docs/nested.css": `
                .nested { border-radius: var(--pf-radii-md); }
            `,
            "src/docs/unquoted.css": `
                .unquoted { gap: var(--pf-spacing-sm); }
            `,
            "src/dynamic.tsx": `
                import { useRegistry } from "@pureform/solid-web";
                export const Bad = (name: string) => {
                    const reg = useRegistry();
                    return reg.entry(name);
                };
            `,
        });

        const explicit = scanPackageUsage({
            root,
            entries: { "./docs/index": "src/docs/index.tsx" },
        });
        expect(Object.keys(explicit.manifest.exports)).toEqual([
            "./docs/index",
        ]);
        expect(explicit.manifest.exports["./docs/index"]?.tokens).toEqual({
            vars: [
                "colors-",
                "pf-colors-primary",
                "pf-radii-md",
                "pf-spacing-sm",
            ],
            dynamic: true,
        });

        const bailed = scanPackageUsage({
            root,
            entries: { ".": "src/dynamic.tsx" },
            keep: ["card"],
            keepTokens: ["colors.brand"],
            vars: ["pf-custom-var"],
            strict: false,
        });
        expect(bailed.warnings.length).toBe(1);
        expect(bailed.manifest.exports["."]).toEqual({
            components: ["card"],
            tokens: {
                vars: ["pf-custom-var"],
                keepTokens: ["colors.brand"],
            },
        });
    });
});
