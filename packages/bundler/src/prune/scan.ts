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
    UsageManifestWrapper,
    VariantUsage,
} from "@pureform/generate";
import { parseSync } from "oxc-parser";

import { REGISTRY_ID, toPosix } from "../options";
import {
    extractStaticStrings,
    findLeadingJsdoc,
    findMatchingWrapperRule,
    manifestToWrapperSignature,
    parsePureformJsdoc,
    resolveWrapperSignature,
    ruleToWrapperSignature,
    wrapperSignatureToManifest,
} from "./grammar";
import type {
    GrammarBinding,
    ParsedJsdocTags,
    ScannerGrammarOptions,
    SourceComment,
    WrapperSignature,
} from "./grammar";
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
    /** Convention-based and JSDoc-annotated wrapper scanning options. */
    readonly grammar?: ScannerGrammarOptions;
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
    /** Exported wrapper signatures discovered on scanned entry files, for `pureform.usage.json`. */
    readonly wrappers?: Readonly<Record<string, UsageManifestWrapper>>;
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
    /** Custom property names (without leading `--`) passed to `token`-bound wrappers. */
    readonly vars = new Set<string>();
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

/** Non-lookup `Registry` / `WebRegistry` members that never access component entries. */
export const REGISTRY_SAFE_MEMBERS = new Set([
    "names",
    "has",
    "vars",
    "themeAttribute",
    "themeAttributes",
    "cssIcons",
    "version",
    "icons",
]);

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
    readonly hasCssIcons: Set<string>; // locals bound to `hasCssIcon` from `@pureform/styling-web`
    readonly tokenVarNamespaces: Set<string>;
    readonly localImports: Map<
        string,
        { readonly file: string; readonly imported: string }
    >;
    readonly localNamespaces: Map<string, string>;
    readonly externalWrappers: Map<string, WrapperSignature>;
    readonly externalWrapperNamespaces: Map<
        string,
        ReadonlyMap<string, WrapperSignature>
    >;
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
    readonly externalImportIds: Set<string>;
}

interface TopLevelFn {
    readonly name: string;
    readonly idNode?: Node;
    readonly fnNode: Node;
    readonly exportedNames: string[];
    readonly jsdoc: ParsedJsdocTags | undefined;
}

interface ReexportEdge {
    readonly file: string;
    readonly local?: string;
    readonly exported?: string;
    readonly all?: boolean;
}

interface ParsedFile {
    readonly file: string;
    readonly shown: string;
    readonly body: Node[];
    readonly bindings: Bindings;
    readonly follow: string[];
    readonly topLevelFns: TopLevelFn[];
    readonly reexports: ReexportEdge[];
}

const isFunctionNode = (node: Node | null | undefined): node is Node =>
    node !== null &&
    node !== undefined &&
    (node.type === "FunctionDeclaration" ||
        node.type === "FunctionExpression" ||
        node.type === "ArrowFunctionExpression");

const bodyTouchesPureform = (
    fnNode: Node,
    bindings: Bindings,
    knownWrappers: ReadonlySet<string>,
): boolean => {
    let found = false;
    const visit = (value: unknown): void => {
        if (found) return;
        if (Array.isArray(value)) {
            for (const item of value) visit(item);
            return;
        }
        if (!value || typeof value !== "object") return;
        const node = value as Node;
        if (typeof node.type !== "string" || isTypeNode(node)) return;
        if (node.type === "Identifier" || node.type === "JSXIdentifier") {
            const name = node.name as string;
            if (
                bindings.components.has(name) ||
                bindings.componentNamespaces.has(name) ||
                bindings.hooks.has(name) ||
                bindings.rootNamespaces.has(name) ||
                bindings.anatomies.has(name) ||
                bindings.anatomyNamespaces.has(name) ||
                bindings.registries.has(name) ||
                bindings.tokenVars.has(name) ||
                bindings.hasCssIcons.has(name) ||
                bindings.tokenVarNamespaces.has(name) ||
                knownWrappers.has(name)
            ) {
                found = true;
                return;
            }
        }
        for (const [key, child] of Object.entries(node)) {
            if (
                key === "type" ||
                key === "typeAnnotation" ||
                key === "params"
            ) {
                continue;
            }
            if (child && typeof child === "object") visit(child);
        }
    };
    visit(fnNode.body);
    return found;
};

