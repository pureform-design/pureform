import {
    mkdirSync,
    mkdtempSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { findUsage, scanPackageUsage } from "./index";
import { createManifestResolver } from "./manifest";

const tempDirs: string[] = [];

const makeApp = (files: Record<string, string | object>): string => {
    const dir = mkdtempSync(join(tmpdir(), "pureform-manifest-"));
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

describe("consumer manifest resolution", () => {
    it("merges subpath-specific components, variants, and tokens from pureform.usage.json", () => {
        const root = makeApp({
            "src/App.tsx": `
                import { Button } from "@pureform/solid-web/button";
                import { MdxCard } from "@example/mdx";
                export const App = () => <><Button variant="filled" /><MdxCard /></>;
            `,
            "node_modules/@example/mdx/package.json": {
                name: "@example/mdx",
                type: "module",
                exports: {
                    ".": { import: "./dist/index.jsx" },
                    "./docs": { import: "./dist/docs.jsx" },
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            },
            "node_modules/@example/mdx/dist/pureform.usage.json": {
                schemaVersion: 1,
                exports: {
                    ".": {
                        components: ["card", "text"],
                        variants: { card: { variant: ["outlined"] } },
                        tokens: {
                            vars: ["pf-colors-primary"],
                            keepTokens: ["radii.medium"],
                        },
                    },
                    "./docs": {
                        components: ["accordion", "tabs"],
                    },
                },
            },
        });

        const result = findUsage(root, join(root, ".pureform"), {
            tokens: "safe",
        });

        expect(result.warnings).toEqual([]);
        expect(result.usage?.components).toEqual([
            "button",
            "card",
            "ripple",
            "text",
        ]);
        expect(result.usage?.variants?.["button"]?.["variant"]).toEqual([
            "filled",
        ]);
        expect(result.usage?.variants?.["card"]).toEqual({
            variant: ["outlined"],
        });
        expect(result.usage?.appVars).toContain("pf-colors-primary");
        expect(result.usage?.keepTokens).toEqual(["radii.medium"]);
    });

    it("resolves transitive packages with cycle protection and widens overlapping variants", () => {
        const root = makeApp({
            "src/App.tsx": `
                import { Button } from "@pureform/solid-web/button";
                import { DocsShell } from "@example/docs";
                export const App = () => <><Button variant="filled" /><DocsShell /></>;
            `,
            "node_modules/@example/docs/package.json": {
                name: "@example/docs",
                type: "module",
                exports: {
                    ".": { import: "./dist/index.jsx" },
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            },
            "node_modules/@example/docs/dist/pureform.usage.json": {
                schemaVersion: 1,
                exports: {
                    ".": {
                        components: ["button", "doc-callout"],
                        packages: ["@example/mdx/docs", "@example/cycle-a"],
                    },
                },
            },
            "node_modules/@example/mdx/package.json": {
                name: "@example/mdx",
                type: "module",
                exports: {
                    "./docs": { import: "./dist/docs.jsx" },
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            },
            "node_modules/@example/mdx/dist/pureform.usage.json": {
                schemaVersion: 1,
                exports: {
                    "./docs": {
                        components: ["accordion", "tabs"],
                        variants: { tabs: { variant: ["primary"] } },
                    },
                },
            },
            "node_modules/@example/cycle-a/package.json": {
                name: "@example/cycle-a",
                type: "module",
                exports: {
                    ".": { import: "./dist/index.js" },
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            },
            "node_modules/@example/cycle-a/dist/pureform.usage.json": {
                schemaVersion: 1,
                exports: {
                    ".": {
                        components: ["divider"],
                        packages: ["@example/cycle-b"],
                    },
                },
            },
            "node_modules/@example/cycle-b/package.json": {
                name: "@example/cycle-b",
                type: "module",
                exports: {
                    ".": { import: "./dist/index.js" },
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            },
            "node_modules/@example/cycle-b/dist/pureform.usage.json": {
                schemaVersion: 1,
                exports: {
                    ".": {
                        components: ["skeleton"],
                        packages: ["@example/cycle-a"],
                    },
                },
            },
        });

        const result = findUsage(root, join(root, ".pureform"), {});
        expect(result.warnings).toEqual([]);
        expect(result.usage?.components).toEqual([
            "accordion",
            "button",
            "divider",
            "doc-callout",
            "ripple",
            "skeleton",
            "tabs",
        ]);
        // @example/docs keeps all variants of `button`, widening the app's `variant="filled"`.
        expect(result.usage?.variants).toEqual({
            tabs: { variant: ["primary"] },
        });
    });

    it("supports package.json#pureform.usage fallback and warns on unmigrated ESM-only Pureform libraries", () => {
        const root = makeApp({
            "src/App.tsx": `
                import { Fallback } from "@example/fallback";
                import { Legacy } from "@example/unmigrated";
                export const App = () => <><Fallback /><Legacy /></>;
            `,
            "node_modules/@example/fallback/package.json": {
                name: "@example/fallback",
                type: "module",
                pureform: { usage: "./dist/pureform.usage.json" },
                exports: {
                    ".": { import: "./dist/index.js" },
                },
            },
            "node_modules/@example/fallback/dist/pureform.usage.json": {
                schemaVersion: 1,
                exports: {
                    ".": { components: ["chip"] },
                },
            },
            "node_modules/@example/unmigrated/package.json": {
                name: "@example/unmigrated",
                type: "module",
                peerDependencies: { "@pureform/solid-web": "^0.1.0" },
                exports: {
                    ".": { import: "./dist/index.jsx" },
                },
            },
        });

        const result = findUsage(root, join(root, ".pureform"), {});
        expect(result.usage?.components).toEqual(["chip"]);
        expect(result.warnings).toHaveLength(1);
        expect(result.warnings[0]).toContain("@example/unmigrated");
        expect(result.warnings[0]).toContain("pureform.usage.json");
    });

    it("disables safe token pruning when a manifest declares runtimeTheme or dynamic tokens", () => {
        const root = makeApp({
            "src/App.tsx": `
                import { Dynamic } from "@example/runtime";
                export const App = () => <Dynamic />;
            `,
            "node_modules/@example/runtime/package.json": {
                name: "@example/runtime",
                type: "module",
                exports: {
                    ".": { import: "./dist/index.js" },
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            },
            "node_modules/@example/runtime/dist/pureform.usage.json": {
                schemaVersion: 1,
                exports: {
                    ".": {
                        components: ["card"],
                        tokens: { runtimeTheme: true },
                    },
                },
            },
        });

        const result = findUsage(root, join(root, ".pureform"), {
            tokens: "safe",
        });
        expect(result.usage?.pruneTokens).toBeUndefined();
        expect(result.warnings.some((w) => w.includes("runtime-theme"))).toBe(
            true,
        );
    });

    it("scans direct tokenVar() calls and supports prune.usage inline and manifest file escape hatches", () => {
        const root = makeApp({
            "src/App.tsx": `
                import { tokenVar } from "@pureform/styling-web/theme-vars";
                export const primary = tokenVar("colors.primary");
            `,
            "extra.usage.json": {
                schemaVersion: 1,
                exports: {
                    ".": {
                        components: ["dialog"],
                        tokens: { keepTokens: ["fonts.mono"] },
                        packages: ["@example/transitive-extra"],
                    },
                },
            },
            "node_modules/@example/transitive-extra/package.json": {
                name: "@example/transitive-extra",
                type: "module",
                exports: {
                    ".": { import: "./dist/index.js" },
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            },
            "node_modules/@example/transitive-extra/dist/pureform.usage.json": {
                schemaVersion: 1,
                exports: {
                    ".": {
                        components: ["badge"],
                        tokens: { vars: ["pf-colors-accent"] },
                    },
                },
            },
        });

        const result = findUsage(root, join(root, ".pureform"), {
            tokens: "safe",
            usage: ["extra.usage.json", { components: ["snackbar"] }],
        });
        expect(result.warnings).toEqual([]);
        expect(result.usage?.components).toEqual([
            "badge",
            "dialog",
            "snackbar",
        ]);
        expect(result.usage?.appVars).toEqual(["pf-colors-accent"]);
        expect(result.usage?.keepTokens).toEqual([
            "colors.primary",
            "fonts.mono",
        ]);
    });

    it("resolves import-only manifest exports, canonicalizes symlinked pnpm-style layouts, and falls back on malformed raw usage files", () => {
        const root = makeApp({
            "src/App.tsx": `
                import { A } from "@example/import-only";
                import { B } from "@example/symlink-a";
                export const App = () => <><A /><B /></>;
            `,
            "node_modules/@example/import-only/package.json": {
                name: "@example/import-only",
                type: "module",
                exports: {
                    ".": { import: "./dist/index.js" },
                    "./pureform.usage.json": {
                        import: "./dist/pureform.usage.json",
                    },
                },
            },
            "node_modules/@example/import-only/dist/pureform.usage.json": {
                schemaVersion: 1,
                exports: {
                    ".": { components: ["chip"] },
                },
            },
            ".store/a/node_modules/@example/symlink-a/package.json": {
                name: "@example/symlink-a",
                type: "module",
                pureform: { usage: "./dist/pureform.usage.json" },
            },
            ".store/a/node_modules/@example/symlink-a/dist/pureform.usage.json":
                {
                    schemaVersion: 1,
                    exports: {
                        ".": {
                            components: ["card"],
                            packages: ["@example/store-b"],
                        },
                    },
                },
            ".store/a/node_modules/@example/store-b/package.json": {
                name: "@example/store-b",
                type: "module",
                exports: {
                    ".": { import: "./dist/index.js" },
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            },
            ".store/a/node_modules/@example/store-b/dist/pureform.usage.json": {
                schemaVersion: 1,
                exports: {
                    ".": { components: ["tabs"] },
                },
            },
            "bad.usage.json": {
                components: ["card"],
                variants: { card: { variant: 42 } },
            },
            "bad-string-variant.usage.json": {
                components: ["card"],
                variants: { card: { variant: "outlined" } },
            },
            "node_modules/@example/cond-order/package.json": {
                name: "@example/cond-order",
                type: "module",
                exports: {
                    ".": { import: "./dist/index.js" },
                    "./pureform.usage.json": {
                        node: { import: "./dist/node.usage.json" },
                        import: "./dist/esm.usage.json",
                    },
                },
            },
            "node_modules/@example/cond-order/dist/node.usage.json": {
                schemaVersion: 1,
                exports: { ".": { components: ["dialog"] } },
            },
            "node_modules/@example/cond-order/dist/esm.usage.json": {
                schemaVersion: 1,
                exports: { ".": { components: ["button"] } },
            },
        });

        mkdirSync(join(root, "node_modules/@example"), { recursive: true });
        symlinkSync(
            join(root, ".store/a/node_modules/@example/symlink-a"),
            join(root, "node_modules/@example/symlink-a"),
            "dir",
        );

        const resolved = findUsage(root, join(root, ".pureform"), {});
        expect(resolved.usage?.components).toEqual(["card", "chip", "tabs"]);

        // Conditional exports preserve both the `node.import` and browser `import` manifests.
        const condResolver = createManifestResolver();
        condResolver.resolve(
            "@example/cond-order",
            join(root, "src/index.tsx"),
        );
        expect(
            condResolver
                .result()
                .usages.flatMap((u) => u.components)
                .sort(),
        ).toEqual(["button", "dialog"]);

        const fallback = findUsage(root, join(root, ".pureform"), {
            usage: ["bad.usage.json"],
        });
        expect(fallback.usage).toBeUndefined();
        expect(fallback.warnings.length).toBeGreaterThan(0);

        const stringVariantFallback = findUsage(root, join(root, ".pureform"), {
            usage: ["bad-string-variant.usage.json"],
        });
        expect(stringVariantFallback.usage).toBeUndefined();
        expect(
            stringVariantFallback.warnings.some((w) => w.includes("variants")),
        ).toBe(true);
    });

    it("prefers import over require manifest exports, validates raw token arrays, and applies provider defaults to manifest-only components", () => {
        const root = makeApp({
            "src/index.tsx": `
                import { PureformProvider } from "@pureform/solid-web";
                import { DualExport } from "@example/dual-manifest";
                import { LibButton } from "@example/lib-button";
                export const App = () => (
                    <PureformProvider defaults={{ button: { variant: "tonal" } }}>
                        <DualExport />
                        <LibButton />
                    </PureformProvider>
                );
            `,
            "src/dynamic-defaults.tsx": `
                import { PureformProvider } from "@pureform/solid-web";
                import { LibButton } from "@example/lib-button";
                export const App = (defaults: Record<string, unknown>) => (
                    <PureformProvider defaults={defaults}>
                        <LibButton />
                    </PureformProvider>
                );
            `,
            "node_modules/@example/dual-manifest/package.json": {
                name: "@example/dual-manifest",
                type: "module",
                exports: {
                    ".": { import: "./dist/index.js" },
                    "./pureform.usage.json": {
                        require: "./dist/cjs.usage.json",
                        import: "./dist/esm.usage.json",
                    },
                },
            },
            "node_modules/@example/dual-manifest/dist/esm.usage.json": {
                schemaVersion: 1,
                exports: { ".": { components: ["dialog"] } },
            },
            "node_modules/@example/dual-manifest/dist/cjs.usage.json": {
                schemaVersion: 1,
                exports: { ".": { components: ["badge"] } },
            },
            "node_modules/@example/lib-button/package.json": {
                name: "@example/lib-button",
                type: "module",
                exports: {
                    ".": { import: "./dist/index.js" },
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            },
            "node_modules/@example/lib-button/dist/pureform.usage.json": {
                schemaVersion: 1,
                exports: {
                    ".": {
                        components: ["button"],
                        variants: { button: { variant: [], "*": [] } },
                    },
                },
            },
            "bad-keep-tokens.usage.json": {
                components: ["card"],
                keepTokens: [42],
            },
            "bad-app-vars.usage.json": {
                components: ["card"],
                appVars: [123],
            },
        });

        const staticRes = findUsage(root, join(root, ".pureform"), {
            include: ["src/index.tsx"],
        });
        expect(staticRes.usage?.components).toEqual(["button", "dialog"]);
        expect(staticRes.usage?.variants?.button?.variant).toEqual(["tonal"]);

        const dynamicRes = findUsage(root, join(root, ".pureform"), {
            include: ["src/dynamic-defaults.tsx"],
        });
        expect(dynamicRes.usage?.components).toEqual(["button"]);
        expect(dynamicRes.usage?.variants).toEqual({});

        for (const [file, field] of [
            ["bad-keep-tokens.usage.json", "keepTokens"],
            ["bad-app-vars.usage.json", "appVars"],
        ] as const) {
            const bad = findUsage(root, join(root, ".pureform"), {
                include: ["src/index.tsx"],
                usage: [file],
            });
            expect(bad.usage).toBeUndefined();
            expect(bad.warnings.some((w) => w.includes(field))).toBe(true);
        }
    });

    it("unions node and browser conditional manifests, applies provider defaults to explicit prune.usage, and preserves deferred transitive defaults", () => {
        const libARoot = makeApp({
            "package.json": {
                name: "@example/lib-a",
                type: "module",
                exports: { ".": "./src/index.tsx" },
                peerDependencies: { "@example/lib-b": "*" },
            },
            "src/index.tsx": `
                import { PureformProvider } from "@pureform/solid-web";
                import { LibBButton } from "@example/lib-b";
                export const Shell = () => (
                    <PureformProvider defaults={{ button: { variant: "tonal" } }}>
                        <LibBButton />
                    </PureformProvider>
                );
            `,
            "node_modules/@example/lib-b/package.json": {
                name: "@example/lib-b",
                type: "module",
                exports: {
                    ".": "./dist/index.js",
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            },
            "node_modules/@example/lib-b/dist/pureform.usage.json": {
                schemaVersion: 1,
                exports: {
                    ".": {
                        components: ["button"],
                        variants: { button: { variant: [], "*": [] } },
                    },
                },
            },
        });
        const libAScan = scanPackageUsage({ root: libARoot });
        expect(libAScan.manifest.exports["."]?.packages).toEqual([
            "@example/lib-b",
        ]);
        expect(libAScan.manifest.exports["."]?.defaults).toEqual({
            button: { variant: ["tonal"] },
        });

        const appRoot = makeApp({
            "src/index.tsx": `
                import { PureformProvider } from "@pureform/solid-web";
                import { TargetSplit } from "@example/target-split";
                import { Shell } from "@example/lib-a";
                export const App = () => (
                    <PureformProvider defaults={{ card: { variant: "outlined" } }}>
                        <TargetSplit />
                        <Shell />
                    </PureformProvider>
                );
            `,
            "src/dynamic.tsx": `
                import { PureformProvider } from "@pureform/solid-web";
                export const App = (defaults: Record<string, unknown>) => (
                    <PureformProvider defaults={defaults} />
                );
            `,
            "node_modules/@example/target-split/package.json": {
                name: "@example/target-split",
                type: "module",
                exports: {
                    ".": "./dist/index.js",
                    "./pureform.usage.json": {
                        node: { require: "./dist/node.usage.json" },
                        browser: { import: "./dist/browser.usage.json" },
                    },
                },
            },
            "node_modules/@example/target-split/dist/node.usage.json": {
                schemaVersion: 1,
                exports: { ".": { components: ["badge"] } },
            },
            "node_modules/@example/target-split/dist/browser.usage.json": {
                schemaVersion: 1,
                exports: { ".": { components: ["dialog"] } },
            },
            "node_modules/@example/lib-a/package.json": {
                name: "@example/lib-a",
                type: "module",
                exports: {
                    ".": "./dist/index.js",
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            },
            "node_modules/@example/lib-a/dist/pureform.usage.json":
                libAScan.manifest,
            "node_modules/@example/lib-b/package.json": {
                name: "@example/lib-b",
                type: "module",
                exports: {
                    ".": "./dist/index.js",
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            },
            "node_modules/@example/lib-b/dist/pureform.usage.json": {
                schemaVersion: 1,
                exports: {
                    ".": {
                        components: ["button"],
                        variants: { button: { variant: [], "*": [] } },
                    },
                },
            },
        });

        const res = findUsage(appRoot, join(appRoot, ".pureform"), {
            include: ["src/index.tsx"],
            usage: [
                {
                    components: ["card"],
                    variants: { card: { variant: [], "*": [] } },
                },
            ],
        });
        expect(res.usage?.components).toEqual([
            "badge",
            "button",
            "card",
            "dialog",
        ]);
        expect(res.usage?.variants?.button?.variant).toEqual(["tonal"]);
        expect(res.usage?.variants?.card?.variant).toEqual(["outlined"]);

        const dynRes = findUsage(appRoot, join(appRoot, ".pureform"), {
            include: ["src/dynamic.tsx"],
            usage: [
                {
                    components: ["card"],
                    variants: { card: { variant: [], "*": [] } },
                },
            ],
        });
        expect(dynRes.usage?.components).toEqual(["card"]);
        expect(dynRes.usage?.variants).toEqual({});
    });

    it("prunes library components and forwarded variants per JSX call site using per-symbol manifests", () => {
        const libRoot = makeApp({
            "package.json": {
                name: "@example/ui",
                type: "module",
                exports: { ".": "./src/index.ts" },
            },
            "src/index.ts": `
                export { ActionCard } from "./action-card";
                export { UnusedModal } from "./unused-modal";
            `,
            "src/action-card.tsx": `
                import { Card } from "@pureform/react-web/card";
                import { Button } from "@pureform/react-web/button";
                import { Dialog } from "@pureform/react-web/dialog";
                import { Tooltip } from "@pureform/react-web/tooltip";

                export function ActionCard({
                    variant,
                    onAction,
                    actionVariant,
                    confirmAction,
                    hint,
                }: any) {
                    return (
                        <Card variant={variant}>
                            {onAction && <Button variant={actionVariant}>Go</Button>}
                            {confirmAction && <Dialog open>Sure?</Dialog>}
                            {hint && <Tooltip content={hint} />}
                        </Card>
                    );
                }
            `,
            "src/unused-modal.tsx": `
                import { BottomSheet } from "@pureform/react-web/bottom-sheet";
                export const UnusedModal = () => <BottomSheet>Hi</BottomSheet>;
            `,
        });

        const libManifest = scanPackageUsage({ root: libRoot }).manifest;

        const appRoot = makeApp({
            "node_modules/@example/ui/package.json": {
                name: "@example/ui",
                type: "module",
                exports: {
                    ".": "./dist/index.js",
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            },
            "node_modules/@example/ui/dist/pureform.usage.json": libManifest,
            "src/minimal.tsx": `
                import { ActionCard } from "@example/ui";
                export const App = () => <ActionCard variant="outlined" />;
            `,
            "src/with-action.tsx": `
                import { ActionCard } from "@example/ui";
                export const App = () => (
                    <ActionCard variant="filled" onAction={() => {}} actionVariant="tonal" />
                );
            `,
            "src/with-confirm.tsx": `
                import * as UI from "@example/ui";
                export const App = () => <UI.ActionCard confirmAction />;
            `,
            "src/with-spread.tsx": `
                import { ActionCard } from "@example/ui";
                export const App = (props: any) => <ActionCard {...props} />;
            `,
            "src/value-ref.tsx": `
                import { ActionCard } from "@example/ui";
                export const list = [ActionCard];
            `,
        });

        const minimal = findUsage(appRoot, join(appRoot, ".pureform"), {
            include: ["src/minimal.tsx"],
        });
        expect(minimal.usage?.components).toEqual(["card", "ripple"]);
        expect(minimal.usage?.variants?.card?.variant).toEqual(["outlined"]);

        const withAction = findUsage(appRoot, join(appRoot, ".pureform"), {
            include: ["src/with-action.tsx"],
        });
        expect(withAction.usage?.components).toEqual([
            "button",
            "card",
            "ripple",
        ]);
        expect(withAction.usage?.variants?.card?.variant).toEqual(["filled"]);
        expect(withAction.usage?.variants?.button?.variant).toEqual(["tonal"]);

        const withConfirm = findUsage(appRoot, join(appRoot, ".pureform"), {
            include: ["src/with-confirm.tsx"],
        });
        expect(withConfirm.usage?.components).toEqual([
            "card",
            "dialog",
            "ripple",
            "scrim",
        ]);

        const withSpread = findUsage(appRoot, join(appRoot, ".pureform"), {
            include: ["src/with-spread.tsx"],
        });
        expect(withSpread.usage?.components).toEqual([
            "button",
            "card",
            "dialog",
            "ripple",
            "scrim",
            "tooltip",
        ]);
        expect(withSpread.usage?.variants?.card?.variant).toBeUndefined();
        expect(withSpread.usage?.variants?.button?.variant).toBeUndefined();

        const valueRef = findUsage(appRoot, join(appRoot, ".pureform"), {
            include: ["src/value-ref.tsx"],
        });
        expect(valueRef.usage?.components).toEqual([
            "button",
            "card",
            "dialog",
            "ripple",
            "scrim",
            "tooltip",
        ]);
    });
});
