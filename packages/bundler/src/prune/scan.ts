// Usage-based pruning's scan: which components an app draws and which variant values it selects,
// read from its source before the build. It follows the app's own files (every script under the
// root, and what they import by relative path), and reads the bindings' component imports, the
// JSX that renders them, the registry hooks, and the provider's `defaults`. Whatever it can't
// read statically keeps every value; whatever might reach a component it can't name stops the
// pruning (`keep: undefined` and a warning), so a pruned build never lacks a style it uses.

import { readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

import * as anatomies from "@pureform/anatomy";
import {
    BINDING_PACKAGES,
    COMPONENT_USAGE,
    INDICATION,
    PROVIDER,
    REGISTRY_HOOKS,
    ANATOMY_HOOK,
} from "@pureform/binding-core/usage";
import type { ComponentUsage } from "@pureform/binding-core/usage";
import { resolveRelative } from "@pureform/generate";
import type {
    Usage,
    UsageManifestEntry,
    UsageManifestFragment,
    UsageManifestPropForward,
    UsageManifestSymbol,
    VariantUsage,
} from "@pureform/generate";
import { parseSync } from "oxc-parser";

import { REGISTRY_ID, toPosix } from "../options";
import { createManifestResolver, parsePackageSpecifier } from "./manifest";
import type { ManifestResolver } from "./manifest";
import {
    ALL,
    evaluatePropPredicate,
    isDefinitelyFalse,
    isDefinitelyFalsy,
    normalizeJsxText,
    normalizeJsxTextCandidates,
} from "./predicates";
import type { JsxCallSite, StaticValues } from "./predicates";

/** What the scan reads. */
export interface ScanOptions {
    /** The app's root, absolute. */
    readonly root: string;
    /** Files and folders to start from, relative to the root. Default: the root. */
    readonly include?: readonly string[];
    /** Folders and files to skip, relative to the root, besides `node_modules`, dot folders,
     *  `dist`, `build`, `coverage`, `styled-system`, and test files. */
    readonly exclude?: readonly string[];
    /** The generated registry's folder, absolute: imports into it are the registry. */
    readonly outDir: string;
    /** Resolve external packages' `pureform.usage.json` manifests. Default `true`. Set `false`
     *  when scanning a library to emit its own manifest. */
    readonly resolveExternal?: boolean;
    /** Additional usages (such as explicit `prune.usage` inputs) merged into the collector before
     *  provider defaults and `allVariants` finalize variants. */
    readonly extraUsages?: readonly Usage[];
    /** Additional provider defaults (such as from explicit `prune.usage` manifests) applied before
     *  finalizing variants. */
    readonly extraDefaults?: readonly (VariantUsage | "*")[];
}

/** A bare non-`@pureform/*` import seen during scanning. */
export interface ExternalImport {
    readonly specifier: string;
    readonly importer: string;
}

/** What the scan found: the usage to generate for, or `undefined` to keep everything. */
export interface ScanResult {
    readonly usage: Usage | undefined;
    /** Why the scan kept everything, or non-fatal warnings (such as missing library manifests). */
    readonly warnings: readonly string[];
    /** The files it read, absolute. */
    readonly files: readonly string[];
    /** Bare non-`@pureform/*` specifiers imported by scanned files. */
    readonly externalImports?: readonly ExternalImport[];
    /** Token usage gathered from library manifests and static `tokenVar(...)` calls. */
    readonly manifestTokens?: TokenUse;
    /** Provider variant defaults declared by scanned files (`"*"` when dynamic defaults keep all
     *  variants), preserved in emitted package manifests for transitive/consumer components. */
    readonly providerDefaults?: VariantUsage | "*";
}

const SCRIPT = /\.(?:[cm]?[jt]sx?)$/;
const TEST =
    /(?:\.(?:spec|test|e2e|stories)\.[cm]?[jt]sx?$)|(?:^|[/\\])__(?:tests|mocks)__[/\\]/;
const SKIPPED = new Set([
    "node_modules",
    "dist",
    "build",
    "coverage",
    "styled-system",
]);

const BINDING = new RegExp(
    `^(${BINDING_PACKAGES.map((name) => name.replace("/", "\\/")).join("|")})(?:\\/(.+))?$`,
);

type Node = { readonly type: string; readonly [key: string]: unknown };

type Values = StaticValues;

const union = (a: Values, b: Values): Values =>
    a === ALL || b === ALL ? ALL : new Set([...a, ...b]);

// One registry entry's values: the groups listed, and the rest.
interface EntryState {
    readonly listed: Map<string, Values>;
    rest: Values;
}

class Collector {
    readonly entries = new Map<string, EntryState>();
    readonly defaults: [entry: string, group: string, values: Values][] = [];
    allVariants = false;
    readonly bails: string[] = [];
    /** Whether a component that shows indication, or `useIndication`, is used: they draw the
     *  ripple's layer unless every indication has none. */
    indicated = false;
    /** How many providers the scan saw, and whether each, and every component's `indication`
     *  prop, passes an indication it can tell has no layer. */
    providers = 0;
    layerless = true;
    /** Dotted token refs passed to static `tokenVar("...")` calls. */
    readonly keepTokens = new Set<string>();
    /** Whether a `tokenVar(...)` call passed a non-static token path. */
    dynamicTokens = false;

    /** A use of an entry: values for some groups, and for the rest. */
    use(entry: string, listed: Map<string, Values>, rest: Values): void {
        const state = this.entries.get(entry);
        if (!state) {
            this.entries.set(entry, { listed: new Map(listed), rest });
            return;
        }
        for (const group of new Set([
            ...state.listed.keys(),
            ...listed.keys(),
        ])) {
            state.listed.set(
                group,
                union(
                    state.listed.get(group) ?? state.rest,
                    listed.get(group) ?? rest,
                ),
            );
        }
        state.rest = union(state.rest, rest);
    }

    /** Values one use adds to a group of an entry already used. */
    add(entry: string, group: string, values: Values): void {
        const state = this.entries.get(entry);
        if (!state) return;
        state.listed.set(
            group,
            union(state.listed.get(group) ?? state.rest, values),
        );
    }

    /** Merges external manifest usage into the collector before provider defaults and
     *  `allVariants` are finalized. */
    merge(usage: Usage): void {
        for (const entry of usage.components) {
            const entryVariants = usage.variants?.[entry];
            if (!entryVariants) {
                this.use(entry, new Map(), ALL);
                continue;
            }
            const rawRest = entryVariants["*"];
            const rest: Values =
                rawRest === undefined || rawRest.includes("*")
                    ? ALL
                    : new Set(rawRest);
            const listed = new Map<string, Values>();
            for (const [group, values] of Object.entries(entryVariants)) {
                if (group === "*") continue;
                listed.set(group, values.includes("*") ? ALL : new Set(values));
            }
            this.use(entry, listed, rest);
        }
    }

    /** Merges a per-symbol manifest fragment (with optional call-site prop forwarding). */
    mergeFragment(
        fragment: UsageManifestFragment,
        forwards?: readonly UsageManifestPropForward[],
        props?: ReadonlyMap<string, Values>,
    ): void {
        for (const entry of fragment.components) {
            const entryVariants = fragment.variants?.[entry];
            const entryForwards =
                forwards && props
                    ? forwards.filter((fwd) => fwd.component === entry)
                    : [];
            if (!entryVariants && entryForwards.length === 0) {
                this.use(entry, new Map(), ALL);
                continue;
            }
            const rawRest = entryVariants?.["*"];
            const rest: Values =
                rawRest === undefined || rawRest.includes("*")
                    ? ALL
                    : new Set(rawRest);
            const listed = new Map<string, Values>();
            if (entryVariants) {
                for (const [group, values] of Object.entries(entryVariants)) {
                    if (group === "*") continue;
                    listed.set(
                        group,
                        values.includes("*") ? ALL : new Set(values),
                    );
                }
            }
            for (const fwd of entryForwards) {
                const val = props!.get(fwd.prop) ?? new Set<string>();
                const existing = listed.get(fwd.group);
                listed.set(fwd.group, existing ? union(existing, val) : val);
            }
            this.use(entry, listed, rest);
        }
        if (forwards && props) {
            for (const fwd of forwards) {
                if (fragment.components.includes(fwd.component)) continue;
                this.add(
                    fwd.component,
                    fwd.group,
                    props.get(fwd.prop) ?? new Set<string>(),
                );
            }
        }
    }

    /** Merges external provider defaults into the collector before `usage()` finalizes variants. */
    mergeDefaults(defaults: VariantUsage | "*"): void {
        if (defaults === "*") {
            this.allVariants = true;
            return;
        }
        for (const [entry, groups] of Object.entries(defaults)) {
            for (const [group, values] of Object.entries(groups)) {
                this.defaults.push([
                    entry,
                    group,
                    values.includes("*") ? ALL : new Set(values),
                ]);
            }
        }
    }

    /** Serializable provider defaults collected during this scan (`"*"` when `allVariants`). */
    providerDefaults(): VariantUsage | "*" | undefined {
        if (this.allVariants) return "*";
        if (this.defaults.length === 0) return undefined;
        const grouped = new Map<string, Map<string, Values>>();
        for (const [entry, group, values] of this.defaults) {
            let entryMap = grouped.get(entry);
            if (!entryMap) {
                entryMap = new Map();
                grouped.set(entry, entryMap);
            }
            const existing = entryMap.get(group);
            entryMap.set(group, existing ? union(existing, values) : values);
        }
        const out: Record<string, Record<string, string[]>> = {};
        for (const [entry, groups] of grouped) {
            const groupOut: Record<string, string[]> = {};
            for (const [group, values] of groups) {
                groupOut[group] = values === ALL ? ["*"] : [...values].sort();
            }
            if (Object.keys(groupOut).length > 0) out[entry] = groupOut;
        }
        return Object.keys(out).length > 0 ? (out as VariantUsage) : undefined;
    }

    usage(): Usage {
        // The ripple's layer goes unless every provider passes an indication with no layer.
        if (this.indicated && !(this.providers > 0 && this.layerless)) {
            this.use(INDICATION.entry, new Map(), ALL);
        }
        for (const [entry, group, values] of this.defaults) {
            this.add(entry, group, values);
        }
        const variants: Record<string, Record<string, string[]>> = {};
        if (!this.allVariants) {
            for (const [entry, state] of this.entries) {
                const groups: Record<string, string[]> = {};
                for (const [group, values] of state.listed) {
                    if (values !== ALL) groups[group] = [...values].sort();
                    // Every value, against a rest that narrows.
                    else if (state.rest !== ALL) groups[group] = ["*"];
                }
                if (state.rest !== ALL) groups["*"] = [...state.rest].sort();
                if (Object.keys(groups).length > 0) variants[entry] = groups;
            }
        }
        return {
            components: [...this.entries.keys()].sort(),
            variants: variants as VariantUsage,
        };
    }
}

const unwrap = (node: Node): Node => {
    let current = node;
    while (
        [
            "ChainExpression",
            "ParenthesizedExpression",
            "TSAsExpression",
            "TSSatisfiesExpression",
            "TSNonNullExpression",
            "TSTypeAssertion",
        ].includes(current.type)
    ) {
        current = current.expression as Node;
    }
    return current;
};

/** The values an expression can take, when they're written out; `undefined` otherwise. */
const staticValues = (input: Node | null | undefined): Values => {
    if (!input) return new Set();
    const node = unwrap(input);
    switch (node.type) {
        case "Literal": {
            const value = node.value;
            if (value === null) return new Set();
            if (
                typeof value === "string" ||
                typeof value === "number" ||
                typeof value === "boolean"
            ) {
                return new Set([String(value)]);
            }
            return ALL;
        }
        case "Identifier":
            return node.name === "undefined" ? new Set() : ALL;
        case "TemplateLiteral":
            return (node.expressions as Node[]).length === 0
                ? new Set([
                      String(
                          (
                              (node.quasis as Node[])[0]!.value as {
                                  cooked: string;
                              }
                          ).cooked,
                      ),
                  ])
                : ALL;
        case "ConditionalExpression": {
            const a = staticValues(node.consequent as Node);
            const b = staticValues(node.alternate as Node);
            if (a === ALL || b === ALL) return ALL;
            // Preserve `null`/`undefined` alongside `false` so `notFalse` predicates do not prune.
            if (
                (a.size === 0 && b.has("false")) ||
                (b.size === 0 && a.has("false"))
            ) {
                return ALL;
            }
            return union(a, b);
        }
        case "JSXExpressionContainer":
            return (node.expression as Node).type === "JSXEmptyExpression"
                ? new Set()
                : staticValues(node.expression as Node);
        default:
            return ALL;
    }
};

const propertyName = (property: Node): string | undefined => {
    if (property.computed) return undefined;
    const key = property.key as Node;
    if (key.type === "Identifier") return key.name as string;
    if (key.type === "Literal") return String(key.value);
    return undefined;
};

/** A selection (an object, or a function returning one): values by group, and the rest's. */
const selectionOf = (
    input: Node | undefined,
): { listed: Map<string, Values>; rest: Values } => {
    const everything = { listed: new Map<string, Values>(), rest: ALL };
    if (!input) return { listed: new Map(), rest: new Set() };
    let node = unwrap(input);
    if (
        node.type === "ArrowFunctionExpression" ||
        node.type === "FunctionExpression"
    ) {
        const body = node.body as Node;
        if (body.type !== "BlockStatement") {
            node = unwrap(body);
        } else {
            const statements = body.body as Node[];
            const last = statements.at(-1);
            if (statements.length !== 1 || last?.type !== "ReturnStatement") {
                return everything;
            }
            node = unwrap(last.argument as Node);
        }
    }
    if (node.type !== "ObjectExpression") return everything;
    const listed = new Map<string, Values>();
    for (const property of node.properties as Node[]) {
        if (property.type !== "Property") return everything;
        const name = propertyName(property);
        if (name === undefined) return everything;
        if (name === "tokens") continue;
        listed.set(
            name,
            property.shorthand ? ALL : staticValues(property.value as Node),
        );
    }
    return { listed, rest: new Set() };
};

const isTypeNode = (node: Node) =>
    node.type.startsWith("TS") &&
    ![
        "TSAsExpression",
        "TSSatisfiesExpression",
        "TSNonNullExpression",
    ].includes(node.type) &&
    !("expression" in node && node.type !== "TSExternalModuleReference");

const anatomyName = (exported: string): string | undefined => {
    const value = (anatomies as Record<string, unknown>)[exported];
    return value && typeof value === "object" && "partNames" in value
        ? (value as unknown as { name: string }).name
        : undefined;
};

// Whether an anatomy has an indication entry, so its surfaces hold the ripple's layer.
const anatomyShowsIndication = (exported: string): boolean =>
    ((
        (anatomies as Record<string, unknown>)[exported] as
            | { indication?: readonly unknown[] }
            | undefined
    )?.indication?.length ?? 0) > 0;

// A file's bindings: what each local name imported from the bindings, the anatomy, or the generated
// registry is.
interface Bindings {
    readonly components: Map<string, string>; // local → subpath (named import)
    readonly componentNamespaces: Map<string, string>; // local → subpath (namespace import)
    readonly hooks: Map<string, string>; // local → exported name from a binding's root
    readonly rootNamespaces: Set<string>;
    readonly anatomies: Map<string, string>; // local → exported anatomy name
    readonly anatomyNamespaces: Set<string>;
    readonly registries: Set<string>; // imported locals holding the registry
    readonly tokenVars: Set<string>; // locals bound to `tokenVar` from `@pureform/styling-web`
    readonly tokenVarNamespaces: Set<string>;
    readonly externalSymbols: Map<
        string,
        {
            readonly specifier: string;
            readonly manifestPath: string;
            readonly symbol: UsageManifestSymbol;
        }
    >;
    readonly externalNamespaces: Map<
        string,
        {
            readonly specifier: string;
            readonly manifestPath: string;
            readonly entry: UsageManifestEntry;
        }
    >;
}

/** Reads one file's usage into the collector; returns the relative imports to follow. */
const scanFile = (
    file: string,
    source: string,
    options: ScanOptions,
    collector: Collector,
    externalImports: ExternalImport[],
    resolver?: ManifestResolver,
): string[] => {
    const shown = toPosix(relative(options.root, file));
    const parsed = parseSync(file, source, { sourceType: "module" });
    if (parsed.errors.length > 0) {
        collector.bails.push(
            `${shown} doesn't parse (${parsed.errors[0]!.message})`,
        );
        return [];
    }
    const follow: string[] = [];
    const bindings: Bindings = {
        components: new Map(),
        componentNamespaces: new Map(),
        hooks: new Map(),
        rootNamespaces: new Set(),
        anatomies: new Map(),
        anatomyNamespaces: new Set(),
        registries: new Set(),
        tokenVars: new Set(),
        tokenVarNamespaces: new Set(),
        externalSymbols: new Map(),
        externalNamespaces: new Map(),
    };

    const applyFragment = (
        manifestPath: string,
        fragment: UsageManifestFragment,
        forwards?: readonly UsageManifestPropForward[],
        props?: ReadonlyMap<string, Values>,
    ) => {
        collector.mergeFragment(fragment, forwards, props);
        if (resolver) {
            for (const dep of fragment.packages ?? []) {
                resolver.resolve(dep, manifestPath);
            }
        }
    };

    // The ripple a component draws for its indication's layer, which the usage adds at the end
    // unless every indication has no layer; the ripple component's own subpath draws it always.
    const indicationEntry = (subpath: string, entry: string): boolean => {
        if (entry !== INDICATION.entry || subpath === INDICATION.entry) {
            return false;
        }
        collector.indicated = true;
        return true;
    };

    const usedModule = (subpath: string) => {
        const usage = COMPONENT_USAGE[
            subpath as keyof typeof COMPONENT_USAGE
        ] as ComponentUsage | undefined;
        if (!usage) return;
        for (const [entry, groups] of Object.entries(usage.entries)) {
            if (indicationEntry(subpath, entry)) continue;
            collector.use(
                entry,
                new Map(Object.keys(groups).map((group) => [group, new Set()])),
                ALL,
            );
        }
    };
    // A component referenced other than as a JSX tag: rendered with props the scan can't see.
    const wholeModule = (subpath: string) => {
        const usage = (COMPONENT_USAGE as Record<string, ComponentUsage>)[
            subpath
        ];
        if (!usage) return;
        for (const entry of Object.keys(usage.entries)) {
            if (indicationEntry(subpath, entry)) continue;
            collector.use(entry, new Map(), ALL);
        }
        for (const rule of usage.conditional ?? []) {
            for (const entry of Object.keys(rule.entries)) {
                if (indicationEntry(subpath, entry)) continue;
                collector.use(entry, new Map(), ALL);
            }
        }
    };
    const wholeEntry = (entry: string) => collector.use(entry, new Map(), ALL);

    const inOutDir = (specifier: string): string | undefined => {
        if (specifier === REGISTRY_ID) return "";
        if (!specifier.startsWith(".") && !isAbsolute(specifier))
            return undefined;
        const target = resolve(file, "..", specifier.split("?")[0]!);
        if (target === options.outDir) return "";
        if (!target.startsWith(options.outDir + sep)) return undefined;
        return toPosix(relative(options.outDir, target));
    };

    // Imports and re-exports.
    const fromSource = (node: Node, reexport: boolean) => {
        const source = node.source as Node | null;
        if (!source || typeof source.value !== "string") return;
        const specifier = source.value;
        if (node.importKind === "type" || node.exportKind === "type") return;
        const all = (node.specifiers as Node[] | undefined) ?? [];
        const specifiers = all.filter(
            (item) => item.importKind !== "type" && item.exportKind !== "type",
        );
        // `import { type A } from "…"` imports nothing at run time.
        if (all.length > 0 && specifiers.length === 0) return;
        const binding = BINDING.exec(specifier);
        if (binding) {
            const subpath = binding[2];
            if (subpath === undefined) {
                if (node.type === "ImportExpression") {
                    collector.bails.push(
                        `${shown} imports ${specifier} dynamically, whose registry hooks the scan can't follow`,
                    );
                    return;
                }
                if (reexport) {
                    const names = specifiers.map(
                        (item) => (item.local as Node).name as string,
                    );
                    if (
                        node.type === "ExportAllDeclaration" ||
                        names.some(
                            (name) =>
                                name in REGISTRY_HOOKS ||
                                name === ANATOMY_HOOK ||
                                name === "useRegistry" ||
                                name === "usePureform",
                        )
                    ) {
                        collector.bails.push(
                            `${shown} re-exports ${specifier}'s registry hooks, whose calls elsewhere the scan can't follow`,
                        );
                    }
                    return;
                }
                for (const item of specifiers) {
                    const local = (item.local as Node).name as string;
                    if (item.type === "ImportNamespaceSpecifier") {
                        bindings.rootNamespaces.add(local);
                    } else if (item.type === "ImportSpecifier") {
                        bindings.hooks.set(
                            local,
                            (item.imported as Node).name as string,
                        );
                    }
                }
                return;
            }
            if (subpath.startsWith("internal/")) return;
            if (!(subpath in COMPONENT_USAGE)) {
                collector.bails.push(
                    `${shown} imports ${specifier}, which pruning doesn't know`,
                );
                return;
            }
            usedModule(subpath);
            if (reexport || node.type === "ImportExpression") {
                wholeModule(subpath);
                return;
            }
            for (const item of specifiers) {
                const local = (item.local as Node).name as string;
                if (item.type === "ImportNamespaceSpecifier") {
                    bindings.componentNamespaces.set(local, subpath);
                } else {
                    bindings.components.set(local, subpath);
                }
            }
            return;
        }
        if (specifier === "@pureform/anatomy") {
            for (const item of specifiers) {
                const local = (item.local as Node).name as string;
                if (item.type === "ImportNamespaceSpecifier") {
                    bindings.anatomyNamespaces.add(local);
                } else if (item.type === "ImportSpecifier") {
                    bindings.anatomies.set(
                        local,
                        (item.imported as Node).name as string,
                    );
                }
            }
            return;
        }
        if (
            specifier === "@pureform/styling-web" ||
            specifier === "@pureform/styling-web/theme-vars"
        ) {
            for (const item of specifiers) {
                const local = (item.local as Node).name as string;
                if (item.type === "ImportNamespaceSpecifier") {
                    bindings.tokenVarNamespaces.add(local);
                } else if (
                    item.type === "ImportSpecifier" &&
                    (item.imported as Node).name === "tokenVar"
                ) {
                    bindings.tokenVars.add(local);
                }
            }
            return;
        }
        const generated = inOutDir(specifier);
        if (generated !== undefined && node.type === "ImportExpression") {
            collector.bails.push(
                `${shown} imports the generated registry dynamically, which the scan can't follow`,
            );
            return;
        }
        if (generated !== undefined) {
            const module = /^(?:web|native)\/([^/.]+)(?:\.[cm]?[jt]sx?)?$/.exec(
                generated,
            );
            if (module) {
                wholeEntry(module[1]!);
            } else if (
                generated === "" ||
                /^index(?:\.[cm]?[jt]sx?)?$/.test(generated)
            ) {
                for (const item of specifiers) {
                    const imported =
                        item.type === "ImportSpecifier"
                            ? ((item.imported as Node).name as string)
                            : item.type === "ExportSpecifier"
                              ? ((item.local as Node).name as string)
                              : undefined;
                    if (imported === "registry") {
                        if (reexport) {
                            collector.bails.push(
                                `${shown} re-exports the generated registry, which the scan can't follow`,
                            );
                        } else {
                            bindings.registries.add(
                                (item.local as Node).name as string,
                            );
                        }
                    } else if (item.type === "ImportNamespaceSpecifier") {
                        collector.bails.push(
                            `${shown} imports the generated registry as a namespace, which the scan can't follow`,
                        );
                    }
                }
                if (reexport && specifiers.length === 0) {
                    collector.bails.push(
                        `${shown} re-exports the generated registry, which the scan can't follow`,
                    );
                }
            }
            return;
        }
        if (specifier.startsWith(".") || isAbsolute(specifier)) {
            const target = resolveRelative(file, specifier);
            if (target && SCRIPT.test(target)) follow.push(target);
            return;
        }
        if (parsePackageSpecifier(specifier)) {
            externalImports.push({ specifier, importer: file });
            if (resolver) {
                if (
                    !reexport &&
                    node.type === "ImportDeclaration" &&
                    specifiers.length > 0
                ) {
                    const resolved = resolver.lookupEntry(specifier, file);
                    if (resolved) {
                        for (const item of specifiers) {
                            const local = (item.local as Node).name as string;
                            if (item.type === "ImportNamespaceSpecifier") {
                                bindings.externalNamespaces.set(local, {
                                    specifier,
                                    manifestPath: resolved.manifestPath,
                                    entry: resolved.entry,
                                });
                            } else {
                                const imported =
                                    item.type === "ImportDefaultSpecifier"
                                        ? "default"
                                        : ((item.imported as Node)
                                              .name as string);
                                const symbols = resolved.entry.symbols;
                                const sym =
                                    symbols && Object.hasOwn(symbols, imported)
                                        ? symbols[imported]
                                        : undefined;
                                if (sym) {
                                    bindings.externalSymbols.set(local, {
                                        specifier,
                                        manifestPath: resolved.manifestPath,
                                        symbol: sym,
                                    });
                                    if (sym.opaque) {
                                        applyFragment(
                                            resolved.manifestPath,
                                            sym.full,
                                        );
                                    }
                                } else {
                                    resolver.resolve(specifier, file);
                                }
                            }
                        }
                        return;
                    }
                }
                resolver.resolve(specifier, file);
            }
        }
    };

    for (const node of parsed.program.body as unknown as Node[]) {
        if (
            node.type === "ImportDeclaration" ||
            node.type === "ExportAllDeclaration" ||
            (node.type === "ExportNamedDeclaration" && node.source)
        ) {
            fromSource(node, node.type !== "ImportDeclaration");
        }
    }

    const componentTagInfo = (
        name: Node,
    ): { readonly subpath: string; readonly part?: string } | undefined => {
        let root = name;
        const path: string[] = [];
        while (root.type === "JSXMemberExpression") {
            path.unshift((root.property as Node).name as string);
            root = root.object as Node;
        }
        if (root.type !== "JSXIdentifier") return undefined;
        const local = root.name as string;
        const subpath =
            bindings.components.get(local) ??
            (path.length > 0
                ? bindings.componentNamespaces.get(local)
                : undefined);
        if (!subpath) return undefined;
        // For namespace imports (`import * as T from "..."; <T.Table.SelectionCell />`), the
        // first member is the component export name and the last member (when nested) is the part.
        const isNamespace = !bindings.components.has(local);
        const part = isNamespace
            ? path.length > 1
                ? path.at(-1)
                : undefined
            : path.at(-1);
        return { subpath, ...(part !== undefined && { part }) };
    };

    const hookOf = (callee: Node): string | undefined => {
        const node = unwrap(callee);
        if (node.type === "Identifier")
            return bindings.hooks.get(node.name as string);
        if (
            node.type === "MemberExpression" &&
            !node.computed &&
            (node.object as Node).type === "Identifier" &&
            bindings.rootNamespaces.has((node.object as Node).name as string)
        ) {
            return (node.property as Node).name as string;
        }
        return undefined;
    };

    const isProvider = (name: Node): boolean => {
        if (name.type === "JSXIdentifier") {
            return bindings.hooks.get(name.name as string) === PROVIDER.name;
        }
        return (
            name.type === "JSXMemberExpression" &&
            (name.object as Node).type === "JSXIdentifier" &&
            bindings.rootNamespaces.has((name.object as Node).name as string) &&
            (name.property as Node).name === PROVIDER.name
        );
    };

    // Whether an indication, as written, has no layer: `noIndication`, `materialIndication({
    // ripple: false })`, or `defineIndication({ … })` (or an object) without `layer: true`.
    const isLayerless = (value: Node | null): boolean => {
        if (value?.type !== "JSXExpressionContainer") return false;
        const node = unwrap(value.expression as Node);
        if (node.type === "Identifier") {
            return bindings.hooks.get(node.name as string) === INDICATION.none;
        }
        const objectLayerless = (object: Node | undefined) => {
            if (object?.type !== "ObjectExpression") return false;
            for (const property of object.properties as Node[]) {
                if (property.type !== "Property") return false;
                if (propertyName(property) !== "layer") continue;
                const layer = unwrap(property.value as Node);
                return layer.type === "Literal" && layer.value === false;
            }
            return true;
        };
        if (node.type === "ObjectExpression") return objectLayerless(node);
        if (node.type !== "CallExpression") return false;
        const hook = hookOf(node.callee as Node);
        const arg = (node.arguments as Node[])[0];
        const options = arg ? unwrap(arg) : undefined;
        if (hook === INDICATION.define) return objectLayerless(options);
        if (hook !== INDICATION.material) return false;
        if (options?.type !== "ObjectExpression") return false;
        return (options.properties as Node[]).some((property) => {
            if (property.type !== "Property") return false;
            if (propertyName(property) !== "ripple") return false;
            const ripple = unwrap(property.value as Node);
            return ripple.type === "Literal" && ripple.value === false;
        });
    };

    const providerDefaults = (attribute: Node) => {
        if (attribute.type !== "JSXAttribute") {
            collector.allVariants = true;
            return;
        }
        if ((attribute.name as Node).name !== PROVIDER.defaults) return;
        const value = attribute.value as Node | null;
        const object =
            value?.type === "JSXExpressionContainer"
                ? unwrap(value.expression as Node)
                : undefined;
        if (object?.type !== "ObjectExpression") {
            collector.allVariants = true;
            return;
        }
        for (const property of object.properties as Node[]) {
            const entry =
                property.type === "Property"
                    ? propertyName(property)
                    : undefined;
            if (entry === undefined) {
                collector.allVariants = true;
                return;
            }
            const { listed, rest } = selectionOf(property.value as Node);
            if (rest === ALL) {
                collector.allVariants = true;
                return;
            }
            for (const [group, values] of listed) {
                collector.defaults.push([entry, group, values]);
            }
        }
    };

    const safeNodes = new WeakSet<Node>();
    const exportedDeclarators = new WeakSet<Node>();
    const trackedDeclarators = new WeakSet<Node>();

    interface ScopeFrame {
        readonly registries: Set<string>;
        readonly pureformStates: Set<string>;
        readonly shadowed: Set<string>;
    }
    const scopeStack: ScopeFrame[] = [
        {
            registries: new Set(bindings.registries),
            pureformStates: new Set(),
            shadowed: new Set(),
        },
    ];

    const isLocalRegistry = (name: string): boolean => {
        for (let i = scopeStack.length - 1; i >= 0; i--) {
            const frame = scopeStack[i]!;
            if (frame.registries.has(name)) return true;
            if (frame.pureformStates.has(name) || frame.shadowed.has(name)) {
                return false;
            }
        }
        return false;
    };

    const isLocalPureformState = (name: string): boolean => {
        for (let i = scopeStack.length - 1; i >= 0; i--) {
            const frame = scopeStack[i]!;
            if (frame.pureformStates.has(name)) return true;
            if (frame.registries.has(name) || frame.shadowed.has(name)) {
                return false;
            }
        }
        return false;
    };

    const collectPatternIds = (pattern: unknown, out: Set<string>): void => {
        if (!pattern || typeof pattern !== "object") return;
        const p = pattern as Node;
        if (p.type === "Identifier") {
            out.add(p.name as string);
        } else if (p.type === "AssignmentPattern") {
            collectPatternIds(p.left, out);
        } else if (p.type === "RestElement") {
            collectPatternIds(p.argument, out);
        } else if (p.type === "ArrayPattern") {
            for (const el of (p.elements as unknown[]) ?? []) {
                collectPatternIds(el, out);
            }
        } else if (p.type === "ObjectPattern") {
            for (const prop of (p.properties as Node[]) ?? []) {
                if (prop.type === "RestElement") {
                    collectPatternIds(prop.argument, out);
                } else if (prop.type === "Property") {
                    collectPatternIds(prop.value, out);
                }
            }
        }
    };

    const isSensitiveHook = (name: string | undefined): boolean =>
        name !== undefined &&
        (name in REGISTRY_HOOKS ||
            name === ANATOMY_HOOK ||
            name === "useRegistry" ||
            name === "usePureform");

    const markUnwrapChain = (node: Node): Node => {
        let current = node;
        safeNodes.add(current);
        while (
            [
                "ChainExpression",
                "ParenthesizedExpression",
                "TSAsExpression",
                "TSSatisfiesExpression",
                "TSNonNullExpression",
                "TSTypeAssertion",
            ].includes(current.type)
        ) {
            current = current.expression as Node;
            safeNodes.add(current);
        }
        return current;
    };

    const markSafeHookCallee = (callee: Node) => {
        const inner = markUnwrapChain(callee);
        if (
            inner.type === "MemberExpression" &&
            !inner.computed &&
            (inner.object as Node).type === "Identifier" &&
            bindings.rootNamespaces.has((inner.object as Node).name as string)
        ) {
            safeNodes.add(inner.object as Node);
        }
    };

    const isUseRegistryCall = (input: Node): boolean => {
        const node = unwrap(input);
        if (node.type !== "CallExpression") return false;
        if (hookOf(node.callee as Node) === "useRegistry") return true;
        return (
            (node.arguments as Node[]).length === 0 &&
            isUseRegistryCall(node.callee as Node)
        );
    };

    const isUsePureformCall = (input: Node): boolean => {
        const node = unwrap(input);
        return (
            node.type === "CallExpression" &&
            hookOf(node.callee as Node) === "usePureform"
        );
    };

    const isPureformStateExpr = (input: Node): boolean => {
        const node = unwrap(input);
        if (isUsePureformCall(node)) return true;
        if (
            node.type === "Identifier" &&
            isLocalPureformState(node.name as string)
        ) {
            return true;
        }
        if (
            node.type === "CallExpression" &&
            (node.arguments as Node[]).length === 0
        ) {
            const callee = unwrap(node.callee as Node);
            return (
                isUsePureformCall(callee) ||
                (callee.type === "Identifier" &&
                    isLocalPureformState(callee.name as string))
            );
        }
        return false;
    };

    const isRegistryExpr = (input: Node): boolean => {
        const node = unwrap(input);
        if (
            node.type === "Identifier" &&
            isLocalRegistry(node.name as string)
        ) {
            return true;
        }
        if (isUseRegistryCall(node)) return true;
        if (
            node.type === "CallExpression" &&
            (node.arguments as Node[]).length === 0
        ) {
            const callee = unwrap(node.callee as Node);
            if (
                callee.type === "Identifier" &&
                isLocalRegistry(callee.name as string)
            ) {
                return true;
            }
        }
        if (
            node.type === "MemberExpression" &&
            !node.computed &&
            (node.property as Node).name === "registry" &&
            isPureformStateExpr(node.object as Node)
        ) {
            return true;
        }
        return false;
    };

    const registerBlockDecls = (stmts: Node[], frame: ScopeFrame): void => {
        const declarators: Node[] = [];
        for (const stmt of stmts) {
            if (
                stmt.type === "ExportNamedDeclaration" &&
                !stmt.source &&
                stmt.declaration
            ) {
                const decl = stmt.declaration as Node;
                if (decl.type === "VariableDeclaration") {
                    for (const d of decl.declarations as Node[]) {
                        exportedDeclarators.add(d);
                        declarators.push(d);
                    }
                } else if (
                    (decl.type === "FunctionDeclaration" ||
                        decl.type === "ClassDeclaration") &&
                    decl.id
                ) {
                    frame.shadowed.add((decl.id as Node).name as string);
                }
            } else if (stmt.type === "VariableDeclaration") {
                if (stmt.kind !== "var") {
                    for (const d of stmt.declarations as Node[]) {
                        declarators.push(d);
                    }
                }
            } else if (
                (stmt.type === "FunctionDeclaration" ||
                    stmt.type === "ClassDeclaration") &&
                stmt.id
            ) {
                frame.shadowed.add((stmt.id as Node).name as string);
            }
        }

        // Shadow all block-declared identifiers first so aliases to shadowed names don't resolve to outer scopes.
        for (const d of declarators) {
            const ids = new Set<string>();
            collectPatternIds(d.id, ids);
            for (const name of ids) {
                frame.shadowed.add(name);
            }
        }

        // Fixed-point over declarators in this block so closures and aliases resolve regardless of order.
        let changed = true;
        while (changed) {
            changed = false;
            for (const d of declarators) {
                if (exportedDeclarators.has(d)) continue;
                const init = d.init as Node | null;
                const id = d.id as Node;
                if (init && isRegistryExpr(init)) {
                    if (id.type === "Identifier") {
                        const name = id.name as string;
                        trackedDeclarators.add(d);
                        if (!frame.registries.has(name)) {
                            frame.registries.add(name);
                            frame.shadowed.delete(name);
                            changed = true;
                        }
                    }
                } else if (init && isPureformStateExpr(init)) {
                    if (id.type === "Identifier") {
                        const name = id.name as string;
                        trackedDeclarators.add(d);
                        if (!frame.pureformStates.has(name)) {
                            frame.pureformStates.add(name);
                            frame.shadowed.delete(name);
                            changed = true;
                        }
                    } else if (id.type === "ObjectPattern") {
                        trackedDeclarators.add(d);
                        for (const prop of id.properties as Node[]) {
                            if (
                                prop.type === "Property" &&
                                !prop.computed &&
                                propertyName(prop) === "registry" &&
                                (prop.value as Node).type === "Identifier"
                            ) {
                                const name = (prop.value as Node)
                                    .name as string;
                                if (!frame.registries.has(name)) {
                                    frame.registries.add(name);
                                    frame.shadowed.delete(name);
                                    changed = true;
                                }
                            }
                        }
                    }
                }
            }
        }
    };

    const markSafeStateExpr = (input: Node): void => {
        const node = markUnwrapChain(input);
        if (node.type === "CallExpression") {
            if (hookOf(node.callee as Node) === "usePureform") {
                markSafeHookCallee(node.callee as Node);
            } else {
                markSafeStateExpr(node.callee as Node);
            }
        }
    };

    const markSafeRegistryExpr = (input: Node): void => {
        const node = markUnwrapChain(input);
        if (node.type === "CallExpression") {
            if (hookOf(node.callee as Node) === "useRegistry") {
                markSafeHookCallee(node.callee as Node);
            } else {
                markSafeRegistryExpr(node.callee as Node);
            }
        } else if (
            node.type === "MemberExpression" &&
            !node.computed &&
            (node.property as Node).name === "registry" &&
            isPureformStateExpr(node.object as Node)
        ) {
            markSafeStateExpr(node.object as Node);
        }
    };

    const applyJsxChildren = (
        children: readonly Node[] | undefined,
        props: Map<string, Values>,
        exactFalse: Set<string>,
        exactFalsy: Set<string>,
    ) => {
        if (!children || children.length === 0) return;
        const effective = children.filter((child) => {
            if (child.type === "JSXText") {
                return normalizeJsxText(child.value as string) !== "";
            }
            if (child.type === "JSXExpressionContainer") {
                return (child.expression as Node).type !== "JSXEmptyExpression";
            }
            return true;
        });
        if (effective.length === 0) return;
        exactFalse.delete("children");
        exactFalsy.delete("children");
        if (effective.length === 1) {
            const only = effective[0]!;
            if (only.type === "JSXExpressionContainer") {
                props.set("children", staticValues(only));
                if (isDefinitelyFalse(only)) exactFalse.add("children");
                if (isDefinitelyFalsy(only)) exactFalsy.add("children");
                return;
            }
            if (only.type === "JSXText") {
                props.set(
                    "children",
                    normalizeJsxTextCandidates(only.value as string),
                );
                return;
            }
        }
        props.set("children", ALL);
    };

    const element = (opening: Node, children?: readonly Node[]) => {
        const name = opening.name as Node;
        if (isProvider(name)) {
            collector.providers++;
            let layerless = false;
            for (const attribute of opening.attributes as Node[]) {
                providerDefaults(attribute);
                if (attribute.type === "JSXAttribute") {
                    const attrName = (attribute.name as Node).name;
                    if (attrName === INDICATION.prop) {
                        layerless = isLayerless(attribute.value as Node | null);
                    } else if (
                        attrName === "registry" &&
                        (attribute.value as Node | null)?.type ===
                            "JSXExpressionContainer"
                    ) {
                        const expr = (attribute.value as Node)
                            .expression as Node;
                        if (isRegistryExpr(expr)) {
                            markSafeRegistryExpr(expr);
                        }
                    }
                }
            }
            if (!layerless) collector.layerless = false;
            return;
        }
        const tag = componentTagInfo(name);
        if (!tag) {
            // Check per-symbol external library component call sites.
            let root = name;
            const path: string[] = [];
            while (root.type === "JSXMemberExpression") {
                path.unshift((root.property as Node).name as string);
                root = root.object as Node;
            }
            if (root.type !== "JSXIdentifier") return;
            const local = root.name as string;
            const boundSym = bindings.externalSymbols.get(local);
            let specifier: string;
            let manifestPath: string;
            let sym: UsageManifestSymbol | undefined;
            let extPart: string | undefined;
            if (boundSym) {
                specifier = boundSym.specifier;
                manifestPath = boundSym.manifestPath;
                sym = boundSym.symbol;
                extPart = path.at(-1);
            } else if (path.length > 0) {
                const boundNs = bindings.externalNamespaces.get(local);
                if (!boundNs) return;
                specifier = boundNs.specifier;
                manifestPath = boundNs.manifestPath;
                const nsSymbols = boundNs.entry.symbols;
                sym =
                    nsSymbols && Object.hasOwn(nsSymbols, path[0]!)
                        ? nsSymbols[path[0]!]
                        : undefined;
                if (!sym) {
                    resolver?.resolve(specifier, file);
                    return;
                }
                extPart = path.length > 1 ? path.at(-1) : undefined;
            } else {
                return;
            }

            // Member expressions on external symbols (e.g. `<Card.Action />`) may target
            // compound sub-components attached outside the function body; fall back to
            // the subpath union unless the manifest explicitly models that part.
            if (
                extPart !== undefined &&
                !sym.when?.some(
                    (rule) =>
                        rule.when.kind === "part" && rule.when.part === extPart,
                )
            ) {
                resolver?.resolve(specifier, file);
                return;
            }

            let hasSpread = false;
            const props = new Map<string, Values>();
            const exactFalse = new Set<string>();
            const exactFalsy = new Set<string>();
            for (const attribute of opening.attributes as Node[]) {
                if (attribute.type === "JSXSpreadAttribute") {
                    hasSpread = true;
                    continue;
                }
                const prop = (attribute.name as Node).name as string;
                const attrVal = attribute.value as Node | null;
                exactFalse.delete(prop);
                exactFalsy.delete(prop);
                if (attrVal === null) {
                    props.set(prop, new Set(["true"]));
                } else {
                    props.set(prop, staticValues(attrVal));
                    if (isDefinitelyFalse(attrVal)) exactFalse.add(prop);
                    if (isDefinitelyFalsy(attrVal)) exactFalsy.add(prop);
                }
            }
            applyJsxChildren(children, props, exactFalse, exactFalsy);
            if (hasSpread || sym.opaque) {
                applyFragment(manifestPath, sym.full);
                return;
            }
            applyFragment(manifestPath, sym.always, sym.forward, props);
            if (sym.when && sym.when.length > 0) {
                const site: JsxCallSite = {
                    ...(extPart !== undefined && { part: extPart }),
                    hasSpread: false,
                    props,
                    exactFalse,
                    exactFalsy,
                };
                for (const rule of sym.when) {
                    if (evaluatePropPredicate(rule.when, site)) {
                        applyFragment(
                            manifestPath,
                            rule.use,
                            rule.forward,
                            props,
                        );
                    }
                }
            }
            return;
        }
        const { subpath, part } = tag;
        const usage = (COMPONENT_USAGE as Record<string, ComponentUsage>)[
            subpath
        ]!;
        let hasSpread = false;
        const props = new Map<string, Values>();
        const exactFalse = new Set<string>();
        const exactFalsy = new Set<string>();
        for (const attribute of opening.attributes as Node[]) {
            if (attribute.type === "JSXSpreadAttribute") {
                hasSpread = true;
                wholeModule(subpath);
                continue;
            }
            const prop = (attribute.name as Node).name as string;
            const attrVal = attribute.value as Node | null;
            exactFalse.delete(prop);
            exactFalsy.delete(prop);
            if (prop === INDICATION.prop && !isLayerless(attrVal)) {
                collector.layerless = false;
            }
            const values =
                attrVal === null ? new Set(["true"]) : staticValues(attrVal);
            props.set(prop, values);
            if (attrVal !== null) {
                if (isDefinitelyFalse(attrVal)) exactFalse.add(prop);
                if (isDefinitelyFalsy(attrVal)) exactFalsy.add(prop);
            }
            for (const [entry, groups] of Object.entries(usage.entries)) {
                for (const [group, from] of Object.entries(groups)) {
                    if (from === prop) collector.add(entry, group, values);
                }
            }
        }
        applyJsxChildren(children, props, exactFalse, exactFalsy);
        if (!hasSpread && usage.conditional && usage.conditional.length > 0) {
            const site: JsxCallSite = {
                ...(part !== undefined && { part }),
                hasSpread,
                props,
                exactFalse,
                exactFalsy,
            };
            for (const rule of usage.conditional) {
                if (!evaluatePropPredicate(rule.when, site)) continue;
                for (const [entry, groups] of Object.entries(rule.entries)) {
                    if (indicationEntry(subpath, entry)) continue;
                    collector.use(
                        entry,
                        new Map(
                            Object.keys(groups).map((group) => [
                                group,
                                new Set(),
                            ]),
                        ),
                        ALL,
                    );
                    for (const [group, from] of Object.entries(groups)) {
                        const values = props.get(from);
                        if (values !== undefined) {
                            collector.add(entry, group, values);
                        }
                    }
                }
            }
        }
    };

    const call = (node: Node) => {
        const args = node.arguments as Node[];
        const hook = hookOf(node.callee as Node);
        if (hook) markSafeHookCallee(node.callee as Node);
        if (hook === INDICATION.hook) collector.indicated = true;
        if (hook && hook in REGISTRY_HOOKS) {
            const name = args[0] ? unwrap(args[0]) : undefined;
            if (name?.type !== "Literal" || typeof name.value !== "string") {
                collector.bails.push(
                    `${shown} calls ${hook} with a component name the scan can't read`,
                );
                return;
            }
            if (
                REGISTRY_HOOKS[hook as keyof typeof REGISTRY_HOOKS] ===
                "factory"
            ) {
                wholeEntry(name.value);
            } else {
                const { listed, rest } = selectionOf(args[1]);
                collector.use(name.value, listed, rest);
            }
            return;
        }
        if (hook === ANATOMY_HOOK) {
            const target = args[0] ? unwrap(args[0]) : undefined;
            let exported: string | undefined;
            if (target?.type === "Identifier") {
                exported = bindings.anatomies.get(target.name as string);
            } else if (
                target?.type === "MemberExpression" &&
                !target.computed &&
                (target.object as Node).type === "Identifier" &&
                bindings.anatomyNamespaces.has(
                    (target.object as Node).name as string,
                )
            ) {
                exported = (target.property as Node).name as string;
            }
            const entry = exported ? anatomyName(exported) : undefined;
            // Its surfaces hold the ripple's layer.
            if (exported && anatomyShowsIndication(exported)) {
                collector.indicated = true;
            }
            if (!entry) {
                collector.bails.push(
                    `${shown} calls ${hook} with an anatomy the scan can't name`,
                );
                return;
            }
            const optionsArg = args[1] ? unwrap(args[1]) : undefined;
            const selection =
                optionsArg?.type === "ObjectExpression"
                    ? (optionsArg.properties as Node[]).find(
                          (property) =>
                              property.type === "Property" &&
                              propertyName(property) === "selection",
                      )
                    : undefined;
            const { listed, rest } = selection
                ? selectionOf(selection.value as Node)
                : { listed: new Map<string, Values>(), rest: ALL as Values };
            collector.use(entry, listed, rest);
            return;
        }
        // registry.entry("name"), registry.preload("name")
        const callee = unwrap(node.callee as Node);
        const isTokenVarCall =
            (callee.type === "Identifier" &&
                bindings.tokenVars.has(callee.name as string)) ||
            (callee.type === "MemberExpression" &&
                !callee.computed &&
                (callee.object as Node).type === "Identifier" &&
                bindings.tokenVarNamespaces.has(
                    (callee.object as Node).name as string,
                ) &&
                (callee.property as Node).name === "tokenVar");
        if (isTokenVarCall) {
            const pathArg = args[0] ? unwrap(args[0]) : undefined;
            if (
                pathArg?.type === "Literal" &&
                typeof pathArg.value === "string"
            ) {
                collector.keepTokens.add(pathArg.value);
            } else {
                collector.dynamicTokens = true;
            }
            return;
        }
        if (
            callee.type === "MemberExpression" &&
            !callee.computed &&
            isRegistryExpr(callee.object as Node)
        ) {
            const method = (callee.property as Node).name as string;
            if (method === "entry" || method === "preload") {
                markSafeRegistryExpr(callee.object as Node);
                const name = args[0] ? unwrap(args[0]) : undefined;
                if (
                    name?.type === "Literal" &&
                    typeof name.value === "string"
                ) {
                    wholeEntry(name.value);
                } else {
                    collector.bails.push(
                        `${shown} reads the registry with a component name the scan can't read`,
                    );
                }
            } else if (method === "has") {
                markSafeRegistryExpr(callee.object as Node);
            }
        }
    };

    const reference = (name: string) => {
        const subpath =
            bindings.components.get(name) ??
            bindings.componentNamespaces.get(name);
        if (subpath) wholeModule(subpath);
        const boundSym = bindings.externalSymbols.get(name);
        if (boundSym) {
            applyFragment(boundSym.manifestPath, boundSym.symbol.full);
        }
        const boundNs = bindings.externalNamespaces.get(name);
        if (boundNs) {
            resolver?.resolve(boundNs.specifier, file);
        }
    };

    const walk = (value: unknown, parentKey?: string, parent?: Node): void => {
        if (Array.isArray(value)) {
            for (const item of value) walk(item, parentKey, parent);
            return;
        }
        if (!value || typeof value !== "object") return;
        const node = value as Node;
        if (typeof node.type !== "string") return;
        switch (node.type) {
            case "ImportDeclaration":
                return;
            case "ExportNamedDeclaration":
            case "ExportAllDeclaration":
                if (node.source) return;
                break;
            case "ImportExpression": {
                const source = unwrap(node.source as Node);
                if (source.type === "Literal") {
                    fromSource({ ...node, source, specifiers: [] }, true);
                }
                break;
            }
            case "JSXElement": {
                const opening = node.openingElement as Node;
                element(opening, node.children as Node[]);
                walk(opening.attributes, "attributes", opening);
                walk(node.children, "children", node);
                return;
            }
            case "JSXOpeningElement":
                element(node);
                walk(node.attributes, "attributes", node);
                return;
            case "JSXClosingElement":
                return;
            case "CallExpression":
                call(node);
                if (!safeNodes.has(node)) {
                    if (isRegistryExpr(node)) {
                        collector.bails.push(
                            `${shown} passes or reads the registry in a way the scan can't follow`,
                        );
                        markSafeRegistryExpr(node);
                    } else if (isPureformStateExpr(node)) {
                        collector.bails.push(
                            `${shown} passes or reads usePureform()'s state in a way the scan can't follow`,
                        );
                        markSafeStateExpr(node);
                    }
                }
                break;
            case "MemberExpression": {
                if (!node.computed) {
                    const prop = (node.property as Node).name as string;
                    if (
                        isRegistryExpr(node.object as Node) &&
                        (prop === "names" || prop === "has")
                    ) {
                        markSafeRegistryExpr(node.object as Node);
                    } else if (
                        isPureformStateExpr(node.object as Node) &&
                        prop !== "registry"
                    ) {
                        markSafeStateExpr(node.object as Node);
                    } else if (
                        (node.object as Node).type === "Identifier" &&
                        bindings.rootNamespaces.has(
                            (node.object as Node).name as string,
                        )
                    ) {
                        if (!isSensitiveHook(prop)) {
                            safeNodes.add(node.object as Node);
                        } else if (!safeNodes.has(node)) {
                            collector.bails.push(
                                `${shown} passes or reads a registry hook in a way the scan can't follow`,
                            );
                            safeNodes.add(node);
                            safeNodes.add(node.object as Node);
                        }
                    }
                }
                if (!safeNodes.has(node) && isRegistryExpr(node)) {
                    collector.bails.push(
                        `${shown} passes or reads the registry in a way the scan can't follow`,
                    );
                    markSafeRegistryExpr(node);
                }
                break;
            }
            // const registry = useRegistry() / const { registry } = usePureform() / const state = usePureform()
            case "VariableDeclarator": {
                const init = node.init as Node | null;
                const isTracked =
                    trackedDeclarators.has(node) &&
                    !exportedDeclarators.has(node);
                if (init && isRegistryExpr(init)) {
                    const id = node.id as Node;
                    if (isTracked && id.type === "Identifier") {
                        safeNodes.add(id);
                    } else if (
                        id.type === "ObjectPattern" &&
                        (id.properties as Node[]).every(
                            (prop) =>
                                prop.type === "Property" &&
                                !prop.computed &&
                                (propertyName(prop) === "names" ||
                                    propertyName(prop) === "has"),
                        )
                    ) {
                        // Safe non-lookup metadata destructuring (`{ names } = registry`).
                    } else {
                        collector.bails.push(
                            `${shown} passes or reads the registry in a way the scan can't follow`,
                        );
                    }
                    markSafeRegistryExpr(init);
                } else if (init && isPureformStateExpr(init)) {
                    const id = node.id as Node;
                    if (isTracked && id.type === "Identifier") {
                        safeNodes.add(id);
                    } else if (id.type === "ObjectPattern") {
                        for (const prop of id.properties as Node[]) {
                            if (prop.type === "Property" && !prop.computed) {
                                if (propertyName(prop) === "registry") {
                                    if (
                                        isTracked &&
                                        (prop.value as Node).type ===
                                            "Identifier"
                                    ) {
                                        safeNodes.add(prop.value as Node);
                                    } else {
                                        collector.bails.push(
                                            `${shown} passes or reads the registry in a way the scan can't follow`,
                                        );
                                    }
                                }
                            } else {
                                collector.bails.push(
                                    `${shown} passes or reads usePureform()'s state in a way the scan can't follow`,
                                );
                            }
                        }
                    } else {
                        collector.bails.push(
                            `${shown} passes or reads usePureform()'s state in a way the scan can't follow`,
                        );
                    }
                    markSafeStateExpr(init);
                }
                break;
            }
            case "BlockStatement": {
                const frame: ScopeFrame = {
                    registries: new Set(),
                    pureformStates: new Set(),
                    shadowed: new Set(),
                };
                scopeStack.push(frame);
                try {
                    registerBlockDecls(node.body as Node[], frame);
                    walk(node.body, "body", node);
                } finally {
                    scopeStack.pop();
                }
                return;
            }
            case "SwitchStatement": {
                walk(node.discriminant, "discriminant", node);
                const frame: ScopeFrame = {
                    registries: new Set(),
                    pureformStates: new Set(),
                    shadowed: new Set(),
                };
                scopeStack.push(frame);
                try {
                    const stmts = (node.cases as Node[]).flatMap(
                        (c) => (c.consequent as Node[]) ?? [],
                    );
                    registerBlockDecls(stmts, frame);
                    walk(node.cases, "cases", node);
                } finally {
                    scopeStack.pop();
                }
                return;
            }
            case "ForStatement":
            case "ForInStatement":
            case "ForOfStatement":
            case "CatchClause": {
                const frame: ScopeFrame = {
                    registries: new Set(),
                    pureformStates: new Set(),
                    shadowed: new Set(),
                };
                if (node.type === "CatchClause") {
                    collectPatternIds(node.param, frame.shadowed);
                } else {
                    const binding =
                        node.type === "ForStatement"
                            ? (node.init as Node | null)
                            : (node.left as Node | null);
                    if (
                        binding?.type === "VariableDeclaration" &&
                        binding.kind !== "var"
                    ) {
                        for (const d of binding.declarations as Node[]) {
                            collectPatternIds(d.id, frame.shadowed);
                        }
                    }
                }
                scopeStack.push(frame);
                try {
                    for (const [key, child] of Object.entries(node)) {
                        if (key === "type" || key === "typeAnnotation")
                            continue;
                        if (child && typeof child === "object") {
                            walk(child, key, node);
                        }
                    }
                } finally {
                    scopeStack.pop();
                }
                return;
            }
            case "FunctionDeclaration":
            case "FunctionExpression":
            case "ArrowFunctionExpression": {
                const frame: ScopeFrame = {
                    registries: new Set(),
                    pureformStates: new Set(),
                    shadowed: new Set(),
                };
                for (const param of (node.params as Node[]) ?? []) {
                    collectPatternIds(param, frame.shadowed);
                }
                if (node.id && (node.id as Node).type === "Identifier") {
                    frame.shadowed.add((node.id as Node).name as string);
                }
                scopeStack.push(frame);
                try {
                    for (const [key, child] of Object.entries(node)) {
                        if (key === "type" || key === "typeAnnotation")
                            continue;
                        if (child && typeof child === "object") {
                            walk(child, key, node);
                        }
                    }
                } finally {
                    scopeStack.pop();
                }
                return;
            }
            case "Identifier":
                if (!(
                    parent &&
                    ((parent.type === "MemberExpression" &&
                        parentKey === "property" &&
                        !parent.computed) ||
                        ((parent.type === "Property" ||
                            parent.type === "PropertyDefinition" ||
                            parent.type === "MethodDefinition") &&
                            parentKey === "key" &&
                            !parent.computed) ||
                        (parent.type === "ExportSpecifier" &&
                            parentKey === "exported") ||
                        parent.type === "LabeledStatement" ||
                        parent.type === "BreakStatement" ||
                        parent.type === "ContinueStatement")
                )) {
                    const name = node.name as string;
                    reference(name);
                    if (!safeNodes.has(node)) {
                        if (isLocalRegistry(name)) {
                            collector.bails.push(
                                `${shown} passes or reads the registry in a way the scan can't follow`,
                            );
                        } else if (isLocalPureformState(name)) {
                            collector.bails.push(
                                `${shown} passes or reads usePureform()'s state in a way the scan can't follow`,
                            );
                        } else if (
                            isSensitiveHook(bindings.hooks.get(name)) ||
                            bindings.rootNamespaces.has(name)
                        ) {
                            collector.bails.push(
                                `${shown} passes or reads a registry hook in a way the scan can't follow`,
                            );
                        }
                    }
                }
                return;
            default:
                if (isTypeNode(node)) return;
        }
        for (const [key, child] of Object.entries(node)) {
            if (key === "type" || key === "typeAnnotation") continue;
            if (child && typeof child === "object") walk(child, key, node);
        }
    };
    registerBlockDecls(
        parsed.program.body as unknown as Node[],
        scopeStack[0]!,
    );
    walk(parsed.program.body);
    return follow;
};

const listScripts = (
    path: string,
    skip: (path: string) => boolean,
    out: string[],
    pattern: RegExp = SCRIPT,
    visited: Set<string> = new Set(),
): void => {
    let stats;
    try {
        stats = statSync(path);
    } catch (error) {
        // A dangling or removed entry is nothing to read; anything else is a scan that
        // can't be trusted to be complete.
        if ((error as { code?: string }).code === "ENOENT") return;
        throw error;
    }
    if (stats.isFile()) {
        if (pattern.test(path) && !TEST.test(path) && !path.endsWith(".d.ts")) {
            out.push(path);
        }
        return;
    }
    if (!stats.isDirectory()) return;
    // A symlink back up the tree would otherwise be walked again and again: guard the
    // ancestor chain only, so a folder reached by a second path is still read.
    const real = realpathSync(path);
    if (visited.has(real)) return;
    visited.add(real);
    for (const name of readdirSync(path).sort()) {
        const child = join(path, name);
        if (name.startsWith(".") || SKIPPED.has(name) || skip(child)) continue;
        listScripts(child, skip, out, pattern, visited);
    }
    visited.delete(real);
};

/** Scans an app for the components and variant values it uses. */
export const scanUsage = (options: ScanOptions): ScanResult => {
    const root = resolve(options.root);
    const excluded = [
        resolve(options.outDir),
        ...(options.exclude ?? []).map((path) => resolve(root, path)),
    ];
    const skip = (path: string) =>
        excluded.some(
            (folder) => path === folder || path.startsWith(folder + sep),
        );
    const queue: string[] = [];
    for (const start of options.include ?? ["."]) {
        listScripts(resolve(root, start), skip, queue);
    }
    const collector = new Collector();
    const externalImports: ExternalImport[] = [];
    const resolver =
        options.resolveExternal !== false
            ? createManifestResolver()
            : undefined;
    const seen = new Set<string>();
    while (queue.length > 0) {
        const file = queue.shift()!;
        if (seen.has(file)) continue;
        seen.add(file);
        let source: string;
        try {
            source = readFileSync(file, "utf8");
        } catch {
            continue;
        }
        for (const next of scanFile(
            file,
            source,
            options,
            collector,
            externalImports,
            resolver,
        )) {
            if (
                !seen.has(next) &&
                !next.split(sep).includes("node_modules") &&
                !skip(next)
            ) {
                queue.push(next);
            }
        }
    }
    const files = [...seen];
    if (collector.bails.length > 0) {
        return {
            usage: undefined,
            warnings: [...new Set(collector.bails)],
            files,
            externalImports,
            manifestTokens: {
                vars: [],
                keepTokens: [...collector.keepTokens].sort(),
                runtimeTheme: false,
                dynamic: collector.dynamicTokens,
                unreadable: undefined,
            },
        };
    }

    const warnings: string[] = [];
    const manifestVars = new Set<string>();
    const manifestKeepTokens = new Set<string>(collector.keepTokens);
    let manifestRuntimeTheme = false;
    let manifestDynamic = collector.dynamicTokens;

    if (resolver) {
        const resolved = resolver.result();
        for (const externalUsage of resolved.usages) {
            collector.merge(externalUsage);
        }
        for (const externalDefaults of resolved.defaults) {
            collector.mergeDefaults(externalDefaults);
        }
        warnings.push(...resolved.warnings);
        for (const v of resolved.tokens.vars) manifestVars.add(v);
        for (const k of resolved.tokens.keepTokens) manifestKeepTokens.add(k);
        if (resolved.tokens.runtimeTheme) manifestRuntimeTheme = true;
        if (resolved.tokens.dynamic) manifestDynamic = true;
    }

    for (const extraUsage of options.extraUsages ?? []) {
        collector.merge(extraUsage);
    }
    for (const extraDefault of options.extraDefaults ?? []) {
        collector.mergeDefaults(extraDefault);
    }

    const usage = collector.usage();
    const providerDefaults = collector.providerDefaults();

    return {
        usage,
        warnings,
        files,
        externalImports,
        manifestTokens: {
            vars: [...manifestVars].sort(),
            keepTokens: [...manifestKeepTokens].sort(),
            runtimeTheme: manifestRuntimeTheme,
            dynamic: manifestDynamic,
            unreadable: undefined,
        },
        ...(providerDefaults && { providerDefaults }),
    };
};

const STYLE_OR_MARKUP = /\.(?:css|scss|sass|less|html|vue|svelte|astro|mdx?)$/;
const RUNTIME_THEME = /runtime-theme|themeScope\b|defineRuntimeTheme\b/;
// A custom property name built at runtime: `--${name}`, `--spacing-${name}`, or `"--" + name`.
const DYNAMIC_CUSTOM_PROPERTY = /--(?:[A-Za-z][\w-]*)?\$\{|["'`]--["'`]\s*\+/;

/** What the app's own files say about tokens, for pruning them: the custom properties they
 *  read (`var(--colors-brand)`, or `--colors-brand` in a Tailwind arbitrary value), and whether
 *  they use runtime themes, whose tokens a build can't see. */
export interface TokenUse {
    /** Custom property names without the `--`. */
    readonly vars: readonly string[];
    /** Dotted token refs/globs from `tokenVar("...")` calls or library manifests. */
    readonly keepTokens?: readonly string[];
    /** Whether a file uses runtime themes. */
    readonly runtimeTheme: boolean;
    /** Whether a file reads a custom property whose name it builds at runtime. */
    readonly dynamic: boolean;
    /** A file the scan couldn't read, which keeps every token. */
    readonly unreadable: string | undefined;
}

/** Reads the app's scripts, styles, and markup for the custom properties they use. */
export const scanTokenUse = (
    options: Pick<ScanOptions, "root" | "include" | "exclude" | "outDir">,
    scripts: readonly string[],
): TokenUse => {
    const root = resolve(options.root);
    const excluded = [
        resolve(options.outDir),
        ...(options.exclude ?? []).map((path) => resolve(root, path)),
    ];
    const skip = (path: string) =>
        excluded.some(
            (folder) => path === folder || path.startsWith(folder + sep),
        );
    const files = new Set(scripts);
    const others: string[] = [];
    // Styles and markup can sit outside the script `include`, such as a root `index.html`.
    let unreadable: string | undefined;
    try {
        listScripts(root, skip, others, STYLE_OR_MARKUP);
    } catch (error) {
        unreadable = (error as { path?: string }).path ?? root;
    }
    for (const file of others) files.add(file);
    const vars = new Set<string>();
    let runtimeTheme = false;
    let dynamic = false;
    for (const file of files) {
        let source: string;
        try {
            source = readFileSync(file, "utf8");
        } catch {
            unreadable ??= file;
            continue;
        }
        if (RUNTIME_THEME.test(source)) runtimeTheme = true;
        if (DYNAMIC_CUSTOM_PROPERTY.test(source)) dynamic = true;
        for (const match of source.matchAll(/--([A-Za-z][\w-]*)/g)) {
            vars.add(match[1]!);
        }
    }
    return { vars: [...vars].sort(), runtimeTheme, dynamic, unreadable };
};
