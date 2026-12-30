import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import {
    formatUsageManifest,
    USAGE_MANIFEST_FILENAME,
} from "@pureform/generate";
import { afterEach, describe, expect, it } from "vitest";

import { scanPackageUsage } from "./package-scan";
import { scanUsage } from "./scan";

const tempDirs: string[] = [];

const makeFixture = (files: Record<string, string>): string => {
    const root = mkdtempSync(join(tmpdir(), "pureform-wrappers-"));
    tempDirs.push(root);
    for (const [rel, content] of Object.entries(files)) {
        const abs = join(root, rel);
        mkdirSync(dirname(abs), { recursive: true });
        writeFileSync(abs, content, "utf8");
    }
    return root;
};

afterEach(() => {
    while (tempDirs.length > 0) {
        rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
});

describe("Registry metadata whitelisting", () => {
    it("does not bail on non-lookup Registry/WebRegistry properties or hasCssIcon", () => {
        const root = makeFixture({
            "src/index.tsx": `
                import { useRegistry } from "@pureform/solid-web";
                import { hasCssIcon } from "@pureform/styling-web";

                export function useMdxTokens() {
                    const registry = useRegistry();
                    const { vars, themeAttribute, themeAttributes, cssIcons, version, icons } = registry;
                    const ok = hasCssIcon(registry, "check");
                    return { vars, themeAttribute, themeAttributes, cssIcons, version, icons, ok, names: registry.names };
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.warnings).toEqual([]);
        expect(result.usage).toBeDefined();
    });

    it("still bails on dynamic registry.entry(name)", () => {
        const root = makeFixture({
            "src/index.tsx": `
                import { useRegistry } from "@pureform/solid-web";

                export function readDynamic(name: string) {
                    const registry = useRegistry();
                    return registry.entry(name);
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.usage).toBeUndefined();
        expect(result.warnings.length).toBeGreaterThan(0);
    });
});

describe("Wrapper conventions, JSDoc, and config rules", () => {
    it("recognizes wrappers by parameter naming convention and scans call sites", () => {
        const root = makeFixture({
            "src/slots.ts": `
                import { useClasses, useStyles } from "@pureform/solid-web";

                export function useDocsSlots(componentName: string, selection?: () => Record<string, unknown>) {
                    return useClasses(componentName, selection);
                }

                export function useDocsClass(registryEntry: string, variantSelection?: () => Record<string, unknown>) {
                    return useStyles(registryEntry, variantSelection);
                }
            `,
            "src/App.tsx": `
                import { useDocsSlots, useDocsClass } from "./slots";

                export function App() {
                    const s = useDocsSlots("docsBreadcrumbs", () => ({ size: "sm" }));
                    const c = useDocsClass("docsCallout", () => ({ tone: "info" }));
                    return <div class={c()}>{s().root()}</div>;
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.warnings).toEqual([]);
        expect(result.usage?.components).toEqual([
            "docsBreadcrumbs",
            "docsCallout",
        ]);
        expect(result.usage?.variants).toEqual({
            docsBreadcrumbs: { "*": [], size: ["sm"] },
            docsCallout: { "*": [], tone: ["info"] },
        });
    });

    it("supports JSDoc annotations for custom-named wrappers, tokens, vars, and keep", () => {
        const root = makeFixture({
            "src/helpers.ts": `
                import { useClasses } from "@pureform/solid-web";
                import { tokenVar } from "@pureform/styling-web";

                /**
                 * @pureform-component key
                 * @pureform-selection opts
                 * @pureform-keep docsShared
                 */
                export function bindRecipe(key: string, opts?: Record<string, unknown>) {
                    return useClasses(key, opts);
                }

                /**
                 * @pureform-token path
                 */
                export function readToken(path: string) {
                    return tokenVar(path);
                }

                /**
                 * @pureform-tokens colors.accent radii.*
                 */
                export function gapStyle() {
                    return "var(--pf-custom-gap)";
                }
            `,
            "src/App.tsx": `
                import { bindRecipe, readToken, gapStyle } from "./helpers";

                export function App() {
                    const slots = bindRecipe("docsTable", { density: "compact" });
                    const color = readToken("colors.primary");
                    const gap = gapStyle();
                    return <div style={{ color, gap }}>{slots().root()}</div>;
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.warnings).toEqual([]);
        expect(result.usage?.components).toEqual(["docsShared", "docsTable"]);
        expect(result.usage?.variants).toEqual({
            docsTable: { "*": [], density: ["compact"] },
        });
        expect(result.manifestTokens?.keepTokens).toEqual([
            "colors.accent",
            "colors.primary",
            "radii.*",
        ]);
    });

    it("supports JSX wrappers with @pureform-component and @pureform-variant", () => {
        const root = makeFixture({
            "src/DocsBox.tsx": `
                import { useClasses } from "@pureform/solid-web";

                /**
                 * @pureform-component props.component
                 * @pureform-variant props.tone tone
                 */
                export function DocsBox(props: { component: string; tone?: string }) {
                    const s = useClasses(props.component, () => ({ tone: props.tone }));
                    return <div class={s().root()} />;
                }
            `,
            "src/App.tsx": `
                import { DocsBox } from "./DocsBox";

                export function App() {
                    return <DocsBox component="docsCallout" tone="warning" />;
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.warnings).toEqual([]);
        expect(result.usage?.components).toEqual(["docsCallout"]);
        expect(result.usage?.variants).toEqual({
            docsCallout: { tone: ["warning"] },
        });
    });

    it("respects grammar.conventions: false and explicit grammar.wrappers rules", () => {
        const root = makeFixture({
            "src/slots.ts": `
                import { useClasses } from "@pureform/solid-web";

                export function useDocsSlots(componentName: string) {
                    return useClasses(componentName);
                }
            `,
            "src/App.tsx": `
                import { useDocsSlots } from "./slots";

                export function App() {
                    return useDocsSlots("docsCard");
                }
            `,
        });

        // With conventions disabled and no rule/JSDoc, useDocsSlots bails on dynamic useSlots(name).
        const disabled = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
            grammar: { conventions: false },
        });
        expect(disabled.usage).toBeUndefined();

        // With an explicit config rule, it succeeds even with conventions disabled.
        const configured = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
            grammar: {
                conventions: false,
                wrappers: [
                    {
                        name: "useDocsSlots",
                        params: { 0: "component" },
                    },
                ],
            },
        });
        expect(configured.warnings).toEqual([]);
        expect(configured.usage?.components).toEqual(["docsCard"]);
    });
});

describe("Soundness and bailout guards", () => {
    it("bails when a wrapper is called with a dynamic component name", () => {
        const root = makeFixture({
            "src/slots.ts": `
                import { useClasses } from "@pureform/solid-web";
                export function useDocsSlots(componentName: string) {
                    return useClasses(componentName);
                }
            `,
            "src/App.tsx": `
                import { useDocsSlots } from "./slots";
                export function App(props: { kind: string }) {
                    return useDocsSlots(props.kind);
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.usage).toBeUndefined();
        expect(result.warnings.length).toBeGreaterThan(0);
    });

    it("bails when a wrapper is passed as a first-class value or called with spread args", () => {
        const escapedRoot = makeFixture({
            "src/slots.ts": `
                import { useClasses } from "@pureform/solid-web";
                export function useDocsSlots(componentName: string) {
                    return useClasses(componentName);
                }
            `,
            "src/App.tsx": `
                import { useDocsSlots } from "./slots";
                const call = (fn: (n: string) => unknown) => fn("docsCard");
                export function App() {
                    return call(useDocsSlots);
                }
            `,
        });
        const escaped = scanUsage({
            root: escapedRoot,
            outDir: join(escapedRoot, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });
        expect(escaped.usage).toBeUndefined();

        const spreadRoot = makeFixture({
            "src/slots.ts": `
                import { useClasses } from "@pureform/solid-web";
                export function useDocsSlots(componentName: string) {
                    return useClasses(componentName);
                }
            `,
            "src/App.tsx": `
                import { useDocsSlots } from "./slots";
                export function App(args: [string]) {
                    return useDocsSlots(...args);
                }
            `,
        });
        const spread = scanUsage({
            root: spreadRoot,
            outDir: join(spreadRoot, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });
        expect(spread.usage).toBeUndefined();
    });

    it("bails when @pureform-safe wraps a direct registry.entry(...) call", () => {
        const root = makeFixture({
            "src/unsafe.ts": `
                import { useRegistry } from "@pureform/solid-web";

                /** @pureform-safe */
                export function sneakEntry(name: string) {
                    const registry = useRegistry();
                    return registry.entry(name);
                }
            `,
            "src/App.tsx": `
                import { sneakEntry } from "./unsafe";
                export function App() {
                    return sneakEntry("button");
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.usage).toBeUndefined();
        expect(result.warnings.some((w) => w.includes("@pureform-safe"))).toBe(
            true,
        );
    });

    it("respects @pureform-ignore by disabling convention inference without exempting the body", () => {
        const root = makeFixture({
            "src/slots.ts": `
                import { useClasses } from "@pureform/solid-web";

                /** @pureform-ignore */
                export function useDocsSlots(componentName: string) {
                    return useClasses(componentName);
                }
            `,
            "src/App.tsx": `
                import { useDocsSlots } from "./slots";
                export function App() {
                    return useDocsSlots("docsCard");
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.usage).toBeUndefined();
    });

    it("bails when a wrapper body passes an unbound dynamic variable to a registry hook", () => {
        const root = makeFixture({
            "src/slots.ts": `
                import { useClasses } from "@pureform/solid-web";
                export function useDocsSlots(componentName: string, other: string) {
                    return [useClasses(componentName), useClasses(other)];
                }
            `,
            "src/App.tsx": `
                import { useDocsSlots } from "./slots";
                export function App(props: { extra: string }) {
                    return useDocsSlots("docsCard", props.extra);
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.usage).toBeUndefined();
    });

    it("bails on @pureform-opaque wrappers", () => {
        const root = makeFixture({
            "src/opaque.ts": `
                /** @pureform-opaque */
                export function dynamicLookup(name: string) {
                    return name;
                }
            `,
            "src/App.tsx": `
                import { dynamicLookup } from "./opaque";
                export function App() {
                    return dynamicLookup("button");
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.usage).toBeUndefined();
    });
});

describe("Library producer manifests and cross-package wrapper consumption", () => {
    it("emits exported wrappers and per-symbol usage for components calling local wrappers", () => {
        const root = makeFixture({
            "src/slots.ts": `
                import { useClasses } from "@pureform/solid-web";

                export function useDocsSlots(componentName: string, selection?: () => Record<string, unknown>) {
                    return useClasses(componentName, selection);
                }
            `,
            "src/Breadcrumbs.tsx": `
                import { useDocsSlots } from "./slots";

                export function Breadcrumbs(props: { size?: "sm" | "md" }) {
                    const s = useDocsSlots("docsBreadcrumbs", () => ({ size: props.size }));
                    return <nav class={s().root()} />;
                }
            `,
            "src/index.ts": `
                export { useDocsSlots } from "./slots";
                export { Breadcrumbs } from "./Breadcrumbs";
            `,
        });

        const result = scanPackageUsage({
            root,
            entries: { ".": "src/index.ts" },
        });

        const entry = result.manifest.exports["."];
        expect(entry).toBeDefined();
        expect(entry?.components).toEqual(["docsBreadcrumbs"]);
        expect(entry?.wrappers?.useDocsSlots).toEqual({
            params: { 0: "component", 1: "selection" },
        });
        expect(entry?.symbols?.Breadcrumbs?.always.components).toEqual([
            "docsBreadcrumbs",
        ]);
        expect(entry?.symbols?.Breadcrumbs?.forward).toEqual([
            {
                prop: "size",
                component: "docsBreadcrumbs",
                group: "size",
            },
        ]);
        // Wrapper itself is not duplicated as a component symbol.
        expect(entry?.symbols?.useDocsSlots).toBeUndefined();
    });

    it("consumes exported wrappers from an external package's pureform.usage.json", () => {
        const root = makeFixture({
            "package.json": JSON.stringify({
                name: "consumer-app",
                dependencies: { "docs-kit": "1.0.0" },
            }),
            "node_modules/docs-kit/package.json": JSON.stringify({
                name: "docs-kit",
                version: "1.0.0",
                exports: {
                    ".": "./index.js",
                    [`./${USAGE_MANIFEST_FILENAME}`]: `./${USAGE_MANIFEST_FILENAME}`,
                },
            }),
            "node_modules/docs-kit/index.js": `
                export function useDocsSlots(name, selection) { return { name, selection }; }
            `,
            [`node_modules/docs-kit/${USAGE_MANIFEST_FILENAME}`]:
                formatUsageManifest({
                    schemaVersion: 1,
                    exports: {
                        ".": {
                            components: [],
                            wrappers: {
                                useDocsSlots: {
                                    params: { 0: "component", 1: "selection" },
                                },
                            },
                        },
                    },
                }),
            "src/App.tsx": `
                import { useDocsSlots } from "docs-kit";

                export function App() {
                    const s = useDocsSlots("docsCard", () => ({ elevation: "raised" }));
                    return <div class={s.name} />;
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
        });

        expect(result.warnings).toEqual([]);
        expect(result.usage?.components).toEqual(["docsCard"]);
        expect(result.usage?.variants).toEqual({
            docsCard: { "*": [], elevation: ["raised"] },
        });
    });

    it("preserves hardcoded body components in exported wrappers and per-symbol manifests", () => {
        const root = makeFixture({
            "src/wrapper.tsx": `
                import { useClasses } from "@pureform/solid-web";
                import { Button } from "@pureform/solid-web/button";

                export function WrapperCard({ componentName }: { componentName: string }) {
                    const s = useClasses(componentName);
                    return <div class={s().root()}><Button>Save</Button></div>;
                }
            `,
            "src/Panel.tsx": `
                import { WrapperCard } from "./wrapper";

                export function Panel() {
                    return <WrapperCard componentName="docsCard" />;
                }
            `,
            "src/index.ts": `
                export { WrapperCard } from "./wrapper";
                export { Panel } from "./Panel";
            `,
        });

        const result = scanPackageUsage({
            root,
            entries: { ".": "src/index.ts" },
        });

        const entry = result.manifest.exports["."];
        expect(entry?.wrappers?.WrapperCard?.keep).toEqual([
            "button",
            "ripple",
        ]);
        expect(entry?.symbols?.Panel?.always.components).toEqual([
            "button",
            "docsCard",
            "ripple",
        ]);
    });

    it("reads options-object wrapper props when optionsArg defaults to 0 in symbol-scan", () => {
        const root = makeFixture({
            "src/slots.ts": `
                import { useClasses } from "@pureform/solid-web";

                /**
                 * @pureform-component opts.componentName
                 * @pureform-selection opts.selection
                 */
                export function useCardSlots(opts: { componentName: string; selection?: Record<string, unknown> }) {
                    return useClasses(opts.componentName, () => opts.selection);
                }
            `,
            "src/Card.tsx": `
                import { useCardSlots } from "./slots";

                export function Card() {
                    const s = useCardSlots({ componentName: "docsCard", selection: { tone: "accent" } });
                    return <div class={s().root()} />;
                }
            `,
            "src/index.ts": `
                export { Card } from "./Card";
            `,
        });

        const result = scanPackageUsage({
            root,
            entries: { ".": "src/index.ts" },
        });

        const sym = result.manifest.exports["."]?.symbols?.Card;
        expect(sym?.always.components).toEqual(["docsCard"]);
        expect(sym?.always.variants).toEqual({
            docsCard: { tone: ["accent"] },
        });
    });

    it("does not misclassify non-Pureform helpers in the same file as wrappers during symbol-scan", () => {
        const root = makeFixture({
            "src/mixed.tsx": `
                import { Button } from "@pureform/solid-web/button";

                function formatLabel(componentName: string) {
                    return componentName.toUpperCase();
                }

                export function Panel(props: { label: string }) {
                    return <Button>{formatLabel(props.label)}</Button>;
                }
            `,
            "src/index.ts": `
                export { Panel } from "./mixed";
            `,
        });

        const result = scanPackageUsage({
            root,
            entries: { ".": "src/index.ts" },
        });

        const sym = result.manifest.exports["."]?.symbols?.Panel;
        expect(sym).toBeDefined();
        expect(sym?.always.components).toEqual(["button", "ripple"]);
    });
});

describe("Soundness regressions from review", () => {
    it("bails when an inner local variable shadows a wrapper's bound component parameter", () => {
        const root = makeFixture({
            "src/slots.ts": `
                import { useClasses } from "@pureform/solid-web";

                export function useDocsSlots(componentName: string) {
                    {
                        const componentName = Math.random() > 0.5 ? "a" : "b";
                        return useClasses(componentName);
                    }
                }
            `,
            "src/App.tsx": `
                import { useDocsSlots } from "./slots";
                export function App() {
                    return useDocsSlots("docsCard");
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.usage).toBeUndefined();
    });

    it("bails when a narrowing wrapper passes a non-forwarded selection to useClasses", () => {
        const root = makeFixture({
            "src/slots.ts": `
                import { useClasses } from "@pureform/solid-web";

                export function useDocsSlots(componentName: string, selection?: Record<string, unknown>) {
                    return useClasses(componentName, () => ({ variant: "filled", ...selection }));
                }
            `,
            "src/App.tsx": `
                import { useDocsSlots } from "./slots";
                export function App() {
                    return useDocsSlots("docsCard", { size: "sm" });
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.usage).toBeUndefined();
    });

    it("bails when a wrapper namespace import escapes as a value", () => {
        const root = makeFixture({
            "src/slots.ts": `
                import { useClasses } from "@pureform/solid-web";

                export function useDocsSlots(componentName: string) {
                    return useClasses(componentName);
                }
            `,
            "src/App.tsx": `
                import * as W from "./slots";
                export function App(props: { name: string }) {
                    const alias = W;
                    return alias.useDocsSlots(props.name);
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.usage).toBeUndefined();
    });

    it("does not false-bail on a destructured registry parameter declaration", () => {
        const root = makeFixture({
            "src/helper.ts": `
                /**
                 * @pureform-registry registry
                 * @pureform-component componentName
                 */
                export function readEntry({ registry, componentName }: { registry: { entry: (n: string) => unknown }; componentName: string }) {
                    return registry.entry(componentName);
                }
            `,
            "src/App.tsx": `
                import { useRegistry } from "@pureform/solid-web";
                import { readEntry } from "./helper";

                export function App() {
                    const registry = useRegistry();
                    return readEntry({ registry, componentName: "docsCard" });
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.warnings).toEqual([]);
        expect(result.usage?.components).toEqual(["docsCard"]);
    });

    it("propagates chained wrapper body components and omits wrappers calling local helpers", () => {
        const root = makeFixture({
            "src/inner.tsx": `
                import { useClasses } from "@pureform/solid-web";
                import { Button } from "@pureform/solid-web/button";

                export function InnerBox({ componentName }: { componentName: string }) {
                    const s = useClasses(componentName);
                    return <div class={s().root()}><Button>Ok</Button></div>;
                }
            `,
            "src/outer.tsx": `
                import { InnerBox } from "./inner";

                export function OuterBox({ componentName }: { componentName: string }) {
                    return <InnerBox componentName={componentName} />;
                }
            `,
            "src/helper.tsx": `
                import { useClasses } from "@pureform/solid-web";
                import { Button } from "@pureform/solid-web/button";

                function renderButton() {
                    return <Button>Helper</Button>;
                }

                export function HelperBox({ componentName }: { componentName: string }) {
                    const s = useClasses(componentName);
                    return <div class={s().root()}>{renderButton()}</div>;
                }
            `,
            "src/index.ts": `
                export { OuterBox } from "./outer";
                export { HelperBox } from "./helper";
            `,
        });

        const result = scanPackageUsage({
            root,
            entries: { ".": "src/index.ts" },
        });

        const entry = result.manifest.exports["."];
        expect(entry?.wrappers?.OuterBox?.keep).toEqual(["button", "ripple"]);
        expect(entry?.wrappers?.HelperBox).toEqual({ opaque: true });
    });

    it("bails when re-exporting a sensitive registry hook via ExportSpecifier", () => {
        const root = makeFixture({
            "src/leak.ts": `
                import { useClasses } from "@pureform/solid-web";
                export { useClasses };
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.usage).toBeUndefined();
    });

    it("bails when a narrowing wrapper calls registry.entry on a bound component", () => {
        const root = makeFixture({
            "src/helper.ts": `
                /**
                 * @pureform-registry registry
                 * @pureform-component componentName defaults
                 */
                export function readNarrow(registry: { entry: (n: string) => unknown }, componentName: string) {
                    return registry.entry(componentName);
                }
            `,
            "src/App.tsx": `
                import { useRegistry } from "@pureform/solid-web";
                import { readNarrow } from "./helper";

                export function App() {
                    const registry = useRegistry();
                    return readNarrow(registry, "docsCard");
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.usage).toBeUndefined();
    });

    it("bails when a narrowing wrapper passes non-object options to useComponent", () => {
        const root = makeFixture({
            "src/helper.ts": `
                import { useComponent } from "@pureform/solid-web";

                /**
                 * @pureform-anatomy anatomy
                 * @pureform-selection selection
                 */
                export function useWrappedAnatomy(anatomy: unknown, selection: unknown, opts: Record<string, unknown>) {
                    return useComponent(anatomy, opts);
                }
            `,
            "src/App.tsx": `
                import { buttonAnatomy } from "@pureform/anatomy";
                import { useWrappedAnatomy } from "./helper";

                export function App(props: { opts: Record<string, unknown> }) {
                    return useWrappedAnatomy(buttonAnatomy, { variant: "filled" }, props.opts);
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });

        expect(result.usage).toBeUndefined();
    });

    it("marks wrappers with default values on bound params or destructured props opaque", () => {
        const root = makeFixture({
            "src/App.tsx": `
                import { useClasses } from "@pureform/solid-web";

                function useW(componentName: string, selection: () => Record<string, unknown> = () => ({ size: "lg" })) {
                    return useClasses(componentName, selection);
                }

                export function App() {
                    return useW("button");
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });
        expect(result.usage).toBeUndefined();
    });

    it("excludes TypeScript this parameters from wrapper argument indexes", () => {
        const root = makeFixture({
            "src/App.tsx": `
                import { useClasses } from "@pureform/solid-web";
                import { tokenVar } from "@pureform/styling-web/theme-vars";

                function useW(this: void, componentName: string, tokenPath: string) {
                    return [useClasses(componentName), tokenVar(tokenPath)];
                }

                export function App() {
                    return useW("button", "colors.primary");
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });
        expect(result.usage?.components).toEqual(["button"]);
        expect(result.manifestTokens?.keepTokens).toContain("colors.primary");
    });

    it("marks wrappers with props split across multiple object arguments opaque", () => {
        const root = makeFixture({
            "src/App.tsx": `
                import { useClasses } from "@pureform/solid-web";

                function useW(
                    { componentName }: { componentName: string },
                    { selection }: { selection: () => Record<string, unknown> },
                ) {
                    return useClasses(componentName, selection);
                }

                export function App() {
                    return useW({ componentName: "button" }, { selection: () => ({ size: "lg" }) });
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });
        expect(result.usage).toBeUndefined();
    });

    it("preserves both module-level effects and wrapper metadata when a subpath has module effects", () => {
        const root = makeFixture({
            "package.json": JSON.stringify({
                name: "@acme/with-effects",
                exports: { ".": "./src/index.tsx" },
            }),
            "src/index.tsx": `
                import { useClasses } from "@pureform/solid-web";
                import { Badge } from "@pureform/solid-web/badge";

                export const globalEl = <Badge />;

                export function useW(componentName: string) {
                    return useClasses(componentName);
                }
            `,
        });

        const scanned = scanPackageUsage({
            root,
            entries: { ".": "src/index.tsx" },
        });
        expect(scanned.manifest.exports["."]?.components).toContain("badge");
        expect(scanned.manifest.exports["."]?.symbols).toBeUndefined();
        expect(scanned.manifest.exports["."]?.wrappers?.useW).toEqual({
            params: { 0: "component" },
        });

        // Consumer importing useW preserves both import-time module effects ("badge")
        // and consumer-supplied wrapper arguments ("card").
        const appRoot = makeFixture({
            "package.json": JSON.stringify({
                name: "consumer-app",
                dependencies: { "@acme/with-effects": "1.0.0" },
            }),
            "node_modules/@acme/with-effects/package.json": JSON.stringify({
                name: "@acme/with-effects",
                version: "1.0.0",
                exports: {
                    ".": "./index.js",
                    [`./${USAGE_MANIFEST_FILENAME}`]: `./${USAGE_MANIFEST_FILENAME}`,
                },
            }),
            "node_modules/@acme/with-effects/index.js": `
                export function useW(name) { return name; }
            `,
            [`node_modules/@acme/with-effects/${USAGE_MANIFEST_FILENAME}`]:
                formatUsageManifest(scanned.manifest),
            "src/App.tsx": `
                import { useW } from "@acme/with-effects";
                export function App() {
                    return useW("card");
                }
            `,
        });

        const appResult = scanUsage({
            root: appRoot,
            outDir: join(appRoot, ".pureform"),
            include: ["src"],
            resolveExternal: true,
        });
        expect(appResult.usage?.components).toEqual(["badge", "card"]);
    });

    it("resolves exports of imported wrapper bindings (named and default)", () => {
        const root = makeFixture({
            "package.json": JSON.stringify({
                name: "@acme/reexport-wrapper",
                exports: { ".": "./src/index.ts" },
            }),
            "src/slots.ts": `
                import { useClasses } from "@pureform/solid-web";
                export function useW(componentName: string) {
                    return useClasses(componentName);
                }
            `,
            "src/index.ts": `
                import { useW } from "./slots";
                export { useW };
                export default useW;
            `,
        });

        const scanned = scanPackageUsage({
            root,
            entries: { ".": "src/index.ts" },
        });
        expect(scanned.manifest.exports["."]?.wrappers?.useW).toEqual({
            params: { 0: "component" },
        });
        expect(scanned.manifest.exports["."]?.wrappers?.default).toEqual({
            params: { 0: "component" },
        });
    });

    it("tracks export name in barrel recursion guard for export * + aliased re-export", () => {
        const root = makeFixture({
            "src/slots.ts": `
                import { useClasses } from "@pureform/solid-web";
                export function useW(componentName: string) {
                    return useClasses(componentName);
                }
            `,
            "src/barrel.ts": `
                export * from "./slots";
                export { useW as custom } from "./slots";
            `,
            "src/App.tsx": `
                import { custom } from "./barrel";
                export function App() {
                    return custom("button");
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src/App.tsx"],
            resolveExternal: false,
        });
        expect(result.usage?.components).toEqual(["button"]);
    });

    it("follows relative dynamic imports during Phase 1 discovery", () => {
        const root = makeFixture({
            "src/lazy.tsx": `
                import { Button } from "@pureform/solid-web/button";
                export default function Lazy() {
                    return <Button />;
                }
            `,
            "src/index.tsx": `
                export const load = () => import("./lazy");
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src/index.tsx"],
            resolveExternal: false,
        });
        expect(result.usage?.components).toContain("button");
    });

    it("marks wrapper opaque when a bound parameter is reassigned", () => {
        const root = makeFixture({
            "src/App.tsx": `
                import { useClasses } from "@pureform/solid-web";

                function useW(componentName: string) {
                    componentName = "button";
                    return useClasses(componentName);
                }

                export function App() {
                    return useW("card");
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });
        expect(result.usage).toBeUndefined();
    });

    it("resolves self-recursive calls inside named wrapper functions", () => {
        const root = makeFixture({
            "src/App.tsx": `
                import { useClasses } from "@pureform/solid-web";

                function useW(componentName: string, again = true): unknown {
                    if (again) return useW("button", false);
                    return useClasses(componentName);
                }

                export function App() {
                    return useW("card");
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });
        expect(result.usage?.components).toEqual(["button", "card"]);
    });

    it("bails when a wrapper forwards a component param with a fixed selection to another wrapper", () => {
        const root = makeFixture({
            "src/App.tsx": `
                import { useClasses } from "@pureform/solid-web";

                function inner(componentName: string, selection: () => Record<string, unknown>) {
                    return useClasses(componentName, selection);
                }

                function outer(componentName: string, selection: () => Record<string, unknown>) {
                    return inner(componentName, () => ({ size: "lg" }));
                }

                export function App() {
                    return outer("button", () => ({ size: "sm" }));
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });
        expect(result.usage).toBeUndefined();
    });

    it("unions multiple selection bindings on the same wrapper", () => {
        const root = makeFixture({
            "src/App.tsx": `
                import { useClasses } from "@pureform/solid-web";

                function useW(
                    componentName: string,
                    selection: () => Record<string, unknown>,
                    pfSelection: () => Record<string, unknown>,
                ) {
                    return [useClasses(componentName, selection), useClasses(componentName, pfSelection)];
                }

                export function App() {
                    return useW("button", () => ({ size: "lg" }), () => ({ size: "sm" }));
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });
        expect(result.usage?.components).toEqual(["button"]);
        expect(result.usage?.variants?.button?.size).toEqual(["lg", "sm"]);
    });

    it("bails when an options object passed to a wrapper has a computed property key", () => {
        const root = makeFixture({
            "src/App.tsx": `
                import { useClasses } from "@pureform/solid-web";

                function useW({ componentName, selection }: { componentName: string; selection?: () => Record<string, unknown> }) {
                    return useClasses(componentName, selection);
                }

                export function App(k: string) {
                    return useW({ componentName: "button", [k]: () => ({ size: "lg" }) });
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });
        expect(result.usage).toBeUndefined();
    });

    it("unwraps JSXExpressionContainer for registry and selection wrapper props", () => {
        const root = makeFixture({
            "src/App.tsx": `
                import { PureformProvider, useClasses } from "@pureform/solid-web";
                import { registry } from "../.pureform";

                function Box({ registry: reg, componentName, selection }: { registry: typeof registry; componentName: string; selection?: () => Record<string, unknown> }) {
                    const cls = useClasses(componentName, selection);
                    return <PureformProvider registry={reg}>{cls}</PureformProvider>;
                }

                export function App() {
                    return <Box registry={registry} componentName="button" selection={() => ({ size: "lg" })} />;
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });
        expect(result.usage?.components).toEqual(["button"]);
        expect(result.usage?.variants?.button?.size).toEqual(["lg"]);
    });

    it("merges compatible duplicate wrapper exports across multiple entry files", () => {
        const root = makeFixture({
            "package.json": JSON.stringify({
                name: "@acme/multi-entry",
                exports: { ".": "./src/a.tsx" },
            }),
            "src/a.tsx": `
                import { useClasses } from "@pureform/solid-web";
                import { Button } from "@pureform/solid-web/button";
                export function useW(componentName: string) {
                    return [<Button />, useClasses(componentName)];
                }
            `,
            "src/b.tsx": `
                import { useClasses } from "@pureform/solid-web";
                import { Icon } from "@pureform/solid-web/icon";
                export function useW(componentName: string) {
                    return [<Icon />, useClasses(componentName)];
                }
            `,
        });

        const scanned = scanPackageUsage({
            root,
            entries: { ".": ["src/a.tsx", "src/b.tsx"] },
        });
        expect(scanned.manifest.exports["."]?.wrappers?.useW?.keep).toEqual(
            expect.arrayContaining(["button", "icon"]),
        );
    });

    it("publishes opaque wrapper for incompatible exports across entry files so consumers bail", () => {
        const root = makeFixture({
            "package.json": JSON.stringify({
                name: "@acme/conflict-entry",
                exports: { ".": "./src/a.tsx" },
            }),
            "src/a.tsx": `
                import { useClasses } from "@pureform/solid-web";
                export function useW(componentName: string) {
                    return useClasses(componentName);
                }
            `,
            "src/b.tsx": `
                import { useClasses } from "@pureform/solid-web";
                export function useW(label: string, componentName: string) {
                    return [label, useClasses(componentName)];
                }
            `,
        });

        const scanned = scanPackageUsage({
            root,
            entries: { ".": ["src/a.tsx", "src/b.tsx"] },
        });
        expect(scanned.manifest.exports["."]?.wrappers?.useW).toEqual({
            opaque: true,
        });

        const appRoot = makeFixture({
            "package.json": JSON.stringify({
                name: "consumer-app",
                dependencies: { "@acme/conflict-entry": "1.0.0" },
            }),
            "node_modules/@acme/conflict-entry/package.json": JSON.stringify({
                name: "@acme/conflict-entry",
                version: "1.0.0",
                exports: {
                    ".": "./index.js",
                    [`./${USAGE_MANIFEST_FILENAME}`]: `./${USAGE_MANIFEST_FILENAME}`,
                },
            }),
            "node_modules/@acme/conflict-entry/index.js": `
                export function useW(name) { return name; }
            `,
            [`node_modules/@acme/conflict-entry/${USAGE_MANIFEST_FILENAME}`]:
                formatUsageManifest(scanned.manifest),
            "src/App.tsx": `
                import { useW } from "@acme/conflict-entry";
                export function App() {
                    return useW("card");
                }
            `,
        });
        const appResult = scanUsage({
            root: appRoot,
            outDir: join(appRoot, ".pureform"),
            include: ["src"],
            resolveExternal: true,
        });
        expect(appResult.usage).toBeUndefined();
    });

    it("marks wrapper opaque when a bound parameter is reassigned in a for...of loop", () => {
        const root = makeFixture({
            "src/App.tsx": `
                import { useClasses } from "@pureform/solid-web";

                function useW(componentName: string) {
                    for (componentName of ["button"]) {
                        // reassigns bound param
                    }
                    return useClasses(componentName);
                }

                export function App() {
                    return useW("card");
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });
        expect(result.usage).toBeUndefined();
    });

    it("preserves dynamic selection fallback when merging static and dynamic selection bindings", () => {
        const root = makeFixture({
            "src/App.tsx": `
                import { useClasses } from "@pureform/solid-web";

                function useW(
                    componentName: string,
                    selection: () => Record<string, unknown>,
                    pfSelection: () => Record<string, unknown>,
                ) {
                    return [useClasses(componentName, selection), useClasses(componentName, pfSelection)];
                }

                export function App(dyn: () => Record<string, unknown>) {
                    return useW("button", () => ({ size: "lg" }), dyn);
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });
        expect(result.usage?.components).toEqual(["button"]);
        // Dynamic second selection keeps all values for every group, including "size".
        expect(result.usage?.variants?.button).toBeUndefined();
    });

    it("preserves all forwarded props when two selections forward different props to the same group", () => {
        const root = makeFixture({
            "package.json": JSON.stringify({
                name: "@acme/multi-forward",
                exports: { ".": "./src/index.tsx" },
            }),
            "src/index.tsx": `
                import { useClasses } from "@pureform/solid-web";

                function useW(
                    componentName: string,
                    selection: () => Record<string, unknown>,
                    pfSelection: () => Record<string, unknown>,
                ) {
                    return [useClasses(componentName, selection), useClasses(componentName, pfSelection)];
                }

                export function DualButton(props: { size?: string; fallbackSize?: string }) {
                    const classes = useW(
                        "button",
                        () => ({ size: props.size }),
                        () => ({ size: props.fallbackSize }),
                    );
                    return <button class={String(classes)} />;
                }
            `,
        });

        const scanned = scanPackageUsage({
            root,
            entries: { ".": "src/index.tsx" },
        });
        const forwards =
            scanned.manifest.exports["."]?.symbols?.DualButton?.forward ?? [];
        expect(forwards).toEqual(
            expect.arrayContaining([
                { prop: "size", component: "button", group: "size" },
                { prop: "fallbackSize", component: "button", group: "size" },
            ]),
        );
    });

    it("preserves optionsArg conflict even when an explicit grammar rule sets optionsArg", () => {
        const root = makeFixture({
            "src/App.tsx": `
                import { useClasses } from "@pureform/solid-web";

                function useW(
                    { componentName }: { componentName: string },
                    { selection }: { selection?: () => Record<string, unknown> },
                ) {
                    return useClasses(componentName, selection);
                }

                export function App() {
                    return useW({ componentName: "button" }, { selection: () => ({ size: "lg" }) });
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
            grammar: {
                wrappers: [{ name: "useW", optionsArg: 0 }],
            },
        });
        expect(result.usage).toBeUndefined();
    });

    it("marks wrapper opaque when a destructuring assignment writes to a bound member expression", () => {
        const root = makeFixture({
            "src/App.tsx": `
                import { useClasses } from "@pureform/solid-web";

                /** @pureform-component opts.componentName */
                function useW(opts: { componentName: string }) {
                    ({ value: opts.componentName } = { value: "button" });
                    return useClasses(opts.componentName);
                }

                export function App() {
                    return useW({ componentName: "card" });
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });
        expect(result.usage).toBeUndefined();
    });

    it("marks wrapper opaque when a loop declaration default expression writes to a bound parameter", () => {
        const root = makeFixture({
            "src/App.tsx": `
                import { useClasses } from "@pureform/solid-web";

                function useW(componentName: string) {
                    for (const { x = (componentName = "button") } of [{} as { x?: string }]) {
                        void x;
                    }
                    return useClasses(componentName);
                }

                export function App() {
                    return useW("card");
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });
        expect(result.usage).toBeUndefined();
    });

    it("marks exported wrapper opaque when its JSX body renders a non-wrapper member from a namespace that also exports a wrapper", () => {
        const root = makeFixture({
            "package.json": JSON.stringify({
                name: "@acme/ns-mixed",
                exports: { ".": "./src/index.tsx" },
            }),
            "src/helpers.tsx": `
                import { useClasses } from "@pureform/solid-web";
                export function Helper() {
                    return <button class={String(useClasses("button"))} />;
                }
                export function unrelated(componentName: string) {
                    return useClasses(componentName);
                }
            `,
            "src/index.tsx": `
                import { useClasses } from "@pureform/solid-web";
                import * as W from "./helpers";

                export function Plain() {
                    return <div />;
                }

                export function Outer({ componentName }: { componentName: string }) {
                    const cls = useClasses(componentName);
                    return (
                        <div class={String(cls)}>
                            <W.Helper />
                        </div>
                    );
                }
            `,
        });

        const scanned = scanPackageUsage({
            root,
            entries: { ".": "src/index.tsx" },
        });
        expect(scanned.manifest.exports["."]?.wrappers?.Outer).toEqual({
            opaque: true,
        });
    });

    it("retains all variants for fixed body targets that receive a forwarded selection parameter", () => {
        const root = makeFixture({
            "src/App.tsx": `
                import { useClasses } from "@pureform/solid-web";

                function usePair(
                    componentName: string,
                    selection: () => Record<string, unknown>,
                ) {
                    return [
                        useClasses(componentName, selection),
                        useClasses("button", selection),
                    ];
                }

                export function App() {
                    return usePair("card", () => ({ size: "lg" }));
                }
            `,
        });

        const result = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include: ["src"],
            resolveExternal: false,
        });
        expect(result.usage?.components).toEqual(["button", "card"]);
        expect(result.usage?.variants?.card).toEqual({ size: ["lg"], "*": [] });
        // Fixed target "button" must retain all variants rather than only defaults.
        expect(result.usage?.variants?.button).toBeUndefined();
    });
});
