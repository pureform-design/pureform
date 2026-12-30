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

    it("emits per-symbol conditional rules, prop forwarding, barrel re-exports, and conservative fallbacks", () => {
        const root = makeDir({
            "package.json": {
                name: "@example/ui",
                type: "module",
                exports: {
                    ".": { import: "./dist/index.mjs" },
                },
            },
            "src/index.ts": `
                export { ActionCard } from "./action-card";
                export { SolidCard } from "./solid-card";
                export { MemoDialog } from "./memo-dialog";
                export { OpaqueCard } from "./opaque-card";
            `,
            "src/action-card.tsx": `
                import { Card } from "@pureform/react-web/card";
                import { Button } from "@pureform/react-web/button";
                import { Dialog } from "@pureform/react-web/dialog";
                import { Badge } from "@pureform/react-web/badge";

                export function ActionCard({
                    variant,
                    onAction,
                    actionVariant,
                    confirmAction,
                    status,
                    hideBadge,
                }: any) {
                    return (
                        <Card variant={variant}>
                            {onAction && <Button variant={actionVariant}>Go</Button>}
                            {confirmAction && <Dialog open>Confirm</Dialog>}
                            {status === "new" && <Badge />}
                            {!hideBadge && <Badge />}
                        </Card>
                    );
                }
            `,
            "src/solid-card.tsx": `
                import { Show, splitProps } from "solid-js";
                import { Card } from "@pureform/solid-web/card";
                import { Tooltip } from "@pureform/solid-web/tooltip";

                export const SolidCard = (props: any) => {
                    const [local] = splitProps(props, ["hint", "cardVariant"]);
                    return (
                        <Card variant={local.cardVariant}>
                            <Show when={local.hint}>
                                <Tooltip content={local.hint} />
                            </Show>
                        </Card>
                    );
                };
            `,
            "src/memo-dialog.tsx": `
                import React from "react";
                import { Dialog } from "@pureform/react-web/dialog";

                export const MemoDialog = React.memo(
                    React.forwardRef((props: any, _ref: any) => (
                        <Dialog open trigger={props.trigger} />
                    )),
                );
            `,
            "src/opaque-card.tsx": `
                import { Button } from "@pureform/react-web/button";
                export const OpaqueCard = () => {
                    const Comp = Button;
                    return <Comp />;
                };
            `,
        });

        const result = scanPackageUsage({ root });
        const symbols = result.manifest.exports["."]?.symbols;
        expect(symbols).toBeDefined();

        // ActionCard: `!hideBadge` falls back conservatively into `always` (badge).
        // `onAction`, `confirmAction`, and `status === "new"` become `when` rules.
        expect(symbols!["ActionCard"]?.always.components).toEqual([
            "badge",
            "card",
            "ripple",
        ]);
        expect(symbols!["ActionCard"]?.forward).toEqual([
            { prop: "variant", component: "card", group: "variant" },
        ]);
        expect(symbols!["ActionCard"]?.when).toEqual([
            {
                when: { kind: "equals", prop: "status", values: ["new"] },
                use: {
                    components: ["badge"],
                    variants: { badge: { placement: [], size: [] } },
                },
            },
            {
                when: { kind: "truthy", prop: "confirmAction" },
                use: { components: ["dialog", "scrim"] },
            },
            {
                when: { kind: "truthy", prop: "onAction" },
                use: {
                    components: ["button", "ripple"],
                    variants: {
                        button: {
                            color: [],
                            density: [],
                            secondaryIconPosition: [],
                            size: [],
                        },
                    },
                },
                forward: [
                    {
                        prop: "actionVariant",
                        component: "button",
                        group: "variant",
                    },
                ],
            },
        ]);

        // SolidCard: splitProps + <Show> + variant forward
        expect(symbols!["SolidCard"]?.always.components).toEqual([
            "card",
            "ripple",
        ]);
        expect(symbols!["SolidCard"]?.forward).toEqual([
            { prop: "cardVariant", component: "card", group: "variant" },
        ]);
        expect(symbols!["SolidCard"]?.when).toEqual([
            {
                when: { kind: "truthy", prop: "hint" },
                use: { components: ["tooltip"] },
            },
        ]);

        // MemoDialog: unwraps React.memo(React.forwardRef(...)) and lifts Dialog's conditional `trigger` rule
        expect(symbols!["MemoDialog"]?.always.components).toEqual([
            "dialog",
            "scrim",
        ]);
        expect(symbols!["MemoDialog"]?.when).toEqual([
            {
                when: { kind: "present", prop: "trigger" },
                use: { components: ["button", "ripple"] },
            },
        ]);

        // OpaqueCard: non-JSX value reference marks symbol opaque with full fallback
        expect(symbols!["OpaqueCard"]?.opaque).toBe(true);
        expect(symbols!["OpaqueCard"]?.always.components).toEqual([
            "button",
            "ripple",
        ]);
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

    it("resolves extensionless Sass/Less imports without applying them to CSS, gates tokens:false, and preserves tokenVar/packages on bailout", () => {
        const root = makeDir({
            "src/sass.tsx": `
                import "./theme.scss";
                export const x = 1;
            `,
            "src/theme.scss": `
                @import "./base";
                .theme { color: var(--pf-sass-main); }
            `,
            "src/_base.scss": `
                .base { color: var(--pf-sass-partial); }
            `,
            "src/less.tsx": `
                import "./theme.less";
                export const y = 1;
            `,
            "src/theme.less": `
                @import "./vars";
                @import "./ignored";
            `,
            "src/vars.less": `
                .vars { color: var(--pf-less-var); }
            `,
            "src/_ignored.less": `
                .ignored { color: var(--pf-less-underscore-should-not-match); }
            `,
            "src/plain.tsx": `
                import "./plain.css";
                export const z = 1;
            `,
            "src/plain.css": `
                @import "./base";
                .plain { color: var(--pf-plain-css); }
            `,
            "src/no-tokens.tsx": `
                import { tokenVar } from "@pureform/styling-web";
                export const read = (k: string) => [tokenVar("colors.primary"), tokenVar(k)];
            `,
            "src/bail-full.tsx": `
                import { useRegistry } from "@pureform/solid-web";
                import { tokenVar } from "@pureform/styling-web";
                import { Helper } from "@example/peer-lib";
                export const Dyn = (name: string, tok: string) => {
                    const reg = useRegistry();
                    return [reg.entry(name), tokenVar("colors.brand"), tokenVar(tok), Helper()];
                };
            `,
            "node_modules/@example/peer-lib/package.json": JSON.stringify({
                name: "@example/peer-lib",
                type: "module",
                exports: {
                    ".": "./index.js",
                    "./pureform.usage.json": "./pureform.usage.json",
                },
            }),
            "node_modules/@example/peer-lib/pureform.usage.json":
                JSON.stringify({
                    schemaVersion: 1,
                    exports: { ".": { components: ["dialog"] } },
                }),
        });

        const stylesRes = scanPackageUsage({
            root,
            entries: {
                "./sass": "src/sass.tsx",
                "./less": "src/less.tsx",
                "./plain": "src/plain.tsx",
            },
        });
        expect(stylesRes.manifest.exports["./sass"]?.tokens?.vars).toEqual([
            "pf-sass-main",
            "pf-sass-partial",
        ]);
        expect(stylesRes.manifest.exports["./less"]?.tokens?.vars).toEqual([
            "pf-less-var",
        ]);
        expect(stylesRes.manifest.exports["./plain"]?.tokens?.vars).toEqual([
            "pf-plain-css",
        ]);

        const noTokens = scanPackageUsage({
            root,
            entries: { ".": "src/no-tokens.tsx" },
            tokens: false,
            keepTokens: ["radii.sm"],
            vars: ["pf-explicit"],
        });
        expect(noTokens.manifest.exports["."]?.tokens).toEqual({
            vars: ["pf-explicit"],
            keepTokens: ["radii.sm"],
        });

        const bailed = scanPackageUsage({
            root,
            entries: { ".": "src/bail-full.tsx" },
            keep: ["card"],
            strict: false,
        });
        expect(bailed.manifest.exports["."]).toEqual({
            components: ["card"],
            tokens: {
                keepTokens: ["colors.brand"],
                dynamic: true,
            },
            packages: ["@example/peer-lib"],
        });
    });

    it("handles destructured defaults, ALL+forward coexistence, strict null checks, barrel local helpers, and root hooks soundly", () => {
        const root = makeDir({
            "package.json": {
                name: "@example/soundness",
                type: "module",
                exports: {
                    ".": "./dist/index.js",
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            },
            "src/impl.tsx": `
                import { Button } from "@pureform/react-web/button";
                import { Icon } from "@pureform/react-web/icon";
                export const Inner = (props: { v?: any }) => (
                    <>
                        <Button variant={props.v} />
                        <Icon />
                    </>
                );
            `,
            "src/barrel.ts": `
                export { Inner } from "./impl";
            `,
            "src/index.tsx": `
                import { Button } from "@pureform/react-web/button";
                import { Checkbox } from "@pureform/react-web/checkbox";
                import { Icon } from "@pureform/react-web/icon";
                import { Text } from "@pureform/react-web/text";
                import { useClasses } from "@pureform/react-web";
                import { Inner } from "./barrel";

                // 1. Destructured defaults must NOT be conditional/forwarded
                export function WithDefaults({ show = true, variant = "filled" }: { show?: boolean; variant?: "filled" | "outlined" }) {
                    return (
                        <>
                            <Button variant={variant} />
                            {show && <Checkbox />}
                        </>
                    );
                }

                // 2. Coexisting ALL + forward on the same (component, group) must NOT emit forward
                export function MixedVariant(props: { variant?: "filled" | "outlined"; dynamic?: any }) {
                    return (
                        <>
                            <Button variant={props.variant} />
                            <Button variant={props.dynamic ?? "tonal"} />
                        </>
                    );
                }

                // 3a. Binding root hook bails out of per-symbol summary (falls back to subpath union)
                export function HookUser() {
                    const cls = useClasses("card");
                    return <div className={cls.root} />;
                }

                // 3b. Non-JSX local helper calls are folded
                const renderIcon = () => <Icon />;
                const renderText = () => <Text />;
                export function WithLocalRefs(props: { label?: any }) {
                    return (
                        <div>
                            {renderIcon()}
                            {props.label ?? renderText()}
                        </div>
                    );
                }

                // 3c. Non-function local JSX component bails out of per-symbol summary
                const Compound = Object.assign(() => <Checkbox />, { Part: () => <Icon /> });
                export function UsesCompound() {
                    return <Compound />;
                }

                // 4. Barrel re-exported local helper keeps impl imports and widens ALL variants
                export function UsesBarrelInner() {
                    return (
                        <>
                            <Button variant="filled" />
                            <Inner />
                        </>
                    );
                }

                // 5. Strict !== null / !== undefined must stay unconditional; loose != null is present
                export function NullChecks(props: { a?: string | null; b?: string | null; c?: string | null }) {
                    return (
                        <>
                            {props.a !== null && <Checkbox />}
                            {props.b !== undefined && <Text />}
                            {props.c != null && <Icon />}
                        </>
                    );
                }
            `,
        });

        const { manifest } = scanPackageUsage({
            root,
            entries: { ".": "src/index.tsx" },
        });
        const symbols = manifest.exports["."]?.symbols;
        expect(symbols).toBeDefined();

        // 1. Defaults: Checkbox is always, Button variant is ALL (no forward, no narrow variants)
        expect(symbols?.["WithDefaults"]?.always.components).toContain(
            "checkbox",
        );
        expect(symbols?.["WithDefaults"]?.when).toBeUndefined();
        expect(symbols?.["WithDefaults"]?.forward).toBeUndefined();
        expect(
            symbols?.["WithDefaults"]?.always.variants?.["button"]?.["variant"],
        ).toBeUndefined();

        // 2. ALL + forward: forward for button.variant must be omitted
        expect(symbols?.["MixedVariant"]?.forward).toBeUndefined();
        expect(
            symbols?.["MixedVariant"]?.always.variants?.["button"]?.["variant"],
        ).toBeUndefined();

        // 3a & 3c. HookUser & UsesCompound omitted from symbols (consumer falls back to subpath union)
        expect(symbols?.["HookUser"]).toBeUndefined();
        expect(symbols?.["UsesCompound"]).toBeUndefined();

        // 3b. WithLocalRefs captures both icon (from renderIcon()) and text (from DEFAULT_TEXT)
        expect(symbols?.["WithLocalRefs"]?.always.components).toEqual([
            "icon",
            "text",
        ]);

        // 4. UsesBarrelInner gets icon from ./impl and widens button.variant to ALL
        expect(symbols?.["UsesBarrelInner"]?.always.components).toContain(
            "icon",
        );
        expect(
            symbols?.["UsesBarrelInner"]?.always.variants?.["button"]?.[
                "variant"
            ],
        ).toBeUndefined();

        // 5. Strict !== null and !== undefined are always; loose != null is conditional
        expect(symbols?.["NullChecks"]?.always.components).toEqual([
            "checkbox",
            "ripple",
            "text",
        ]);
        expect(symbols?.["NullChecks"]?.when).toEqual([
            {
                when: { kind: "present", prop: "c" },
                use: {
                    components: ["icon"],
                    variants: {
                        icon: { color: [], filled: [], size: [] },
                    },
                },
            },
        ]);
    });

    it("guards compound property attachments, shadowing/reassignment, dynamic import(), Solid spreads, unresolved re-exports, and loose equality", () => {
        const root = makeDir({
            "package.json": {
                name: "@example/edge-soundness",
                type: "module",
                exports: {
                    ".": "./dist/index.js",
                    "./pureform.usage.json": "./pureform.usage.json",
                },
            },
            "src/reexport.ts": `
                export { Button as ReButton } from "@pureform/react-web/button";
            `,
            "src/shared.tsx": `
                import { Icon } from "@pureform/react-web/icon";
                import { Text } from "@pureform/react-web/text";
                export const Alpha = () => <Icon />;
                export const Beta = () => <Text />;
            `,
            "src/lazy.tsx": `
                import { Dialog } from "@pureform/react-web/dialog";
                export const LazyBody = () => <Dialog />;
            `,
            "src/index.tsx": `
                import { Show, Switch, Match } from "solid-js";
                import { Button } from "@pureform/react-web/button";
                import { Card } from "@pureform/react-web/card";
                import { Checkbox } from "@pureform/react-web/checkbox";
                import { Icon } from "@pureform/react-web/icon";
                import { Text } from "@pureform/react-web/text";
                import { ReButton } from "./reexport";

                // 1. Compound property attachment must omit symbol (falls back to subpath union)
                export function CompoundCard(props: { children?: any }) {
                    return <Card>{props.children}</Card>;
                }
                CompoundCard.Action = function CardAction() {
                    return <Button />;
                };

                // 2a. Inner callback parameter shadowing \`props\`
                export function ShadowedProps(props: { items: any[] }) {
                    return <div>{props.items.map((props) => props.active && <Checkbox />)}</div>;
                }

                // 2b. Reassigned destructured prop
                export function ReassignedProp({ variant }: { variant?: "filled" | "outlined" }) {
                    variant = variant ?? "filled";
                    return <Button variant={variant} />;
                }

                // 3. Dynamic import() inside component body bails to subpath union
                export function DynamicImportComp() {
                    const load = () => import("./lazy");
                    return <div onClick={load} />;
                }

                // 4. Solid <Show> and <Match> with spreads disable gating and walk spread arguments
                export function SpreadShow(props: { show?: boolean; extra?: any }) {
                    return (
                        <Show when={props.show} {...{ fallback: <Icon /> }}>
                            <Checkbox />
                        </Show>
                    );
                }
                export function SpreadMatch(props: { mode?: string; extra?: any }) {
                    return (
                        <Switch>
                            <Match when={props.mode === "a"} {...props.extra}>
                                <Text />
                            </Match>
                        </Switch>
                    );
                }

                // 5. Non-JSX reference to local import that re-exports external Pureform binding bails
                export function IndirectReexport() {
                    const Btn = ReButton;
                    return <Btn />;
                }

                // 6. Loose equality \`==\` stays unconditional
                export function LooseEq(props: { count?: any }) {
                    return <>{props.count == 0 && <Icon />}</>;
                }

                // 7. Local compound component member JSX (\`<InnerCard.Action />\`) bails to subpath union
                function InnerCard() {
                    return <Button />;
                }
                InnerCard.Action = function Action() {
                    return <Checkbox />;
                };
                export function LocalCompoundWrapper() {
                    return <InnerCard.Action />;
                }

                // 8. Repeated re-exports from the same file must both resolve
                export { Alpha } from "./shared";
                export { Beta } from "./shared";

                // 9. Class, destructured, and late-assigned local helpers bail to subpath union
                class ClassHelper {
                    render() {
                        return <Button />;
                    }
                }
                const { DestructuredHelper } = { DestructuredHelper: () => <Button /> };
                let LateHelper: any;
                LateHelper = () => <Button />;
                export const UsesClassHelper = () => <ClassHelper />;
                export const UsesDestructuredHelper = () => <DestructuredHelper />;
                export const UsesLateHelper = () => <LateHelper />;

                // 10. Recursive component bails so recursive call props are never dropped
                export function TreeNode(props: { nested?: boolean; children?: any }) {
                    return (
                        <div>
                            {props.nested && <Checkbox />}
                            {props.children && <TreeNode nested />}
                        </div>
                    );
                }
            `,
        });

        const { manifest } = scanPackageUsage({
            root,
            entries: { ".": "src/index.tsx" },
        });
        const symbols = manifest.exports["."]?.symbols;
        expect(symbols).toBeDefined();

        // 1, 3, 5, 7: bailed symbols omitted so consumer falls back to subpath union
        expect(symbols?.["CompoundCard"]).toBeUndefined();
        expect(symbols?.["DynamicImportComp"]).toBeUndefined();
        expect(symbols?.["IndirectReexport"]).toBeUndefined();
        expect(symbols?.["LocalCompoundWrapper"]).toBeUndefined();

        // 2a: ShadowedProps keeps checkbox unconditionally
        expect(symbols?.["ShadowedProps"]?.always.components).toContain(
            "checkbox",
        );
        expect(symbols?.["ShadowedProps"]?.when).toBeUndefined();

        // 2b: ReassignedProp does not forward variant and widens to ALL
        expect(symbols?.["ReassignedProp"]?.forward).toBeUndefined();
        expect(
            symbols?.["ReassignedProp"]?.always.variants?.["button"]?.[
                "variant"
            ],
        ).toBeUndefined();

        // 4: SpreadShow captures both Icon (from spread) and Checkbox unconditionally; SpreadMatch keeps Text unconditionally
        expect(symbols?.["SpreadShow"]?.always.components).toEqual([
            "checkbox",
            "icon",
            "ripple",
        ]);
        expect(symbols?.["SpreadShow"]?.when).toBeUndefined();
        expect(symbols?.["SpreadMatch"]?.always.components).toEqual(["text"]);
        expect(symbols?.["SpreadMatch"]?.when).toBeUndefined();

        // 6: LooseEq keeps Icon unconditionally
        expect(symbols?.["LooseEq"]?.always.components).toEqual(["icon"]);
        expect(symbols?.["LooseEq"]?.when).toBeUndefined();

        // 8: Both Alpha and Beta resolve from repeated re-exports of ./shared
        expect(symbols?.["Alpha"]?.always.components).toEqual(["icon"]);
        expect(symbols?.["Beta"]?.always.components).toEqual(["text"]);

        // 9 & 10: Class, destructured, late-assigned local helpers, and recursive components bail to subpath union
        expect(symbols?.["UsesClassHelper"]).toBeUndefined();
        expect(symbols?.["UsesDestructuredHelper"]).toBeUndefined();
        expect(symbols?.["UsesLateHelper"]).toBeUndefined();
        expect(symbols?.["TreeNode"]).toBeUndefined();
    });

    it("fails loudly in strict mode when a library passes usePureform().registry to a helper", () => {
        const root = makeDir({
            "src/styling.ts": `
                import { usePureform } from "@pureform/solid-web";
                declare function lookupStaticEntry(r: unknown, name: string): unknown;
                export const useDocsClasses = (name: string) => {
                    const state = usePureform();
                    return lookupStaticEntry(state().registry, name);
                };
            `,
            "src/index.tsx": `
                import { useDocsClasses } from "./styling";
                export const DocsLayout = () => {
                    useDocsClasses("docsLayout");
                    return <div />;
                };
            `,
        });

        expect(() =>
            scanPackageUsage({
                root,
                entries: { ".": join(root, "src/index.tsx") },
                strict: true,
            }),
        ).toThrow(/passes or reads the registry/);
    });

    it("handles module-level effects, React wrapper verification, unrestricted variants, member-write mutations, param defaults, duplicate attrs, and multi-entry collisions", () => {
        // 1. Module-level JSX render and side-effect imports omit module symbols so even unused named imports preserve module-level usage at import time
        const modEffectsRoot = makeDir({
            "src/index.tsx": `
                import { Icon } from "@pureform/solid-web/icon";
                import { Text } from "@pureform/solid-web/text";
                const topLevelEl = <Icon />;
                export const Plain = () => <Text />;
            `,
            "src/plain.tsx": `
                import { Text } from "@pureform/solid-web/text";
                export const Plain = () => <Text />;
            `,
            "src/side.tsx": `
                import { Badge } from "@pureform/solid-web/badge";
                export const x = <Badge />;
            `,
            "src/with-side-effect.tsx": `
                import "./side";
                import { Text } from "@pureform/solid-web/text";
                export const AlsoPlain = () => <Text />;
            `,
            "src/barrel.tsx": `
                export { Plain } from "./plain";
                export { x as marker } from "./side";
            `,
            "node_modules/@acme/ext-effects/package.json": {
                name: "@acme/ext-effects",
                exports: {
                    ".": "./index.js",
                    "./pureform.usage.json": "./pureform.usage.json",
                },
            },
            "node_modules/@acme/ext-effects/index.js": "export {};",
            "node_modules/@acme/ext-effects/pureform.usage.json": {
                schemaVersion: 1,
                exports: {
                    ".": { components: ["chip"] },
                },
            },
            "src/ext-barrel.tsx": `
                export { Plain } from "./plain";
                export { marker } from "@acme/ext-effects";
            `,
        });
        const modEffects = scanPackageUsage({
            root: modEffectsRoot,
            entries: {
                ".": "src/index.tsx",
                "./side": "src/with-side-effect.tsx",
                "./barrel": "src/barrel.tsx",
                "./ext-barrel": "src/ext-barrel.tsx",
            },
        });
        expect(
            modEffects.manifest.exports["."]?.symbols?.["Plain"],
        ).toBeUndefined();
        expect(modEffects.manifest.exports["."]?.components).toEqual([
            "icon",
            "text",
        ]);
        expect(
            modEffects.manifest.exports["./side"]?.symbols?.["AlsoPlain"],
        ).toBeUndefined();
        expect(
            modEffects.manifest.exports["./barrel"]?.symbols?.["Plain"],
        ).toBeUndefined();
        expect(modEffects.manifest.exports["./barrel"]?.components).toEqual([
            "badge",
            "text",
        ]);
        expect(
            modEffects.manifest.exports["./ext-barrel"]?.symbols?.["Plain"],
        ).toBeUndefined();
        expect(modEffects.manifest.exports["./ext-barrel"]?.packages).toEqual([
            "@acme/ext-effects",
        ]);

        // Consumer importing Plain without rendering it still preserves module-level `icon`,
        // importing Plain from a local barrel preserves sibling module-level `badge`,
        // and importing Plain from an external re-export barrel preserves `@acme/ext-effects` (`chip`)
        const consumerRoot = makeDir({
            "node_modules/@acme/ext-effects/package.json": {
                name: "@acme/ext-effects",
                exports: {
                    ".": "./index.js",
                    "./pureform.usage.json": "./pureform.usage.json",
                },
            },
            "node_modules/@acme/ext-effects/index.js": "export {};",
            "node_modules/@acme/ext-effects/pureform.usage.json": {
                schemaVersion: 1,
                exports: {
                    ".": { components: ["chip"] },
                },
            },
            "node_modules/@acme/effects/package.json": {
                name: "@acme/effects",
                exports: {
                    ".": "./index.js",
                    "./barrel": "./barrel.js",
                    "./ext-barrel": "./ext-barrel.js",
                    "./pureform.usage.json": "./pureform.usage.json",
                },
            },
            "node_modules/@acme/effects/index.js": "export {};",
            "node_modules/@acme/effects/barrel.js": "export {};",
            "node_modules/@acme/effects/ext-barrel.js": "export {};",
            "node_modules/@acme/effects/pureform.usage.json":
                modEffects.manifest,
            "src/app.tsx": `
                import { Plain } from "@acme/effects";
                export const unused = Plain;
            `,
            "src/barrel-app.tsx": `
                import { Plain } from "@acme/effects/barrel";
                export const App = () => <Plain />;
            `,
            "src/ext-barrel-app.tsx": `
                import { Plain } from "@acme/effects/ext-barrel";
                export const ExtApp = () => <Plain />;
            `,
        });
        const consumerUsage = findUsage(
            consumerRoot,
            join(consumerRoot, ".pureform"),
            {},
        );
        expect([...consumerUsage.usage!.components].sort()).toEqual([
            "badge",
            "chip",
            "icon",
            "text",
        ]);

        // 2. React wrapper verification, unrestricted variants, member-write mutations (direct & destructuring), param defaults, duplicate attrs
        const coreRoot = makeDir({
            "src/index.tsx": `
                import { memo as reactMemo } from "react";
                import { Button } from "@pureform/solid-web/button";
                import { Checkbox } from "@pureform/solid-web/checkbox";
                import { Icon } from "@pureform/solid-web/icon";
                import { Text } from "@pureform/solid-web/text";

                function memo(fn: any) { return fn; }
                export const LocalMemo = memo(() => <Text />);
                export const RealReactMemo = reactMemo(() => <Text />);

                export function MutatedProp(props: { show?: boolean }) {
                    props.show = true;
                    return <>{props.show && <Checkbox />}</>;
                }

                export function DestructuredMutatedProp(props: { show?: boolean }) {
                    ({ show: props.show } = { show: true });
                    return <>{props.show && <Checkbox />}</>;
                }

                export function ObjectAssignMutatedProp(props: { show?: boolean }) {
                    Object.assign(props, { show: true });
                    return <>{props.show && <Checkbox />}</>;
                }

                export function ConditionalEscapeMutatedProp(props: { show?: boolean }) {
                    Object.assign(true ? props : {}, { show: true });
                    return <>{props.show && <Checkbox />}</>;
                }

                export function MutatedThenDestructuredProp(props: { show?: boolean }) {
                    Object.assign(props, { show: true });
                    const { show } = props;
                    return <>{show && <Checkbox />}</>;
                }

                export function ParamInitWriteProp({
                    show,
                    init = ((show = true), 1),
                }: { show?: boolean; init?: number }) {
                    return <>{init && show && <Checkbox />}</>;
                }

                export function ParamDefault({ icon = <Icon /> }: { icon?: any }) {
                    return <Text>{icon}</Text>;
                }

                export function DupAttr(props: { v?: "filled" | "outlined" }) {
                    return <Button variant={props.v} variant="outlined" />;
                }

                export function NarrowButton() {
                    return <Button variant="filled" />;
                }
            `,
        });
        const core = scanPackageUsage({
            root: coreRoot,
            entries: { ".": "src/index.tsx" },
            keep: ["button"],
        });
        const coreSymbols = core.manifest.exports["."]?.symbols;
        expect(coreSymbols?.["LocalMemo"]).toBeUndefined();
        expect(coreSymbols?.["RealReactMemo"]?.always.components).toEqual([
            "button",
            "text",
        ]);
        expect(coreSymbols?.["MutatedProp"]?.always.components).toContain(
            "checkbox",
        );
        expect(coreSymbols?.["MutatedProp"]?.when).toBeUndefined();
        expect(
            coreSymbols?.["DestructuredMutatedProp"]?.always.components,
        ).toContain("checkbox");
        expect(coreSymbols?.["DestructuredMutatedProp"]?.when).toBeUndefined();
        expect(
            coreSymbols?.["ObjectAssignMutatedProp"]?.always.components,
        ).toContain("checkbox");
        expect(coreSymbols?.["ObjectAssignMutatedProp"]?.when).toBeUndefined();
        expect(
            coreSymbols?.["ConditionalEscapeMutatedProp"]?.always.components,
        ).toContain("checkbox");
        expect(
            coreSymbols?.["ConditionalEscapeMutatedProp"]?.when,
        ).toBeUndefined();
        expect(
            coreSymbols?.["MutatedThenDestructuredProp"]?.always.components,
        ).toContain("checkbox");
        expect(
            coreSymbols?.["MutatedThenDestructuredProp"]?.when,
        ).toBeUndefined();
        expect(
            coreSymbols?.["ParamInitWriteProp"]?.always.components,
        ).toContain("checkbox");
        expect(coreSymbols?.["ParamInitWriteProp"]?.when).toBeUndefined();
        expect(coreSymbols?.["ParamDefault"]?.always.components).toEqual([
            "button",
            "icon",
            "text",
        ]);
        expect(coreSymbols?.["DupAttr"]?.forward).toBeUndefined();
        // Because `keep: ["button"]` marks `button` unrestricted, neither DupAttr nor NarrowButton narrows `button` variants
        expect(
            coreSymbols?.["NarrowButton"]?.always.variants?.["button"],
        ).toBeUndefined();

        // Also check DupAttr without `keep` narrows to "outlined" and drops the overridden forward
        const dupOnly = scanPackageUsage({
            root: coreRoot,
            entries: { ".": "src/index.tsx" },
        });
        expect(
            dupOnly.manifest.exports["."]?.symbols?.["DupAttr"]?.forward,
        ).toBeUndefined();
        expect(
            dupOnly.manifest.exports["."]?.symbols?.["DupAttr"]?.always
                .variants?.["button"]?.["variant"],
        ).toEqual(["outlined"]);

        // 3. Multi-entry export name collision omits colliding export
        const collisionRoot = makeDir({
            "src/a.tsx": `
                import { Text } from "@pureform/solid-web/text";
                export const Shared = () => <Text />;
                export const OnlyA = () => <Text />;
            `,
            "src/b.tsx": `
                import { Icon } from "@pureform/solid-web/icon";
                export const Shared = () => <Icon />;
                export const OnlyB = () => <Icon />;
            `,
        });
        const collision = scanPackageUsage({
            root: collisionRoot,
            entries: { ".": ["src/a.tsx", "src/b.tsx"] },
        });
        const collisionSymbols = collision.manifest.exports["."]?.symbols;
        expect(collisionSymbols?.["Shared"]).toBeUndefined();
        expect(collisionSymbols?.["OnlyA"]?.always.components).toEqual([
            "text",
        ]);
        expect(collisionSymbols?.["OnlyB"]?.always.components).toEqual([
            "icon",
        ]);

        // 4. Deep diamond DAG of local helpers memoizes completed analyses without exponential blowup
        const dagLines = [
            `import { Icon } from "@pureform/solid-web/icon";`,
            `const H0 = () => <Icon />;`,
        ];
        for (let i = 1; i <= 20; i++) {
            dagLines.push(
                `const H${i} = (flag?: boolean) => (flag ? <H${i - 1} /> : <H${i - 1} />);`,
            );
        }
        dagLines.push(`export const Root = () => <H20 />;`);
        const dagRoot = makeDir({
            "src/index.tsx": dagLines.join("\n"),
        });
        const dagStart = performance.now();
        const dag = scanPackageUsage({
            root: dagRoot,
            entries: { ".": "src/index.tsx" },
        });
        expect(
            dag.manifest.exports["."]?.symbols?.["Root"]?.always.components,
        ).toEqual(["icon"]);
        expect(performance.now() - dagStart).toBeLessThan(1000);
    });

    it("keeps conditional rules matching either tab-preserving (TS) or space-normalized (Babel) JSX text", () => {
        const libDir = makeDir({
            "src/index.tsx": `
                import { Icon } from "@pureform/solid-web/icon";
                import { Checkbox } from "@pureform/solid-web/checkbox";
                import { Text } from "@pureform/solid-web/text";
                export const TabPanel = (props: { children?: string }) => (
                    <>
                        {props.children === "\\thello" && <Icon />}
                        {props.children === " hello" && <Checkbox />}
                        {props.children === "world" && <Text />}
                    </>
                );
            `,
        });
        const { manifest } = scanPackageUsage({
            root: libDir,
            entries: { ".": "src/index.tsx" },
        });

        const appDir = makeDir({
            "node_modules/tab-lib/package.json": JSON.stringify({
                name: "tab-lib",
                exports: { ".": "./index.js" },
                pureform: { usage: "./pureform.usage.json" },
            }),
            "node_modules/tab-lib/pureform.usage.json":
                JSON.stringify(manifest),
            "src/app.tsx": `
                import { TabPanel } from "tab-lib";
                export const App = () => <TabPanel>\thello</TabPanel>;
            `,
        });
        const result = findUsage(appDir, join(appDir, ".pureform"), {});
        expect(result.usage?.components).toEqual([
            "checkbox",
            "icon",
            "ripple",
        ]);
    });
});