/** Phase 1: parse one file, collect imports/exports/re-exports and top-level function declarations. */
const parseFilePhase1 = (
    file: string,
    source: string,
    options: ScanOptions,
    collector: Collector,
    externalImports: ExternalImport[],
    resolver?: ManifestResolver,
): ParsedFile | undefined => {
    const shown = toPosix(relative(options.root, file));
    const parsed = parseSync(file, source, { sourceType: "module" });
    if (parsed.errors.length > 0) {
        collector.bails.push(
            `${shown} doesn't parse (${parsed.errors[0]!.message})`,
        );
        return undefined;
    }
    const follow: string[] = [];
    const reexports: ReexportEdge[] = [];
    const bindings: Bindings = {
        components: new Map(),
        componentNamespaces: new Map(),
        hooks: new Map(),
        rootNamespaces: new Set(),
        anatomies: new Map(),
        anatomyNamespaces: new Set(),
        registries: new Set(),
        tokenVars: new Set(),
        hasCssIcons: new Set(),
        tokenVarNamespaces: new Set(),
        localImports: new Map(),
        localNamespaces: new Map(),
        externalWrappers: new Map(),
        externalWrapperNamespaces: new Map(),
        externalSymbols: new Map(),
        externalNamespaces: new Map(),
        externalImportIds: new Set(),
    };

    const applyFragment = (
        manifestPath: string,
        fragment: UsageManifestFragment,
    ) => {
        collector.mergeFragment(fragment);
        if (resolver) {
            for (const dep of fragment.packages ?? []) {
                resolver.resolve(dep, manifestPath);
            }
        }
    };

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

    const fromSource = (node: Node, reexport: boolean) => {
        const sourceNode = node.source as Node | null;
        if (!sourceNode || typeof sourceNode.value !== "string") return;
        const specifier = sourceNode.value;
        if (node.importKind === "type" || node.exportKind === "type") return;
        const all = (node.specifiers as Node[] | undefined) ?? [];
        const specifiers = all.filter(
            (item) => item.importKind !== "type" && item.exportKind !== "type",
        );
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
                } else if (item.type === "ImportSpecifier") {
                    const imported = (item.imported as Node).name as string;
                    if (imported === "tokenVar") {
                        bindings.tokenVars.add(local);
                    } else if (imported === "hasCssIcon") {
                        bindings.hasCssIcons.add(local);
                    }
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
            if (target && SCRIPT.test(target)) {
                follow.push(target);
                if (reexport) {
                    if (node.type === "ExportAllDeclaration") {
                        reexports.push({ file: target, all: true });
                    } else {
                        for (const item of specifiers) {
                            reexports.push({
                                file: target,
                                local: (item.local as Node).name as string,
                                exported: (item.exported as Node)
                                    .name as string,
                            });
                        }
                    }
                } else {
                    for (const item of specifiers) {
                        const local = (item.local as Node).name as string;
                        if (item.type === "ImportNamespaceSpecifier") {
                            bindings.localNamespaces.set(local, target);
                        } else if (item.type === "ImportDefaultSpecifier") {
                            bindings.localImports.set(local, {
                                file: target,
                                imported: "default",
                            });
                        } else if (item.type === "ImportSpecifier") {
                            bindings.localImports.set(local, {
                                file: target,
                                imported: (item.imported as Node)
                                    .name as string,
                            });
                        }
                    }
                }
            }
            return;
        }
        if (parsePackageSpecifier(specifier)) {
            externalImports.push({ specifier, importer: file });
            if (
                !reexport &&
                node.type === "ImportDeclaration" &&
                specifiers.length > 0
            ) {
                // Check explicit `grammar.wrappers` rules targeting this external package.
                const explicitMatched = new Set<string>();
                for (const item of specifiers) {
                    const local = (item.local as Node).name as string;
                    if (item.type === "ImportNamespaceSpecifier") {
                        bindings.externalImportIds.add(local);
                        continue;
                    }
                    const imported =
                        item.type === "ImportDefaultSpecifier"
                            ? "default"
                            : ((item.imported as Node).name as string);
                    const rule = findMatchingWrapperRule(
                        options.grammar?.wrappers,
                        imported,
                        specifier,
                    );
                    if (rule) {
                        bindings.externalWrappers.set(
                            local,
                            ruleToWrapperSignature(rule),
                        );
                        explicitMatched.add(local);
                    } else {
                        bindings.externalImportIds.add(local);
                    }
                }
                if (resolver) {
                    const resolved = resolver.lookupEntry(specifier, file);
                    if (resolved) {
                        if (!resolved.entry.symbols) {
                            resolver.resolve(specifier, file);
                        }
                        for (const item of specifiers) {
                            const local = (item.local as Node).name as string;
                            if (explicitMatched.has(local)) continue;
                            if (item.type === "ImportNamespaceSpecifier") {
                                bindings.externalNamespaces.set(local, {
                                    specifier,
                                    manifestPath: resolved.manifestPath,
                                    entry: resolved.entry,
                                });
                                if (resolved.entry.wrappers) {
                                    const nsMap = new Map<
                                        string,
                                        WrapperSignature
                                    >();
                                    for (const [wName, wDef] of Object.entries(
                                        resolved.entry.wrappers,
                                    )) {
                                        nsMap.set(
                                            wName,
                                            manifestToWrapperSignature(
                                                wName,
                                                wDef,
                                            ),
                                        );
                                    }
                                    bindings.externalWrapperNamespaces.set(
                                        local,
                                        nsMap,
                                    );
                                }
                            } else {
                                const imported =
                                    item.type === "ImportDefaultSpecifier"
                                        ? "default"
                                        : ((item.imported as Node)
                                              .name as string);
                                const manifestWrappers =
                                    resolved.entry.wrappers;
                                const manifestWrapper =
                                    manifestWrappers &&
                                    Object.hasOwn(manifestWrappers, imported)
                                        ? manifestWrappers[imported]
                                        : undefined;
                                if (manifestWrapper) {
                                    bindings.externalWrappers.set(
                                        local,
                                        manifestToWrapperSignature(
                                            imported,
                                            manifestWrapper,
                                        ),
                                    );
                                    continue;
                                }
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
                if (explicitMatched.size === specifiers.length) return;
            }
            if (resolver) resolver.resolve(specifier, file);
        }
    };

    const body = parsed.program.body as unknown as Node[];
    const comments = parsed.comments as unknown as readonly SourceComment[];
    const topLevelFns: TopLevelFn[] = [];
    const fnByLocalName = new Map<string, TopLevelFn>();

    const registerFn = (
        name: string,
        fnNode: Node,
        stmtStart: number | undefined,
        exportedNames: string[],
        idNode?: Node,
    ) => {
        const leading = findLeadingJsdoc(source, comments, stmtStart);
        const jsdoc = parsePureformJsdoc(source, leading);
        const entry: TopLevelFn = {
            name,
            ...(idNode && { idNode }),
            fnNode,
            exportedNames,
            jsdoc,
        };
        topLevelFns.push(entry);
        fnByLocalName.set(name, entry);
    };

    for (const stmt of body) {
        if (
            stmt.type === "ImportDeclaration" ||
            stmt.type === "ExportAllDeclaration" ||
            (stmt.type === "ExportNamedDeclaration" && stmt.source)
        ) {
            fromSource(stmt, stmt.type !== "ImportDeclaration");
            continue;
        }
        const stmtStart = stmt.start as number | undefined;
        if (stmt.type === "ExportNamedDeclaration" && stmt.declaration) {
            const decl = stmt.declaration as Node;
            if (decl.type === "FunctionDeclaration" && decl.id) {
                const id = decl.id as Node;
                const name = id.name as string;
                registerFn(name, decl, stmtStart, [name], id);
            } else if (decl.type === "VariableDeclaration") {
                for (const d of decl.declarations as Node[]) {
                    const id = d.id as Node;
                    const init = d.init ? unwrap(d.init as Node) : undefined;
                    if (id.type === "Identifier" && isFunctionNode(init)) {
                        const name = id.name as string;
                        registerFn(name, init, stmtStart, [name], id);
                    }
                }
            }
        } else if (stmt.type === "ExportDefaultDeclaration") {
            const decl = stmt.declaration as Node;
            if (decl.type === "FunctionDeclaration") {
                const id = decl.id as Node | null;
                const name = id ? (id.name as string) : "default";
                registerFn(name, decl, stmtStart, ["default"], id ?? undefined);
            } else {
                const unwrapped = unwrap(decl);
                if (isFunctionNode(unwrapped)) {
                    registerFn("default", unwrapped, stmtStart, ["default"]);
                }
            }
        } else if (stmt.type === "FunctionDeclaration" && stmt.id) {
            const id = stmt.id as Node;
            registerFn(id.name as string, stmt, stmtStart, [], id);
        } else if (stmt.type === "VariableDeclaration") {
            for (const d of stmt.declarations as Node[]) {
                const id = d.id as Node;
                const init = d.init ? unwrap(d.init as Node) : undefined;
                if (id.type === "Identifier" && isFunctionNode(init)) {
                    registerFn(id.name as string, init, stmtStart, [], id);
                }
            }
        }
    }

    // Handle local `export { foo as bar }` and `export default foo` statements.
    for (const stmt of body) {
        if (
            stmt.type === "ExportNamedDeclaration" &&
            !stmt.source &&
            !stmt.declaration
        ) {
            for (const spec of (stmt.specifiers as Node[]) ?? []) {
                if (spec.exportKind === "type") continue;
                const local = (spec.local as Node).name as string;
                const exported = (spec.exported as Node).name as string;
                const fn = fnByLocalName.get(local);
                if (fn) {
                    if (!fn.exportedNames.includes(exported)) {
                        fn.exportedNames.push(exported);
                    }
                } else {
                    const localImp = bindings.localImports.get(local);
                    if (localImp) {
                        reexports.push({
                            file: localImp.file,
                            local: localImp.imported,
                            exported,
                        });
                    }
                }
            }
        } else if (stmt.type === "ExportDefaultDeclaration") {
            const decl = stmt.declaration as Node;
            if (decl.type === "Identifier") {
                const local = decl.name as string;
                const fn = fnByLocalName.get(local);
                if (fn) {
                    if (!fn.exportedNames.includes("default")) {
                        fn.exportedNames.push("default");
                    }
                } else {
                    const localImp = bindings.localImports.get(local);
                    if (localImp) {
                        reexports.push({
                            file: localImp.file,
                            local: localImp.imported,
                            exported: "default",
                        });
                    }
                }
            }
        }
    }

    // Queue literal relative dynamic imports during Phase 1 so lazy-loaded local files
    // are discovered before wrapper resolution.
    const collectDynamicImports = (node: unknown): void => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) {
            for (const item of node) collectDynamicImports(item);
            return;
        }
        const n = node as Node;
        const type = n.type as string | undefined;
        if (!type) return;
        if (type.startsWith("TS") && !type.endsWith("Expression")) return;
        if (type === "ImportExpression") {
            const src = n.source as Node | undefined;
            if (src?.type === "Literal" && typeof src.value === "string") {
                const spec = src.value;
                if (spec.startsWith(".") || isAbsolute(spec)) {
                    const target = resolveRelative(file, spec);
                    if (target && SCRIPT.test(target)) follow.push(target);
                }
            }
        }
        for (const [k, v] of Object.entries(n)) {
            if (k === "type" || k === "typeAnnotation") continue;
            if (v && typeof v === "object") collectDynamicImports(v);
        }
    };
    collectDynamicImports(body);

    return {
        file,
        shown,
        body,
        bindings,
        follow,
        topLevelFns,
        reexports,
    };
};

interface ResolvedWrappers {
    readonly local: Map<string, Map<string, WrapperSignature>>;
    readonly exported: Map<string, Map<string, WrapperSignature>>;
    readonly byNode: Map<string, WeakMap<Node, WrapperSignature>>;
    readonly declIds: Map<string, WeakSet<Node>>;
    resolveExport(
        file: string,
        exportName: string,
        visited?: Set<string>,
    ): WrapperSignature | undefined;
    resolveAllExports(
        file: string,
        visited?: Set<string>,
    ): Map<string, WrapperSignature>;
}

const resolveAllWrappers = (
    parsedFiles: ReadonlyMap<string, ParsedFile>,
    options: ScanOptions,
    collector: Collector,
): ResolvedWrappers => {
    const local = new Map<string, Map<string, WrapperSignature>>();
    const exported = new Map<string, Map<string, WrapperSignature>>();
    const byNode = new Map<string, WeakMap<Node, WrapperSignature>>();
    const declIds = new Map<string, WeakSet<Node>>();

    for (const file of parsedFiles.keys()) {
        local.set(file, new Map());
        exported.set(file, new Map());
        byNode.set(file, new WeakMap());
        declIds.set(file, new WeakSet());
    }

    const resolveExport = (
        file: string,
        exportName: string,
        visited = new Set<string>(),
    ): WrapperSignature | undefined => {
        const visitKey = `${file}\0${exportName}`;
        if (visited.has(visitKey)) return undefined;
        visited.add(visitKey);
        const direct = exported.get(file)?.get(exportName);
        if (direct) return direct;
        const pf = parsedFiles.get(file);
        if (!pf) return undefined;
        for (const edge of pf.reexports) {
            if (edge.all && exportName !== "default") {
                const found = resolveExport(edge.file, exportName, visited);
                if (found) return found;
            } else if (edge.exported === exportName && edge.local) {
                const found = resolveExport(edge.file, edge.local, visited);
                if (found) return found;
            }
        }
        return undefined;
    };

    const resolveAllExports = (
        file: string,
        visited = new Set<string>(),
    ): Map<string, WrapperSignature> => {
        const out = new Map<string, WrapperSignature>();
        if (visited.has(file)) return out;
        visited.add(file);
        const direct = exported.get(file);
        if (direct) {
            for (const [k, v] of direct) out.set(k, v);
        }
        const pf = parsedFiles.get(file);
        if (!pf) return out;
        for (const edge of pf.reexports) {
            if (edge.all) {
                for (const [k, v] of resolveAllExports(edge.file, visited)) {
                    if (k !== "default" && !out.has(k)) out.set(k, v);
                }
            } else if (edge.exported && edge.local) {
                const found = resolveExport(edge.file, edge.local);
                if (found && !out.has(edge.exported)) {
                    out.set(edge.exported, found);
                }
            }
        }
        return out;
    };

    // Fixed-point across files so wrapper chains (e.g. useDocsSlots -> lookupStaticEntry) resolve.
    let changed = true;
    while (changed) {
        changed = false;
        for (const [file, pf] of parsedFiles) {
            const fileLocal = local.get(file)!;
            const fileExported = exported.get(file)!;
            const fileByNode = byNode.get(file)!;
            const fileDeclIds = declIds.get(file)!;

            const knownNames = new Set<string>([
                ...fileLocal.keys(),
                ...pf.bindings.externalWrappers.keys(),
                ...pf.bindings.externalWrapperNamespaces.keys(),
            ]);
            for (const [localName, imp] of pf.bindings.localImports) {
                if (resolveExport(imp.file, imp.imported)) {
                    knownNames.add(localName);
                }
            }
            for (const [localNs, targetFile] of pf.bindings.localNamespaces) {
                if (resolveAllExports(targetFile).size > 0) {
                    knownNames.add(localNs);
                }
            }

            for (const fn of pf.topLevelFns) {
                if (fileLocal.has(fn.name)) continue;
                const explicitRule = findMatchingWrapperRule(
                    options.grammar?.wrappers,
                    fn.name,
                );
                const touchesPureform = bodyTouchesPureform(
                    fn.fnNode,
                    pf.bindings,
                    knownNames,
                );
                const sig = resolveWrapperSignature({
                    name: fn.name,
                    fnNode: fn.fnNode,
                    jsdoc: fn.jsdoc,
                    explicitRule,
                    touchesPureform,
                    ...(options.grammar !== undefined && {
                        options: options.grammar,
                    }),
                });
                if (!sig) continue;
                fileLocal.set(fn.name, sig);
                fileByNode.set(fn.fnNode, sig);
                if (fn.idNode) fileDeclIds.add(fn.idNode);
                for (const expName of fn.exportedNames) {
                    fileExported.set(expName, sig);
                }
                changed = true;
            }
        }
    }

    // Report any invalid JSDoc diagnostics as bailouts.
    for (const [file, fileLocal] of local) {
        const shown = parsedFiles.get(file)!.shown;
        for (const sig of fileLocal.values()) {
            for (const err of sig.errors ?? []) {
                collector.bails.push(`${shown}: ${err}`);
            }
        }
    }

    return {
        local,
        exported,
        byNode,
        declIds,
        resolveExport,
        resolveAllExports,
    };
};

/** Phase 2: walk one parsed file's AST with wrapper awareness and collect usage. */
const scanFilePhase2 = (
    parsedFile: ParsedFile,
    options: ScanOptions,
    collector: Collector,
    resolver: ManifestResolver | undefined,
    activeWrappers: ReadonlyMap<string, WrapperSignature>,
    activeWrapperNamespaces: ReadonlyMap<
        string,
        ReadonlyMap<string, WrapperSignature>
    >,
    localWrappersByNode: WeakMap<Node, WrapperSignature>,
    wrapperDeclIds: WeakSet<Node>,
    wrapperBodyComponents: Map<WrapperSignature, Set<string>>,
    wrapperHasExternalBody: Set<WrapperSignature>,
    wrapperCalls: Map<WrapperSignature, Set<WrapperSignature>>,
): void => {
    const { file, shown, body, bindings } = parsedFile;
    const nonWrapperLocalDecls = new Set<string>();

    interface WrapperFrame {
        readonly sig: WrapperSignature;
        readonly scopeDepth: number;
        readonly selfName?: string;
    }
    const wrapperStack: WrapperFrame[] = [];

    const recordBodyComponent = (entry: string) => {
        for (const frame of wrapperStack) {
            let set = wrapperBodyComponents.get(frame.sig);
            if (!set) {
                set = new Set();
                wrapperBodyComponents.set(frame.sig, set);
            }
            set.add(entry);
        }
    };

    const recordBodyExternal = () => {
        for (const frame of wrapperStack) {
            wrapperHasExternalBody.add(frame.sig);
        }
    };

    const recordWrapperCall = (calleeSig: WrapperSignature) => {
        for (const frame of wrapperStack) {
            let set = wrapperCalls.get(frame.sig);
            if (!set) {
                set = new Set();
                wrapperCalls.set(frame.sig, set);
            }
            set.add(calleeSig);
        }
    };

    const applyFragment = (
        manifestPath: string,
        fragment: UsageManifestFragment,
        forwards?: readonly UsageManifestPropForward[],
        props?: ReadonlyMap<string, Values>,
    ) => {
        recordBodyExternal();
        collector.mergeFragment(fragment, forwards, props);
        if (resolver) {
            for (const dep of fragment.packages ?? []) {
                resolver.resolve(dep, manifestPath);
            }
        }
    };

    const indicationEntry = (subpath: string, entry: string): boolean => {
        if (entry !== INDICATION.entry || subpath === INDICATION.entry) {
            return false;
        }
        collector.indicated = true;
        recordBodyComponent(INDICATION.entry);
        return true;
    };

    const wholeModule = (subpath: string) => {
        const usage = (COMPONENT_USAGE as Record<string, ComponentUsage>)[
            subpath
        ];
        if (!usage) return;
        for (const entry of Object.keys(usage.entries)) {
            if (indicationEntry(subpath, entry)) continue;
            recordBodyComponent(entry);
            collector.use(entry, new Map(), ALL);
        }
        for (const rule of usage.conditional ?? []) {
            for (const entry of Object.keys(rule.entries)) {
                if (indicationEntry(subpath, entry)) continue;
                recordBodyComponent(entry);
                collector.use(entry, new Map(), ALL);
            }
        }
    };
    const wholeEntry = (entry: string) => {
        recordBodyComponent(entry);
        collector.use(entry, new Map(), ALL);
    };

    const inOutDir = (specifier: string): string | undefined => {
        if (specifier === REGISTRY_ID) return "";
        if (!specifier.startsWith(".") && !isAbsolute(specifier))
            return undefined;
        const target = resolve(file, "..", specifier.split("?")[0]!);
        if (target === options.outDir) return "";
        if (!target.startsWith(options.outDir + sep)) return undefined;
        return toPosix(relative(options.outDir, target));
    };

    const handleDynamicImport = (node: Node) => {
        const source = unwrap(node.source as Node);
        if (source.type !== "Literal" || typeof source.value !== "string") {
            return;
        }
        const specifier = source.value;
        const binding = BINDING.exec(specifier);
        if (binding) {
            const subpath = binding[2];
            if (subpath === undefined) {
                collector.bails.push(
                    `${shown} imports ${specifier} dynamically, whose registry hooks the scan can't follow`,
                );
            } else if (!subpath.startsWith("internal/")) {
                if (!(subpath in COMPONENT_USAGE)) {
                    collector.bails.push(
                        `${shown} imports ${specifier}, which pruning doesn't know`,
                    );
                } else {
                    wholeModule(subpath);
                }
            }
            return;
        }
        if (inOutDir(specifier) !== undefined) {
            collector.bails.push(
                `${shown} imports the generated registry dynamically, which the scan can't follow`,
            );
            return;
        }
        if (parsePackageSpecifier(specifier) && resolver) {
            resolver.resolve(specifier, file);
        }
    };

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

    // Whether an indication expression, as written, has no layer: `noIndication`,
    // `materialIndication({ ripple: false })`, or `defineIndication({ … })` (or an object)
    // without `layer: true`.
    const isLayerlessExpr = (input: Node | null | undefined): boolean => {
        if (!input) return false;
        const node = unwrap(
            input.type === "JSXExpressionContainer"
                ? (input.expression as Node)
                : input,
        );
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
        const opts = arg ? unwrap(arg) : undefined;
        if (hook === INDICATION.define) return objectLayerless(opts);
        if (hook !== INDICATION.material) return false;
        if (opts?.type !== "ObjectExpression") return false;
        return (opts.properties as Node[]).some((property) => {
            if (property.type !== "Property") return false;
            if (propertyName(property) !== "ripple") return false;
            const ripple = unwrap(property.value as Node);
            return ripple.type === "Literal" && ripple.value === false;
        });
    };

    const isLayerless = (value: Node | null): boolean =>
        value?.type === "JSXExpressionContainer" && isLayerlessExpr(value);

    const applyDefaultsExpr = (input: Node | null | undefined) => {
        const object = input
            ? unwrap(
                  input.type === "JSXExpressionContainer"
                      ? (input.expression as Node)
                      : input,
              )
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

    const providerDefaults = (attribute: Node) => {
        if (attribute.type !== "JSXAttribute") {
            collector.allVariants = true;
            return;
        }
        if ((attribute.name as Node).name !== PROVIDER.defaults) return;
        const value = attribute.value as Node | null;
        if (value?.type === "JSXExpressionContainer") {
            const expr = value.expression as Node;
            if (boundParamKind(expr) === "defaults") return;
        }
        applyDefaultsExpr(value);
    };

    const safeNodes = new WeakSet<Node>();
    const exportedDeclarators = new WeakSet<Node>();
    const trackedDeclarators = new WeakSet<Node>();

    const wrapperNarrowsVariants = (sig: WrapperSignature): boolean => {
        if (sig.defaultSelection === "defaults") return true;
        for (const b of Object.values(sig.params)) {
            if (b === "selection" || typeof b !== "string") return true;
        }
        for (const b of Object.values(sig.props)) {
            if (b === "selection" || typeof b !== "string") return true;
        }
        return false;
    };

    const isShadowedBelow = (name: string, depth: number): boolean => {
        for (let i = scopeStack.length - 1; i > depth; i--) {
            const frame = scopeStack[i]!;
            if (
                frame.shadowed.has(name) ||
                frame.registries.has(name) ||
                frame.pureformStates.has(name)
            ) {
                return true;
            }
        }
        return false;
    };

    const boundParamKind = (
        input: Node | null | undefined,
    ): GrammarBinding | undefined => {
        if (!input || wrapperStack.length === 0) return undefined;
        const current = wrapperStack.at(-1)!;
        const bodyBindings = current.sig.bodyBindings;
        if (!bodyBindings) return undefined;
        const node = unwrap(
            input.type === "JSXExpressionContainer"
                ? (input.expression as Node)
                : input,
        );
        if (node.type === "Identifier") {
            const idName = node.name as string;
            if (isShadowedBelow(idName, current.scopeDepth)) return undefined;
            return bodyBindings.locals.get(idName);
        }
        if (
            node.type === "MemberExpression" &&
            !node.computed &&
            (node.object as Node).type === "Identifier" &&
            (node.property as Node).type === "Identifier"
        ) {
            const objName = (node.object as Node).name as string;
            if (isShadowedBelow(objName, current.scopeDepth)) return undefined;
            return bodyBindings.memberProps
                .get(objName)
                ?.get((node.property as Node).name as string);
        }
        return undefined;
    };

    const markParamBindingIds = (pattern: unknown): void => {
        if (!pattern || typeof pattern !== "object") return;
        const p = pattern as Node;
        if (p.type === "Identifier") {
            safeNodes.add(p);
        } else if (p.type === "AssignmentPattern") {
            markParamBindingIds(p.left);
        } else if (p.type === "RestElement") {
            markParamBindingIds(p.argument);
        } else if (p.type === "ArrayPattern") {
            for (const el of (p.elements as unknown[]) ?? []) {
                markParamBindingIds(el);
            }
        } else if (p.type === "ObjectPattern") {
            for (const prop of (p.properties as Node[]) ?? []) {
                if (prop.type === "RestElement") {
                    markParamBindingIds(prop.argument);
                } else if (prop.type === "Property") {
                    markParamBindingIds(prop.value);
                }
            }
        }
    };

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

    const isShadowed = (name: string): boolean => {
        for (let i = scopeStack.length - 1; i >= 1; i--) {
            const frame = scopeStack[i]!;
            if (
                frame.shadowed.has(name) ||
                frame.registries.has(name) ||
                frame.pureformStates.has(name)
            ) {
                return true;
            }
        }
        return false;
    };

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
        if (boundParamKind(node) === "registry") return true;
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
        if (boundParamKind(node) === "registry") {
            if (
                node.type === "MemberExpression" &&
                (node.object as Node).type === "Identifier"
            ) {
                safeNodes.add(node.object as Node);
            }
            return;
        }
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

    const resolveAnatomyExpr = (
        input: Node | undefined,
    ): { readonly entry: string; readonly exported: string } | undefined => {
        const target = input ? unwrap(input) : undefined;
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
        return entry && exported ? { entry, exported } : undefined;
    };

    const resolveWrapperCallee = (
        callee: Node,
    ):
        | { readonly sig: WrapperSignature; readonly safeTarget: Node }
        | undefined => {
        const node = unwrap(callee);
        if (node.type === "Identifier") {
            const name = node.name as string;
            if (!isShadowed(name)) {
                const sig = activeWrappers.get(name);
                return sig ? { sig, safeTarget: node } : undefined;
            }
            for (let i = wrapperStack.length - 1; i >= 0; i--) {
                const entry = wrapperStack[i]!;
                if (
                    entry.selfName === name &&
                    !isShadowedBelow(name, entry.scopeDepth)
                ) {
                    return { sig: entry.sig, safeTarget: node };
                }
            }
            return undefined;
        }
        if (
            node.type === "MemberExpression" &&
            !node.computed &&
            (node.object as Node).type === "Identifier" &&
            (node.property as Node).type === "Identifier"
        ) {
            const nsName = (node.object as Node).name as string;
            if (isShadowed(nsName)) return undefined;
            const ns = activeWrapperNamespaces.get(nsName);
            const sig = ns?.get((node.property as Node).name as string);
            return sig ? { sig, safeTarget: node.object as Node } : undefined;
        }
        return undefined;
    };

    const resolveWrapperJsx = (name: Node): WrapperSignature | undefined => {
        if (name.type === "JSXIdentifier") {
            const local = name.name as string;
            if (!isShadowed(local)) return activeWrappers.get(local);
            for (let i = wrapperStack.length - 1; i >= 0; i--) {
                const entry = wrapperStack[i]!;
                if (
                    entry.selfName === local &&
                    !isShadowedBelow(local, entry.scopeDepth)
                ) {
                    return entry.sig;
                }
            }
            return undefined;
        }
        if (
            name.type === "JSXMemberExpression" &&
            (name.object as Node).type === "JSXIdentifier" &&
            (name.property as Node).type === "JSXIdentifier"
        ) {
            const nsName = (name.object as Node).name as string;
            if (isShadowed(nsName)) return undefined;
            return activeWrapperNamespaces
                .get(nsName)
                ?.get((name.property as Node).name as string);
        }
        return undefined;
    };

    const applyWrapperBindings = (
        sig: WrapperSignature,
        boundArgs: ReadonlyArray<{
            readonly binding: GrammarBinding;
            readonly expr: Node | undefined;
            readonly jsxBooleanShorthand?: boolean;
        }>,
    ) => {
        recordWrapperCall(sig);
        if (sig.opaque) {
            collector.bails.push(
                `${shown} calls opaque wrapper ${sig.name}, which the scan can't follow`,
            );
            return;
        }
        for (const comp of sig.keep) wholeEntry(comp);
        for (const tok of sig.keepTokens) collector.keepTokens.add(tok);
        if (sig.dynamicTokens) collector.dynamicTokens = true;

        const targetComponents: string[] = [];
        let deferredComponentOrAnatomy = false;
        let hasNonForwardedSelectionOrVariant = false;
        let hasSelection = false;
        let selectionResult: { listed: Map<string, Values>; rest: Values } = {
            listed: new Map(),
            rest: new Set(),
        };
        const pairedVariants = new Map<string, Values>();

        for (const { binding, expr, jsxBooleanShorthand } of boundArgs) {
            if (typeof binding === "object" && binding.kind === "variant") {
                if (expr && boundParamKind(expr)) continue;
                const values: Values = jsxBooleanShorthand
                    ? new Set(["true"])
                    : expr
                      ? staticValues(expr)
                      : new Set();
                if (binding.component) {
                    recordBodyComponent(binding.component);
                    if (collector.entries.has(binding.component)) {
                        collector.add(binding.component, binding.group, values);
                    } else {
                        collector.use(
                            binding.component,
                            new Map([[binding.group, values]]),
                            ALL,
                        );
                    }
                } else {
                    if (expr || jsxBooleanShorthand) {
                        hasNonForwardedSelectionOrVariant = true;
                    }
                    const existing = pairedVariants.get(binding.group);
                    pairedVariants.set(
                        binding.group,
                        existing ? union(existing, values) : values,
                    );
                }
                continue;
            }
            switch (binding) {
                case "registry": {
                    if (!expr || !isRegistryExpr(expr)) {
                        collector.bails.push(
                            `${shown} passes a non-registry expression to ${sig.name}'s registry parameter`,
                        );
                    } else {
                        markSafeRegistryExpr(expr);
                    }
                    break;
                }
                case "component": {
                    if (expr && boundParamKind(expr) === "component") {
                        deferredComponentOrAnatomy = true;
                        break;
                    }
                    const names = extractStaticStrings(expr);
                    if (!names || names.length === 0) {
                        collector.bails.push(
                            `${shown} calls ${sig.name} with a component name the scan can't read`,
                        );
                    } else {
                        targetComponents.push(...names);
                    }
                    break;
                }
                case "anatomy": {
                    if (expr && boundParamKind(expr) === "anatomy") {
                        deferredComponentOrAnatomy = true;
                        break;
                    }
                    const resolved = resolveAnatomyExpr(expr);
                    if (!resolved) {
                        collector.bails.push(
                            `${shown} calls ${sig.name} with an anatomy the scan can't name`,
                        );
                    } else {
                        if (anatomyShowsIndication(resolved.exported)) {
                            collector.indicated = true;
                            recordBodyComponent(INDICATION.entry);
                        }
                        targetComponents.push(resolved.entry);
                    }
                    break;
                }
                case "selection": {
                    if (expr && boundParamKind(expr) === "selection") break;
                    const unwrapped = expr ? unwrap(expr) : undefined;
                    const isNullish =
                        !unwrapped ||
                        (unwrapped.type === "Literal" &&
                            unwrapped.value === null) ||
                        (unwrapped.type === "Identifier" &&
                            unwrapped.name === "undefined");
                    if (!isNullish) {
                        hasNonForwardedSelectionOrVariant = true;
                    }
                    const nextSel = isNullish
                        ? {
                              listed: new Map<string, Values>(),
                              rest: new Set<string>(),
                          }
                        : selectionOf(unwrapped);
                    if (!hasSelection) {
                        hasSelection = true;
                        selectionResult = nextSel;
                    } else {
                        const mergedListed = new Map<string, Values>();
                        const allGroups = new Set([
                            ...selectionResult.listed.keys(),
                            ...nextSel.listed.keys(),
                        ]);
                        for (const group of allGroups) {
                            const a =
                                selectionResult.listed.get(group) ??
                                selectionResult.rest;
                            const b = nextSel.listed.get(group) ?? nextSel.rest;
                            mergedListed.set(group, union(a, b));
                        }
                        selectionResult = {
                            listed: mergedListed,
                            rest: union(selectionResult.rest, nextSel.rest),
                        };
                    }
                    break;
                }
                case "indication": {
                    if (!expr) break;
                    if (boundParamKind(expr) === "indication") break;
                    collector.indicated = true;
                    recordBodyComponent(INDICATION.entry);
                    if (!isLayerlessExpr(expr)) collector.layerless = false;
                    break;
                }
                case "defaults": {
                    if (!expr) break;
                    if (boundParamKind(expr) === "defaults") break;
                    applyDefaultsExpr(expr);
                    break;
                }
                case "token": {
                    if (expr && boundParamKind(expr) === "token") break;
                    const tokens = extractStaticStrings(expr);
                    if (!tokens) {
                        collector.dynamicTokens = true;
                    } else {
                        for (const tok of tokens) {
                            if (tok.startsWith("--")) {
                                collector.vars.add(tok.slice(2));
                            } else {
                                collector.keepTokens.add(tok);
                            }
                        }
                    }
                    break;
                }
            }
        }

        if (deferredComponentOrAnatomy && hasNonForwardedSelectionOrVariant) {
            collector.bails.push(
                `${shown} passes a fixed selection to ${sig.name} for a forwarded component, which the scan can't follow`,
            );
            return;
        }

        for (const comp of targetComponents) {
            recordBodyComponent(comp);
            if (hasSelection) {
                const mergedListed = new Map(selectionResult.listed);
                for (const [group, values] of pairedVariants) {
                    const existing = mergedListed.get(group);
                    mergedListed.set(
                        group,
                        existing ? union(existing, values) : values,
                    );
                }
                collector.use(comp, mergedListed, selectionResult.rest);
            } else if (sig.defaultSelection === "defaults") {
                collector.use(comp, new Map(pairedVariants), new Set());
            } else if (pairedVariants.size > 0) {
                collector.use(comp, new Map(pairedVariants), ALL);
            } else {
                wholeEntry(comp);
            }
        }
    };

    const applyWrapperCall = (sig: WrapperSignature, args: Node[]) => {
        if (args.some((arg) => arg.type === "SpreadElement")) {
            collector.bails.push(
                `${shown} spreads arguments into wrapper ${sig.name}, which the scan can't follow`,
            );
            return;
        }
        const boundArgs: Array<{
            binding: GrammarBinding;
            expr: Node | undefined;
        }> = [];
        for (const [idxStr, binding] of Object.entries(sig.params)) {
            boundArgs.push({ binding, expr: args[Number(idxStr)] });
        }
        const propEntries = Object.entries(sig.props);
        if (propEntries.length > 0) {
            const optIdx = sig.optionsArg ?? 0;
            const optArg = args[optIdx] ? unwrap(args[optIdx]!) : undefined;
            const isNullish =
                !optArg ||
                (optArg.type === "Literal" && optArg.value === null) ||
                (optArg.type === "Identifier" && optArg.name === "undefined");
            if (optArg && optArg.type === "ObjectExpression") {
                const propMap = new Map<string, Node>();
                let hasDynamicProp = false;
                for (const prop of optArg.properties as Node[]) {
                    if (prop.type !== "Property") {
                        hasDynamicProp = true;
                        continue;
                    }
                    const key = propertyName(prop);
                    if (key === undefined) {
                        hasDynamicProp = true;
                    } else {
                        propMap.set(key, prop.value as Node);
                    }
                }
                if (hasDynamicProp) {
                    collector.bails.push(
                        `${shown} passes dynamic options into wrapper ${sig.name}, which the scan can't follow`,
                    );
                    return;
                }
                for (const [key, binding] of propEntries) {
                    boundArgs.push({ binding, expr: propMap.get(key) });
                }
            } else if (!isNullish) {
                for (const [, binding] of propEntries) {
                    boundArgs.push({ binding, expr: optArg });
                }
            } else {
                for (const [, binding] of propEntries) {
                    boundArgs.push({ binding, expr: undefined });
                }
            }
        }
        applyWrapperBindings(sig, boundArgs);
    };

    const applyWrapperJsx = (sig: WrapperSignature, opening: Node) => {
        const propMap = new Map<
            string,
            { expr: Node | undefined; shorthand: boolean }
        >();
        for (const attr of opening.attributes as Node[]) {
            if (attr.type === "JSXSpreadAttribute") {
                collector.bails.push(
                    `${shown} spreads props into wrapper <${sig.name}>, which the scan can't follow`,
                );
                return;
            }
            const propName = (attr.name as Node).name as string;
            const val = attr.value as Node | null;
            if (val === null) {
                propMap.set(propName, { expr: undefined, shorthand: true });
            } else if (val.type === "JSXExpressionContainer") {
                const expr = val.expression as Node;
                propMap.set(propName, {
                    expr: expr.type === "JSXEmptyExpression" ? undefined : expr,
                    shorthand: false,
                });
            } else {
                propMap.set(propName, { expr: val, shorthand: false });
            }
        }
        const boundArgs: Array<{
            binding: GrammarBinding;
            expr: Node | undefined;
            jsxBooleanShorthand?: boolean;
        }> = [];
        for (const [key, binding] of Object.entries(sig.props)) {
            const entry = propMap.get(key);
            boundArgs.push({
                binding,
                expr: entry?.expr,
                ...(entry?.shorthand !== undefined && {
                    jsxBooleanShorthand: entry.shorthand,
                }),
            });
        }
        applyWrapperBindings(sig, boundArgs);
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
                        const val = attribute.value as Node | null;
                        layerless =
                            boundParamKind(val) === "indication" ||
                            isLayerless(val);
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
        const wrapperSig = resolveWrapperJsx(name);
        if (wrapperSig) {
            applyWrapperJsx(wrapperSig, opening);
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
            if (wrapperStack.length > 0 && !isShadowed(local)) {
                if (
                    bindings.externalImportIds.has(local) ||
                    (!activeWrappers.has(local) &&
                        !activeWrapperNamespaces.has(local) &&
                        (bindings.localImports.has(local) ||
                            bindings.localNamespaces.has(local) ||
                            nonWrapperLocalDecls.has(local)))
                ) {
                    recordBodyExternal();
                }
            }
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
        for (const entry of Object.keys(usage.entries)) {
            if (!indicationEntry(subpath, entry)) {
                recordBodyComponent(entry);
            }
        }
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
            if (
                prop === INDICATION.prop &&
                boundParamKind(attrVal) !== "indication" &&
                !isLayerless(attrVal)
            ) {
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
                    recordBodyComponent(entry);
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

    const isForwardedSelectionExpr = (input: Node | undefined): boolean => {
        if (!input) return true;
        if (boundParamKind(input) === "selection") return true;
        let current = unwrap(input);
        if (
            current.type === "ArrowFunctionExpression" ||
            current.type === "FunctionExpression"
        ) {
            const fnBody = current.body as Node;
            if (fnBody.type === "BlockStatement") {
                const stmts = fnBody.body as Node[];
                if (
                    stmts.length === 1 &&
                    stmts[0]!.type === "ReturnStatement" &&
                    stmts[0]!.argument
                ) {
                    current = unwrap(stmts[0]!.argument as Node);
                } else {
                    return false;
                }
            } else {
                current = unwrap(fnBody);
            }
        }
        if (boundParamKind(current) === "selection") return true;
        if (current.type !== "ObjectExpression") return false;
        for (const prop of current.properties as Node[]) {
            if (prop.type !== "Property" || prop.computed) return false;
            const key = propertyName(prop);
            if (!key) return false;
            const valBinding = boundParamKind(prop.value as Node);
            if (
                !valBinding ||
                typeof valBinding === "string" ||
                valBinding.group !== key
            ) {
                return false;
            }
        }
        return true;
    };

    const call = (node: Node) => {
        const args = node.arguments as Node[];
        const wrapperHit = resolveWrapperCallee(node.callee as Node);
        if (wrapperHit) {
            safeNodes.add(wrapperHit.safeTarget);
            applyWrapperCall(wrapperHit.sig, args);
            return;
        }
        const hook = hookOf(node.callee as Node);
        if (hook) markSafeHookCallee(node.callee as Node);
        if (hook === INDICATION.hook) {
            collector.indicated = true;
            recordBodyComponent(INDICATION.entry);
        }
        if (hook && hook in REGISTRY_HOOKS) {
            const name = args[0] ? unwrap(args[0]) : undefined;
            if (name && boundParamKind(name) === "component") {
                const top = wrapperStack.at(-1)!;
                const isFactory =
                    REGISTRY_HOOKS[hook as keyof typeof REGISTRY_HOOKS] ===
                    "factory";
                if (isFactory && wrapperNarrowsVariants(top.sig)) {
                    collector.bails.push(
                        `${shown} calls ${hook} inside narrowing wrapper ${top.sig.name}`,
                    );
                } else if (
                    !isFactory &&
                    args[1] &&
                    !isForwardedSelectionExpr(args[1]) &&
                    wrapperNarrowsVariants(top.sig)
                ) {
                    collector.bails.push(
                        `${shown} passes a non-forwarded selection to ${hook} inside wrapper ${top.sig.name}`,
                    );
                }
                return;
            }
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
            } else if (args[1] && boundParamKind(args[1]) === "selection") {
                recordBodyComponent(name.value);
                collector.use(name.value, new Map(), new Set());
            } else {
                const { listed, rest } = selectionOf(args[1]);
                recordBodyComponent(name.value);
                collector.use(name.value, listed, rest);
            }
            return;
        }
        if (hook === ANATOMY_HOOK) {
            const target = args[0] ? unwrap(args[0]) : undefined;
            if (target && boundParamKind(target) === "anatomy") {
                const top = wrapperStack.at(-1)!;
                const optionsArg = args[1] ? unwrap(args[1]) : undefined;
                const isNullish =
                    !optionsArg ||
                    (optionsArg.type === "Literal" &&
                        optionsArg.value === null) ||
                    (optionsArg.type === "Identifier" &&
                        optionsArg.name === "undefined");
                if (!isNullish && wrapperNarrowsVariants(top.sig)) {
                    if (optionsArg.type !== "ObjectExpression") {
                        collector.bails.push(
                            `${shown} passes non-object options to ${hook} inside wrapper ${top.sig.name}`,
                        );
                        return;
                    }
                    const props = optionsArg.properties as Node[];
                    if (
                        props.some(
                            (p) => p.type === "SpreadElement" || p.computed,
                        )
                    ) {
                        collector.bails.push(
                            `${shown} spreads or computes options for ${hook} inside wrapper ${top.sig.name}`,
                        );
                        return;
                    }
                    const selection = props.find(
                        (property) =>
                            property.type === "Property" &&
                            propertyName(property) === "selection",
                    );
                    const selectionVal = selection?.value as Node | undefined;
                    if (
                        selectionVal &&
                        !isForwardedSelectionExpr(selectionVal)
                    ) {
                        collector.bails.push(
                            `${shown} passes a non-forwarded selection to ${hook} inside wrapper ${top.sig.name}`,
                        );
                    }
                }
                return;
            }
            const resolved = resolveAnatomyExpr(target);
            // Its surfaces hold the ripple's layer.
            if (resolved && anatomyShowsIndication(resolved.exported)) {
                collector.indicated = true;
                recordBodyComponent(INDICATION.entry);
            }
            if (!resolved) {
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
            const selectionVal = selection?.value as Node | undefined;
            const { listed, rest } =
                selectionVal && boundParamKind(selectionVal) === "selection"
                    ? {
                          listed: new Map<string, Values>(),
                          rest: new Set<string>() as Values,
                      }
                    : selectionVal
                      ? selectionOf(selectionVal)
                      : {
                            listed: new Map<string, Values>(),
                            rest: ALL as Values,
                        };
            recordBodyComponent(resolved.entry);
            collector.use(resolved.entry, listed, rest);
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
            if (pathArg && boundParamKind(pathArg) === "token") {
                return;
            }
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
        const isHasCssIconCall =
            (callee.type === "Identifier" &&
                bindings.hasCssIcons.has(callee.name as string)) ||
            (callee.type === "MemberExpression" &&
                !callee.computed &&
                (callee.object as Node).type === "Identifier" &&
                bindings.tokenVarNamespaces.has(
                    (callee.object as Node).name as string,
                ) &&
                (callee.property as Node).name === "hasCssIcon");
        if (isHasCssIconCall) {
            if (args[0] && isRegistryExpr(args[0])) {
                markSafeRegistryExpr(args[0]);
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
                const safeWrapper = wrapperStack.find((w) => w.sig.safe);
                if (safeWrapper) {
                    collector.bails.push(
                        `${shown} marks ${safeWrapper.sig.name} as @pureform-safe, but its body calls registry.${method}(...)`,
                    );
                    return;
                }
                const name = args[0] ? unwrap(args[0]) : undefined;
                if (name && boundParamKind(name) === "component") {
                    const top = wrapperStack.at(-1)!;
                    if (wrapperNarrowsVariants(top.sig)) {
                        collector.bails.push(
                            `${shown} calls registry.${method} inside narrowing wrapper ${top.sig.name}`,
                        );
                    }
                    return;
                }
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
            recordBodyExternal();
            resolver?.resolve(boundNs.specifier, file);
        }
        if (wrapperStack.length > 0 && !isShadowed(name)) {
            if (
                bindings.externalImportIds.has(name) ||
                (!activeWrappers.has(name) &&
                    !activeWrapperNamespaces.has(name) &&
                    (bindings.localImports.has(name) ||
                        bindings.localNamespaces.has(name) ||
                        nonWrapperLocalDecls.has(name)))
            ) {
                recordBodyExternal();
            }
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
                handleDynamicImport(node);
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
                        REGISTRY_SAFE_MEMBERS.has(prop)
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
                                REGISTRY_SAFE_MEMBERS.has(
                                    propertyName(prop) ?? "",
                                ),
                        )
                    ) {
                        // Safe non-lookup metadata destructuring (`{ vars, names } = registry`).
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
                    markParamBindingIds(param);
                }
                if (node.id && (node.id as Node).type === "Identifier") {
                    frame.shadowed.add((node.id as Node).name as string);
                }
                const wrapperSig = localWrappersByNode.get(node);
                scopeStack.push(frame);
                if (wrapperSig) {
                    const selfName =
                        node.id && (node.id as Node).type === "Identifier"
                            ? ((node.id as Node).name as string)
                            : undefined;
                    wrapperStack.push({
                        sig: wrapperSig,
                        scopeDepth: scopeStack.length - 1,
                        ...(selfName !== undefined && { selfName }),
                    });
                }
                try {
                    for (const [key, child] of Object.entries(node)) {
                        if (key === "type" || key === "typeAnnotation")
                            continue;
                        if (child && typeof child === "object") {
                            walk(child, key, node);
                        }
                    }
                } finally {
                    if (wrapperSig) wrapperStack.pop();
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
                        const isParamDecl =
                            parent &&
                            (parent.type === "FunctionDeclaration" ||
                                parent.type === "FunctionExpression" ||
                                parent.type === "ArrowFunctionExpression") &&
                            (parentKey === "params" || parentKey === "id");
                        const isPatternBinding =
                            parent &&
                            ((parent.type === "AssignmentPattern" &&
                                parentKey === "left") ||
                                parent.type === "RestElement" ||
                                parent.type === "ObjectPattern" ||
                                parent.type === "ArrayPattern" ||
                                (parent.type === "Property" &&
                                    parentKey === "value" &&
                                    wrapperDeclIds.has(node)));
                        if (
                            !isParamDecl &&
                            !isPatternBinding &&
                            boundParamKind(node) === "registry"
                        ) {
                            collector.bails.push(
                                `${shown} passes or reads the registry in a way the scan can't follow`,
                            );
                        } else if (isLocalRegistry(name)) {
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
                        } else if (
                            !wrapperDeclIds.has(node) &&
                            !isShadowed(name) &&
                            !(
                                parent &&
                                parent.type === "ExportDefaultDeclaration" &&
                                parentKey === "declaration"
                            ) &&
                            !(
                                parent &&
                                parent.type === "ExportSpecifier" &&
                                parentKey === "local"
                            ) &&
                            (activeWrappers.has(name) ||
                                activeWrapperNamespaces.has(name))
                        ) {
                            collector.bails.push(
                                `${shown} passes or references wrapper ${name} in a way the scan can't follow`,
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
    registerBlockDecls(body, scopeStack[0]!);
    const collectNonWrapperDecl = (decl: Node) => {
        if (
            (decl.type === "FunctionDeclaration" ||
                decl.type === "ClassDeclaration") &&
            decl.id
        ) {
            if (!localWrappersByNode.has(decl)) {
                nonWrapperLocalDecls.add((decl.id as Node).name as string);
            }
        } else if (decl.type === "VariableDeclaration") {
            for (const d of decl.declarations as Node[]) {
                const init = d.init ? unwrap(d.init as Node) : undefined;
                if (
                    init &&
                    (init.type === "Literal" ||
                        (init.type === "TemplateLiteral" &&
                            (init.expressions as Node[]).length === 0))
                ) {
                    continue;
                }
                if (init && localWrappersByNode.has(init)) continue;
                collectPatternIds(d.id as Node, nonWrapperLocalDecls);
            }
        }
    };
    for (const stmt of body) {
        if (
            stmt.type === "ExportNamedDeclaration" &&
            !stmt.source &&
            stmt.declaration
        ) {
            collectNonWrapperDecl(stmt.declaration as Node);
        } else if (
            stmt.type === "ExportDefaultDeclaration" &&
            stmt.declaration
        ) {
            collectNonWrapperDecl(stmt.declaration as Node);
        } else {
            collectNonWrapperDecl(stmt);
        }
    }
    walk(body);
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
    const entryFiles: string[] = [];
    for (const start of options.include ?? ["."]) {
        const before = queue.length;
        listScripts(resolve(root, start), skip, queue);
        for (let i = before; i < queue.length; i++) {
            entryFiles.push(queue[i]!);
        }
    }
    const collector = new Collector();
    const externalImports: ExternalImport[] = [];
    const resolver =
        options.resolveExternal !== false
            ? createManifestResolver()
            : undefined;
    const seen = new Set<string>();
    const parsedFiles = new Map<string, ParsedFile>();

    // Phase 1: parse all reachable files and collect declarations/imports/re-exports.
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
        const parsedFile = parseFilePhase1(
            file,
            source,
            options,
            collector,
            externalImports,
            resolver,
        );
        if (!parsedFile) continue;
        parsedFiles.set(file, parsedFile);
        for (const next of parsedFile.follow) {
            if (
                !seen.has(next) &&
                !next.split(sep).includes("node_modules") &&
                !skip(next)
            ) {
                queue.push(next);
            }
        }
    }

    // Resolve wrapper signatures across all parsed files (fixed-point).
    const wrappers = resolveAllWrappers(parsedFiles, options, collector);

    // Phase 2: walk every file's AST with active wrapper signatures and body exemptions.
    const wrapperBodyComponents = new Map<WrapperSignature, Set<string>>();
    const wrapperHasExternalBody = new Set<WrapperSignature>();
    const wrapperCalls = new Map<WrapperSignature, Set<WrapperSignature>>();
    for (const [file, parsedFile] of parsedFiles) {
        const activeWrappers = new Map<string, WrapperSignature>();
        const activeWrapperNamespaces = new Map<
            string,
            ReadonlyMap<string, WrapperSignature>
        >();

        for (const [localName, sig] of wrappers.local.get(file) ?? []) {
            activeWrappers.set(localName, sig);
        }
        for (const [localName, imp] of parsedFile.bindings.localImports) {
            const sig = wrappers.resolveExport(imp.file, imp.imported);
            if (sig) activeWrappers.set(localName, sig);
        }
        for (const [localNs, targetFile] of parsedFile.bindings
            .localNamespaces) {
            const nsExports = wrappers.resolveAllExports(targetFile);
            if (nsExports.size > 0) {
                activeWrapperNamespaces.set(localNs, nsExports);
            }
        }
        for (const [localName, sig] of parsedFile.bindings.externalWrappers) {
            activeWrappers.set(localName, sig);
        }
        for (const [localNs, nsMap] of parsedFile.bindings
            .externalWrapperNamespaces) {
            activeWrapperNamespaces.set(localNs, nsMap);
        }

        scanFilePhase2(
            parsedFile,
            options,
            collector,
            resolver,
            activeWrappers,
            activeWrapperNamespaces,
            wrappers.byNode.get(file)!,
            wrappers.declIds.get(file)!,
            wrapperBodyComponents,
            wrapperHasExternalBody,
            wrapperCalls,
        );
    }

    // Close wrapper body components and external-body flags over chained wrapper calls.
    let propagated = true;
    while (propagated) {
        propagated = false;
        for (const [caller, callees] of wrapperCalls) {
            for (const callee of callees) {
                if (
                    wrapperHasExternalBody.has(callee) &&
                    !wrapperHasExternalBody.has(caller)
                ) {
                    wrapperHasExternalBody.add(caller);
                    propagated = true;
                }
                const calleeComps = wrapperBodyComponents.get(callee);
                if (calleeComps && calleeComps.size > 0) {
                    let callerComps = wrapperBodyComponents.get(caller);
                    if (!callerComps) {
                        callerComps = new Set();
                        wrapperBodyComponents.set(caller, callerComps);
                    }
                    for (const comp of calleeComps) {
                        if (!callerComps.has(comp)) {
                            callerComps.add(comp);
                            propagated = true;
                        }
                    }
                }
            }
        }
    }

    const sameWrapperBindings = (
        a: WrapperSignature,
        b: WrapperSignature,
    ): boolean =>
        a.optionsArg === b.optionsArg &&
        a.defaultSelection === b.defaultSelection &&
        a.safe === b.safe &&
        a.opaque === b.opaque &&
        JSON.stringify(a.params) === JSON.stringify(b.params) &&
        JSON.stringify(a.props) === JSON.stringify(b.props);

    const exportedSigByName = new Map<string, WrapperSignature>();
    const opaqueExports = new Set<string>();
    for (const entryFile of entryFiles) {
        for (const [expName, sig] of wrappers.resolveAllExports(entryFile)) {
            if (opaqueExports.has(expName)) continue;
            if (wrapperHasExternalBody.has(sig)) {
                opaqueExports.add(expName);
                exportedSigByName.delete(expName);
                continue;
            }
            const bodyComps = wrapperBodyComponents.get(sig);
            const mergedSig: WrapperSignature =
                bodyComps && bodyComps.size > 0
                    ? {
                          ...sig,
                          keep: [
                              ...new Set([...sig.keep, ...bodyComps]),
                          ].sort(),
                      }
                    : sig;
            const prev = exportedSigByName.get(expName);
            if (!prev) {
                exportedSigByName.set(expName, mergedSig);
            } else if (sameWrapperBindings(prev, mergedSig)) {
                exportedSigByName.set(expName, {
                    ...prev,
                    keep: [
                        ...new Set([...prev.keep, ...mergedSig.keep]),
                    ].sort(),
                    keepTokens: [
                        ...new Set([
                            ...prev.keepTokens,
                            ...mergedSig.keepTokens,
                        ]),
                    ].sort(),
                    dynamicTokens:
                        prev.dynamicTokens || mergedSig.dynamicTokens,
                });
            } else {
                opaqueExports.add(expName);
                exportedSigByName.delete(expName);
            }
        }
    }

    const exportedWrappers: Record<string, UsageManifestWrapper> = {};
    for (const [expName, sig] of exportedSigByName) {
        exportedWrappers[expName] = wrapperSignatureToManifest(sig);
    }
    for (const expName of opaqueExports) {
        exportedWrappers[expName] = { opaque: true };
    }

    const files = [...seen];
    if (collector.bails.length > 0) {
        return {
            usage: undefined,
            warnings: [...new Set(collector.bails)],
            files,
            externalImports,
            manifestTokens: {
                vars: [...collector.vars].sort(),
                keepTokens: [...collector.keepTokens].sort(),
                runtimeTheme: false,
                dynamic: collector.dynamicTokens,
                unreadable: undefined,
            },
        };
    }

    const warnings: string[] = [];
    const manifestVars = new Set<string>(collector.vars);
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
        ...(Object.keys(exportedWrappers).length > 0 && {
            wrappers: exportedWrappers,
        }),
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
