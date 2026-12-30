// Per-symbol producer scanner: inspects exported components of a library subpath and produces
// `UsageManifestSymbol` entries recording unconditional usage (`always`), prop-gated conditional
// usage (`when`), prop-to-variant forwarding (`forward`), and conservative fallback (`full`).

import { readFileSync } from "node:fs";
import { isAbsolute } from "node:path";

import {
    BINDING_PACKAGES,
    COMPONENT_USAGE,
} from "@pureform/binding-core/usage";
import type { ComponentUsage } from "@pureform/binding-core/usage";
import { resolveRelative } from "@pureform/generate";
import type {
    UsageManifestFragment,
    UsageManifestPredicate,
    UsageManifestPropForward,
    UsageManifestSymbol,
    UsageManifestWhenRule,
    VariantUsage,
} from "@pureform/generate";
import { parseSync } from "oxc-parser";

import {
    extractStaticStrings,
    findLeadingJsdoc,
    findMatchingWrapperRule,
    parsePureformJsdoc,
    resolveWrapperSignature,
} from "./grammar";
import type {
    AstNode,
    GrammarBinding,
    ParsedJsdocTags,
    ScannerGrammarOptions,
    WrapperSignature,
} from "./grammar";
import { parsePackageSpecifier } from "./manifest";
import {
    ALL,
    evaluatePropPredicate,
    isDefinitelyFalse,
    isDefinitelyFalsy,
    normalizeJsxText,
    normalizeJsxTextCandidates,
} from "./predicates";
import type { StaticValues } from "./predicates";

type Node = Record<string, unknown>;

const SCRIPT = /\.[cm]?[jt]sx?$/;

const FACTORY_HOOKS = new Set([
    "useClassFactory",
    "useLazyClassFactory",
    "useStyleFactory",
]);

const collectPatternNames = (pattern: unknown, out: Set<string>): void => {
    if (!pattern || typeof pattern !== "object") return;
    const p = pattern as Node;
    if (p.type === "Identifier") {
        out.add(p.name as string);
    } else if (p.type === "AssignmentPattern") {
        collectPatternNames(p.left, out);
    } else if (p.type === "RestElement") {
        collectPatternNames(p.argument, out);
    } else if (p.type === "ArrayPattern") {
        for (const el of (p.elements as unknown[]) ?? []) {
            collectPatternNames(el, out);
        }
    } else if (p.type === "ObjectPattern") {
        for (const prop of (p.properties as Node[]) ?? []) {
            if (prop.type === "RestElement") {
                collectPatternNames(prop.argument, out);
            } else if (prop.type === "Property") {
                collectPatternNames(prop.value, out);
            }
        }
    }
};

const BINDING_SET = new Set<string>(BINDING_PACKAGES);
const BINDING_PREFIXES = BINDING_PACKAGES.map((pkg) => `${pkg}/`);

const bindingSubpath = (specifier: string): string | undefined => {
    for (const prefix of BINDING_PREFIXES) {
        if (specifier.startsWith(prefix)) return specifier.slice(prefix.length);
    }
    return undefined;
};

const unwrap = (node: Node): Node => {
    let current = node;
    while (
        [
            "ParenthesizedExpression",
            "TSAsExpression",
            "TSSatisfiesExpression",
            "TSNonNullExpression",
            "TSTypeAssertion",
        ].includes(current.type as string)
    ) {
        current = current.expression as Node;
    }
    return current;
};

const unionValues = (a: StaticValues, b: StaticValues): StaticValues =>
    a === ALL || b === ALL ? ALL : new Set([...a, ...b]);

const staticValues = (input: Node | null | undefined): StaticValues => {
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
            return unionValues(a, b);
        }
        case "JSXExpressionContainer":
            return (node.expression as Node).type === "JSXEmptyExpression"
                ? new Set()
                : staticValues(node.expression as Node);
        default:
            return ALL;
    }
};

/** Unwraps verified React `memo(...)`/`forwardRef(...)` wrappers and TS casts. */
const unwrapComponentFn = (
    input: Node | null | undefined,
    bindings?: ModuleBindings,
): Node | undefined => {
    if (!input) return undefined;
    let current = unwrap(input);
    while (current.type === "CallExpression") {
        const callee = unwrap(current.callee as Node);
        let isReactWrapper = false;
        if (callee.type === "Identifier") {
            const name = callee.name as string;
            isReactWrapper = bindings
                ? bindings.reactWrappers.has(name)
                : name === "memo" || name === "forwardRef";
        } else if (
            callee.type === "MemberExpression" &&
            !callee.computed &&
            (callee.object as Node).type === "Identifier" &&
            (callee.property as Node).type === "Identifier"
        ) {
            const obj = (callee.object as Node).name as string;
            const prop = (callee.property as Node).name as string;
            isReactWrapper =
                (prop === "memo" || prop === "forwardRef") &&
                (bindings ? bindings.reactNamespaces.has(obj) : true);
        }
        if (!isReactWrapper) return undefined;
        const firstArg = (current.arguments as Node[])[0];
        if (!firstArg) return undefined;
        current = unwrap(firstArg);
    }
    if (
        current.type === "FunctionDeclaration" ||
        current.type === "FunctionExpression" ||
        current.type === "ArrowFunctionExpression"
    ) {
        return current;
    }
    return undefined;
};

interface ModuleBindings {
    readonly components: Map<string, string>;
    readonly componentNamespaces: Map<string, string>;
    readonly rootHooks: Set<string>;
    readonly rootHookNames: Map<string, string>;
    readonly externalPackages: Map<string, string>;
    readonly externalNamespaces: Map<string, string>;
    readonly localImports: Map<
        string,
        { readonly file: string; readonly imported: string }
    >;
    readonly localNamespaces: Map<string, string>;
    readonly localDecls: Map<string, Node>;
    readonly declJsdoc: Map<string, ParsedJsdocTags>;
    readonly touchesPureform: boolean;
    readonly mutatedLocals: Set<string>;
    readonly bailLocals: Set<string>;
    readonly solidShow: Set<string>;
    readonly solidSwitch: Set<string>;
    readonly solidMatch: Set<string>;
    readonly splitPropsFns: Set<string>;
    readonly reactWrappers: Set<string>;
    readonly reactNamespaces: Set<string>;
}

interface ParsedModule {
    readonly file: string;
    readonly program: Node;
    readonly bindings: ModuleBindings;
    readonly moduleEffectNodes: readonly Node[];
    readonly hasSideEffectImport: boolean;
    readonly localDependencies: readonly string[];
}

const parseModule = (
    file: string,
    cache: Map<string, ParsedModule | null>,
    isPureformPackage: (specifier: string, importer: string) => boolean,
): ParsedModule | null => {
    if (cache.has(file)) return cache.get(file)!;
    let source: string;
    try {
        source = readFileSync(file, "utf8");
    } catch {
        cache.set(file, null);
        return null;
    }
    const parsed = parseSync(file, source);
    if (parsed.errors.length > 0) {
        cache.set(file, null);
        return null;
    }
    const program = parsed.program as unknown as Node;
    const comments = (parsed.comments ?? []) as readonly {
        readonly type: "Line" | "Block";
        readonly value: string;
        readonly start: number;
        readonly end: number;
    }[];
    let touchesPureform = false;
    const bindings: ModuleBindings = {
        components: new Map(),
        componentNamespaces: new Map(),
        rootHooks: new Set(),
        rootHookNames: new Map(),
        externalPackages: new Map(),
        externalNamespaces: new Map(),
        localImports: new Map(),
        localNamespaces: new Map(),
        localDecls: new Map(),
        declJsdoc: new Map(),
        touchesPureform: false,
        mutatedLocals: new Set(),
        bailLocals: new Set(),
        solidShow: new Set(),
        solidSwitch: new Set(),
        solidMatch: new Set(),
        splitPropsFns: new Set(),
        reactWrappers: new Set(),
        reactNamespaces: new Set(),
    };
    const moduleEffectNodes: Node[] = [];
    const localDeps = new Set<string>();
    let hasSideEffectImport = false;

    for (const stmt of program.body as Node[]) {
        if (stmt.type === "ImportDeclaration") {
            if (stmt.importKind === "type") continue;
            const specifier = (stmt.source as Node).value as string;
            const specifiers = ((stmt.specifiers as Node[]) ?? []).filter(
                (item) => item.importKind !== "type",
            );
            if (specifiers.length === 0) {
                if (
                    BINDING_SET.has(specifier) ||
                    bindingSubpath(specifier) !== undefined ||
                    isPureformPackage(specifier, file)
                ) {
                    hasSideEffectImport = true;
                } else if (specifier.startsWith(".") || isAbsolute(specifier)) {
                    const target = resolveRelative(file, specifier);
                    if (target && SCRIPT.test(target)) {
                        hasSideEffectImport = true;
                    }
                }
                continue;
            }
            if (BINDING_SET.has(specifier)) {
                touchesPureform = true;
                for (const item of specifiers) {
                    const local = (item.local as Node).name as string;
                    bindings.rootHooks.add(local);
                    if (item.type === "ImportSpecifier") {
                        bindings.rootHookNames.set(
                            local,
                            (item.imported as Node).name as string,
                        );
                    }
                }
                continue;
            }
            if (specifier === "@pureform/styling-web") {
                touchesPureform = true;
                continue;
            }
            const subpath = bindingSubpath(specifier);
            if (subpath && subpath in COMPONENT_USAGE) {
                touchesPureform = true;
                for (const item of specifiers) {
                    const local = (item.local as Node).name as string;
                    if (item.type === "ImportNamespaceSpecifier") {
                        bindings.componentNamespaces.set(local, subpath);
                    } else {
                        bindings.components.set(local, subpath);
                    }
                }
                continue;
            }
            if (specifier === "react") {
                for (const item of specifiers) {
                    const local = (item.local as Node).name as string;
                    if (
                        item.type === "ImportDefaultSpecifier" ||
                        item.type === "ImportNamespaceSpecifier"
                    ) {
                        bindings.reactNamespaces.add(local);
                    } else if (item.type === "ImportSpecifier") {
                        const imported = (item.imported as Node).name as string;
                        if (imported === "memo" || imported === "forwardRef") {
                            bindings.reactWrappers.add(local);
                        }
                    }
                }
                continue;
            }
            if (specifier === "solid-js") {
                for (const item of specifiers) {
                    if (item.type !== "ImportSpecifier") continue;
                    const imported = (item.imported as Node).name as string;
                    const local = (item.local as Node).name as string;
                    if (imported === "Show") bindings.solidShow.add(local);
                    else if (imported === "Switch")
                        bindings.solidSwitch.add(local);
                    else if (imported === "Match")
                        bindings.solidMatch.add(local);
                    else if (imported === "splitProps")
                        bindings.splitPropsFns.add(local);
                }
                continue;
            }
            if (specifier.startsWith(".") || isAbsolute(specifier)) {
                const target = resolveRelative(file, specifier);
                if (target && SCRIPT.test(target)) {
                    localDeps.add(target);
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
                continue;
            }
            if (
                parsePackageSpecifier(specifier) &&
                isPureformPackage(specifier, file)
            ) {
                touchesPureform = true;
                for (const item of specifiers) {
                    const local = (item.local as Node).name as string;
                    if (item.type === "ImportNamespaceSpecifier") {
                        bindings.externalNamespaces.set(local, specifier);
                    } else {
                        bindings.externalPackages.set(local, specifier);
                    }
                }
            }
            continue;
        }
        if (
            (stmt.type === "ExportNamedDeclaration" ||
                stmt.type === "ExportAllDeclaration") &&
            stmt.exportKind !== "type" &&
            stmt.source
        ) {
            const hasRuntimeReExport =
                stmt.type === "ExportAllDeclaration" ||
                ((stmt.specifiers as Node[]) ?? []).some(
                    (s) => s.exportKind !== "type",
                );
            if (hasRuntimeReExport) {
                const specifier = (stmt.source as Node).value as string;
                if (specifier.startsWith(".") || isAbsolute(specifier)) {
                    const target = resolveRelative(file, specifier);
                    if (target && SCRIPT.test(target)) {
                        localDeps.add(target);
                    }
                } else if (isPureformPackage(specifier, file)) {
                    hasSideEffectImport = true;
                }
            }
        }
        const decl =
            stmt.type === "ExportNamedDeclaration" ||
            stmt.type === "ExportDefaultDeclaration"
                ? (stmt.declaration as Node | null)
                : stmt;
        if (!decl) continue;
        const stmtJsdoc = (() => {
            const start = stmt.start as number | undefined;
            if (typeof start !== "number") return undefined;
            const comment = findLeadingJsdoc(source, comments, start);
            return parsePureformJsdoc(source, comment);
        })();
        if (decl.type === "FunctionDeclaration" && decl.id) {
            const fnName = (decl.id as Node).name as string;
            bindings.localDecls.set(fnName, decl);
            if (stmtJsdoc) bindings.declJsdoc.set(fnName, stmtJsdoc);
        } else if (decl.type === "ClassDeclaration" && decl.id) {
            bindings.bailLocals.add((decl.id as Node).name as string);
        } else if (decl.type === "VariableDeclaration") {
            const collectBailIds = (pattern: unknown) => {
                if (!pattern || typeof pattern !== "object") return;
                const p = pattern as Node;
                if (p.type === "Identifier") {
                    bindings.bailLocals.add(p.name as string);
                } else if (p.type === "AssignmentPattern") {
                    collectBailIds(p.left);
                } else if (p.type === "RestElement") {
                    collectBailIds(p.argument);
                } else if (p.type === "ArrayPattern") {
                    for (const el of (p.elements as unknown[]) ?? []) {
                        collectBailIds(el);
                    }
                } else if (p.type === "ObjectPattern") {
                    for (const prop of (p.properties as Node[]) ?? []) {
                        if (prop.type === "RestElement") {
                            collectBailIds(prop.argument);
                        } else if (prop.type === "Property") {
                            collectBailIds(prop.value);
                        }
                    }
                }
            };
            for (const item of decl.declarations as Node[]) {
                const id = item.id as Node;
                if (id.type === "Identifier" && item.init) {
                    const varName = id.name as string;
                    bindings.localDecls.set(varName, item.init as Node);
                    if (stmtJsdoc) bindings.declJsdoc.set(varName, stmtJsdoc);
                } else {
                    collectBailIds(id);
                }
                if (
                    item.init &&
                    !unwrapComponentFn(item.init as Node, bindings)
                ) {
                    moduleEffectNodes.push(item.init as Node);
                }
            }
        } else if (decl.type === "ExpressionStatement") {
            moduleEffectNodes.push(decl);
            const expr = unwrap(decl.expression as Node);
            // Detect compound component mutations: `Comp.Part = ...` or `Object.assign(Comp, ...)`
            if (expr.type === "AssignmentExpression") {
                let target = unwrap(expr.left as Node);
                while (target.type === "MemberExpression") {
                    target = unwrap(target.object as Node);
                }
                if (target.type === "Identifier") {
                    bindings.mutatedLocals.add(target.name as string);
                }
            } else if (
                expr.type === "CallExpression" &&
                (expr.arguments as Node[]).length > 0
            ) {
                const callee = unwrap(expr.callee as Node);
                if (
                    callee.type === "MemberExpression" &&
                    (callee.object as Node).type === "Identifier" &&
                    (callee.object as Node).name === "Object" &&
                    (callee.property as Node).type === "Identifier" &&
                    ((callee.property as Node).name === "assign" ||
                        (callee.property as Node).name === "defineProperty" ||
                        (callee.property as Node).name === "defineProperties")
                ) {
                    const first = unwrap((expr.arguments as Node[])[0]!);
                    if (first.type === "Identifier") {
                        bindings.mutatedLocals.add(first.name as string);
                    }
                }
            }
        } else if (stmt.type === "ExportDefaultDeclaration") {
            if (
                decl.type !== "Identifier" &&
                !unwrapComponentFn(decl, bindings)
            ) {
                moduleEffectNodes.push(decl);
            }
        } else if (
            stmt.type !== "ExportAllDeclaration" &&
            stmt.type !== "ExportNamedDeclaration" &&
            !(decl.type as string).startsWith("TS")
        ) {
            moduleEffectNodes.push(decl);
        }
    }

    const mod: ParsedModule = {
        file,
        program,
        bindings: { ...bindings, touchesPureform },
        moduleEffectNodes,
        hasSideEffectImport,
        localDependencies: [...localDeps],
    };
    cache.set(file, mod);
    return mod;
};

interface ResolvedExport {
    readonly file: string;
    readonly node: Node;
}

const resolveExports = (
    file: string,
    cache: Map<string, ParsedModule | null>,
    isPureformPackage: (specifier: string, importer: string) => boolean,
    visited = new Set<string>(),
): Map<string, ResolvedExport> => {
    const out = new Map<string, ResolvedExport>();
    if (visited.has(file)) return out;
    visited.add(file);
    try {
        const mod = parseModule(file, cache, isPureformPackage);
        if (!mod) return out;

        for (const stmt of mod.program.body as Node[]) {
            if (stmt.type === "ExportNamedDeclaration") {
                if (stmt.exportKind === "type") continue;
                const decl = stmt.declaration as Node | null;
                if (decl) {
                    if (decl.type === "FunctionDeclaration" && decl.id) {
                        out.set((decl.id as Node).name as string, {
                            file,
                            node: decl,
                        });
                    } else if (decl.type === "VariableDeclaration") {
                        for (const item of decl.declarations as Node[]) {
                            const id = item.id as Node;
                            if (id.type === "Identifier" && item.init) {
                                out.set(id.name as string, {
                                    file,
                                    node: item.init as Node,
                                });
                            }
                        }
                    }
                    continue;
                }
                const source = stmt.source as Node | null;
                const specifiers = ((stmt.specifiers as Node[]) ?? []).filter(
                    (item) => item.exportKind !== "type",
                );
                if (source) {
                    const specifier = source.value as string;
                    if (specifier.startsWith(".") || isAbsolute(specifier)) {
                        const target = resolveRelative(file, specifier);
                        if (target && SCRIPT.test(target)) {
                            const targetExports = resolveExports(
                                target,
                                cache,
                                isPureformPackage,
                                visited,
                            );
                            for (const item of specifiers) {
                                const local = (item.local as Node)
                                    .name as string;
                                const exported = (item.exported as Node)
                                    .name as string;
                                const resolved = targetExports.get(local);
                                if (resolved) out.set(exported, resolved);
                            }
                        }
                    }
                } else {
                    for (const item of specifiers) {
                        const local = (item.local as Node).name as string;
                        const exported = (item.exported as Node).name as string;
                        const declNode = mod.bindings.localDecls.get(local);
                        if (declNode) {
                            out.set(exported, { file, node: declNode });
                        } else {
                            const imp = mod.bindings.localImports.get(local);
                            if (imp) {
                                const targetExports = resolveExports(
                                    imp.file,
                                    cache,
                                    isPureformPackage,
                                    visited,
                                );
                                const resolved = targetExports.get(
                                    imp.imported,
                                );
                                if (resolved) out.set(exported, resolved);
                            }
                        }
                    }
                }
            } else if (stmt.type === "ExportDefaultDeclaration") {
                const decl = stmt.declaration as Node;
                if (decl.type === "Identifier") {
                    const local = decl.name as string;
                    const declNode = mod.bindings.localDecls.get(local);
                    if (declNode) out.set("default", { file, node: declNode });
                } else {
                    out.set("default", { file, node: decl });
                }
            } else if (stmt.type === "ExportAllDeclaration") {
                if (stmt.exportKind === "type" || stmt.exported) continue;
                const specifier = (stmt.source as Node).value as string;
                if (specifier.startsWith(".") || isAbsolute(specifier)) {
                    const target = resolveRelative(file, specifier);
                    if (target && SCRIPT.test(target)) {
                        const targetExports = resolveExports(
                            target,
                            cache,
                            isPureformPackage,
                            visited,
                        );
                        for (const [name, resolved] of targetExports) {
                            if (name !== "default" && !out.has(name)) {
                                out.set(name, resolved);
                            }
                        }
                    }
                }
            }
        }

        return out;
    } finally {
        visited.delete(file);
    }
};

interface BucketState {
    readonly components: Set<string>;
    readonly unrestricted: Set<string>;
    readonly variants: Map<string, Map<string, StaticValues>>;
    readonly packages: Set<string>;
    readonly forwards: Map<string, UsageManifestPropForward>;
}

const createBucket = (): BucketState => ({
    components: new Set(),
    unrestricted: new Set(),
    variants: new Map(),
    packages: new Set(),
    forwards: new Map(),
});

const addComponentEntry = (
    bucket: BucketState,
    entry: string,
    groups: Readonly<Record<string, string>>,
    props: ReadonlyMap<string, StaticValues>,
    forwardedProps: ReadonlyMap<string, string>,
    hasSpread: boolean,
) => {
    bucket.components.add(entry);
    const groupKeys = Object.keys(groups);
    if (groupKeys.length === 0) {
        bucket.unrestricted.add(entry);
        bucket.variants.delete(entry);
        return;
    }
    if (bucket.unrestricted.has(entry)) return;

    let entryMap = bucket.variants.get(entry);
    if (!entryMap) {
        entryMap = new Map();
        bucket.variants.set(entry, entryMap);
    }

    for (const group of groupKeys) {
        const prop = groups[group]!;
        if (hasSpread) {
            entryMap.set(group, ALL);
            continue;
        }
        const wrapperProp = forwardedProps.get(prop);
        if (wrapperProp !== undefined) {
            const key = `${wrapperProp}\0${entry}\0${group}`;
            bucket.forwards.set(key, {
                prop: wrapperProp,
                component: entry,
                group,
            });
            // Keep existing static values (if any) without widening to ALL; `full` will widen it.
            continue;
        }
        const val = props.get(prop) ?? new Set<string>();
        const existing = entryMap.get(group);
        entryMap.set(group, existing ? unionValues(existing, val) : val);
    }
};

const addFullModule = (bucket: BucketState, subpath: string) => {
    const usage = (COMPONENT_USAGE as Record<string, ComponentUsage>)[subpath];
    if (!usage) return;
    const widenEntries = (
        entries: Readonly<Record<string, Readonly<Record<string, string>>>>,
    ) => {
        for (const [entry, groups] of Object.entries(entries)) {
            bucket.components.add(entry);
            if (Object.keys(groups).length > 0) {
                if (bucket.unrestricted.has(entry)) continue;
                let entryMap = bucket.variants.get(entry);
                if (!entryMap) {
                    entryMap = new Map();
                    bucket.variants.set(entry, entryMap);
                }
                for (const group of Object.keys(groups)) {
                    entryMap.set(group, ALL);
                }
            } else {
                bucket.unrestricted.add(entry);
                bucket.variants.delete(entry);
            }
        }
    };
    widenEntries(usage.entries);
    for (const rule of usage.conditional ?? []) {
        widenEntries(rule.entries);
    }
};

const bucketToFragment = (
    bucket: BucketState,
    widenForwards: boolean,
): UsageManifestFragment => {
    const forwardedKeys = new Set<string>();
    if (widenForwards) {
        for (const fwd of bucket.forwards.values()) {
            forwardedKeys.add(`${fwd.component}\0${fwd.group}`);
        }
    }
    const variants: Record<string, Record<string, readonly string[]>> = {};
    for (const [entry, groups] of bucket.variants) {
        if (bucket.unrestricted.has(entry)) continue;
        const groupOut: Record<string, readonly string[]> = {};
        for (const [group, values] of groups) {
            if (forwardedKeys.has(`${entry}\0${group}`)) continue;
            if (values !== ALL) {
                groupOut[group] = [...values].sort();
            }
        }
        if (Object.keys(groupOut).length > 0) variants[entry] = groupOut;
    }
    return {
        components: [...bucket.components].sort(),
        ...(Object.keys(variants).length > 0 && { variants }),
        ...(bucket.packages.size > 0 && {
            packages: [...bucket.packages].sort(),
        }),
    };
};

const mergeBuckets = (target: BucketState, source: BucketState) => {
    for (const comp of source.components) target.components.add(comp);
    for (const comp of source.unrestricted) {
        target.unrestricted.add(comp);
        target.variants.delete(comp);
    }
    for (const pkg of source.packages) target.packages.add(pkg);
    for (const [key, fwd] of source.forwards) target.forwards.set(key, fwd);
    for (const [entry, groups] of source.variants) {
        if (target.unrestricted.has(entry)) continue;
        let targetEntry = target.variants.get(entry);
        if (!targetEntry) {
            targetEntry = new Map();
            target.variants.set(entry, targetEntry);
        }
        for (const [group, values] of groups) {
            const existing = targetEntry.get(group);
            targetEntry.set(
                group,
                existing
                    ? unionValues(existing, values)
                    : values === ALL
                      ? ALL
                      : new Set(values),
            );
        }
    }
};

const predicateKey = (pred: UsageManifestPredicate): string => {
    switch (pred.kind) {
        case "present":
        case "truthy":
        case "notFalse":
            return `${pred.kind}:${pred.prop}`;
        case "equals":
            return `equals:${pred.prop}:${[...pred.values].sort().join(",")}`;
        case "part":
            return `part:${pred.part}`;
    }
};

const sortedForwards = (
    bucket: BucketState,
): readonly UsageManifestPropForward[] =>
    [...bucket.forwards.entries()]
        .filter(([, fwd]) => {
            if (bucket.unrestricted.has(fwd.component)) return false;
            const values = bucket.variants.get(fwd.component)?.get(fwd.group);
            return values !== ALL;
        })
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([, fwd]) => fwd);

const isNullOrUndefined = (node: Node): boolean => {
    const inner = unwrap(node);
    return (
        (inner.type === "Literal" && inner.value === null) ||
        (inner.type === "Identifier" && inner.name === "undefined")
    );
};

const literalStringOrBool = (node: Node): string | undefined => {
    const inner = unwrap(node);
    if (
        inner.type === "Literal" &&
        (typeof inner.value === "string" ||
            typeof inner.value === "number" ||
            typeof inner.value === "boolean")
    ) {
        return String(inner.value);
    }
    return undefined;
};

interface PropsContext {
    readonly propsAliases: Set<string>;
    readonly destructured: Map<string, string>;
}

const propNameOf = (node: Node, ctx: PropsContext): string | undefined => {
    const inner = unwrap(node);
    if (inner.type === "Identifier") {
        return ctx.destructured.get(inner.name as string);
    }
    if (
        inner.type === "MemberExpression" &&
        !inner.computed &&
        (inner.object as Node).type === "Identifier" &&
        ctx.propsAliases.has((inner.object as Node).name as string) &&
        (inner.property as Node).type === "Identifier"
    ) {
        return (inner.property as Node).name as string;
    }
    return undefined;
};

const extractPredicate = (
    node: Node,
    ctx: PropsContext,
): UsageManifestPredicate | undefined => {
    const inner = unwrap(node);
    const directProp = propNameOf(inner, ctx);
    if (directProp) return { kind: "truthy", prop: directProp };

    if (inner.type === "BinaryExpression") {
        const op = inner.operator as string;
        const left = unwrap(inner.left as Node);
        const right = unwrap(inner.right as Node);
        const leftProp = propNameOf(left, ctx);
        const rightProp = propNameOf(right, ctx);

        if (op === "===") {
            if (leftProp) {
                const val = literalStringOrBool(right);
                if (val !== undefined) {
                    return { kind: "equals", prop: leftProp, values: [val] };
                }
            }
            if (rightProp) {
                const val = literalStringOrBool(left);
                if (val !== undefined) {
                    return { kind: "equals", prop: rightProp, values: [val] };
                }
            }
            return undefined;
        }
        if (op === "!==" || op === "!=") {
            // Only loose `!= null` / `!= undefined` matches both `null` and `undefined` (like `present`).
            // Strict `!== null` is true for omitted (`undefined`) props and `!== undefined` is true
            // for `null` props, so both conservatively fall back to unconditional.
            if (op === "!=") {
                if (leftProp && isNullOrUndefined(right)) {
                    return { kind: "present", prop: leftProp };
                }
                if (rightProp && isNullOrUndefined(left)) {
                    return { kind: "present", prop: rightProp };
                }
            }
            if (leftProp && right.type === "Literal" && right.value === false) {
                return { kind: "notFalse", prop: leftProp };
            }
            if (rightProp && left.type === "Literal" && left.value === false) {
                return { kind: "notFalse", prop: rightProp };
            }
            return undefined;
        }
        return undefined;
    }

    if (inner.type === "LogicalExpression" && inner.operator === "||") {
        const leftPred = extractPredicate(inner.left as Node, ctx);
        const rightPred = extractPredicate(inner.right as Node, ctx);
        if (
            leftPred?.kind === "equals" &&
            rightPred?.kind === "equals" &&
            leftPred.prop === rightPred.prop
        ) {
            return {
                kind: "equals",
                prop: leftPred.prop,
                values: [
                    ...new Set([...leftPred.values, ...rightPred.values]),
                ].sort(),
            };
        }
        return undefined;
    }

    return undefined;
};

const collectPropsContext = (
    fn: Node,
    bindings: ModuleBindings,
): PropsContext => {
    const propsAliases = new Set<string>();
    const destructured = new Map<string, string>();
    const params = (fn.params as Node[]) ?? [];
    const first = params[0];
    if (first) {
        const param =
            first.type === "AssignmentPattern" ? (first.left as Node) : first;
        if (param.type === "Identifier") {
            propsAliases.add(param.name as string);
        } else if (param.type === "ObjectPattern") {
            for (const prop of param.properties as Node[]) {
                if (prop.type !== "Property" || prop.computed) continue;
                const key = prop.key as Node;
                const keyName =
                    key.type === "Identifier"
                        ? (key.name as string)
                        : key.type === "Literal"
                          ? String(key.value)
                          : undefined;
                if (!keyName) continue;
                const val = prop.value as Node;
                // Skip destructured defaults (`{ show = true, variant = "filled" }`) so they
                // conservatively fall back to unconditional / ALL instead of dropping defaults.
                if (val.type === "Identifier") {
                    destructured.set(val.name as string, keyName);
                }
            }
        }
    }

    // Scan top-level statements of a BlockStatement for `splitProps(props, ...)` and
    // `const { a, b } = props` destructuring.
    const recognizedDeclarators = new Set<Node>();
    const recognizedSplitPropsCalls = new Set<Node>();
    const derivedFrom = new Map<string, Set<string>>();
    const recordDerived = (source: string, target: string) => {
        let set = derivedFrom.get(source);
        if (!set) {
            set = new Set();
            derivedFrom.set(source, set);
        }
        set.add(target);
    };
    const body = fn.body as Node;
    if (body.type === "BlockStatement") {
        for (const stmt of body.body as Node[]) {
            if (stmt.type !== "VariableDeclaration") continue;
            for (const decl of stmt.declarations as Node[]) {
                const init = decl.init ? unwrap(decl.init as Node) : undefined;
                if (!init) continue;
                if (
                    init.type === "Identifier" &&
                    propsAliases.has(init.name as string) &&
                    (decl.id as Node).type === "ObjectPattern"
                ) {
                    const sourceAlias = init.name as string;
                    recognizedDeclarators.add(decl);
                    for (const prop of (decl.id as Node).properties as Node[]) {
                        if (prop.type !== "Property" || prop.computed) continue;
                        const key = prop.key as Node;
                        const keyName =
                            key.type === "Identifier"
                                ? (key.name as string)
                                : key.type === "Literal"
                                  ? String(key.value)
                                  : undefined;
                        if (!keyName) continue;
                        const val = prop.value as Node;
                        if (val.type === "Identifier") {
                            destructured.set(val.name as string, keyName);
                            recordDerived(sourceAlias, val.name as string);
                        }
                    }
                } else if (
                    init.type === "CallExpression" &&
                    (init.callee as Node).type === "Identifier" &&
                    bindings.splitPropsFns.has(
                        (init.callee as Node).name as string,
                    ) &&
                    (decl.id as Node).type === "ArrayPattern"
                ) {
                    const firstArg = (init.arguments as Node[])[0];
                    if (
                        firstArg &&
                        unwrap(firstArg).type === "Identifier" &&
                        propsAliases.has(unwrap(firstArg).name as string)
                    ) {
                        const sourceAlias = unwrap(firstArg).name as string;
                        recognizedDeclarators.add(decl);
                        recognizedSplitPropsCalls.add(init);
                        for (const elem of (decl.id as Node)
                            .elements as (Node | null)[]) {
                            if (elem?.type === "Identifier") {
                                propsAliases.add(elem.name as string);
                                recordDerived(sourceAlias, elem.name as string);
                            }
                        }
                    }
                }
            }
        }
    }

    // Remove any prop alias or destructured binding that is shadowed in a nested
    // scope (function/catch/variable declaration) or reassigned anywhere in the body.
    const unsafeNames = new Set<string>();
    const collectPatternIds = (pattern: unknown) => {
        if (!pattern || typeof pattern !== "object") return;
        const p = pattern as Node;
        if (p.type === "Identifier") {
            unsafeNames.add(p.name as string);
        } else if (p.type === "MemberExpression") {
            let target = unwrap(p.object as Node);
            while (target.type === "MemberExpression") {
                target = unwrap(target.object as Node);
            }
            collectPatternIds(target);
        } else if (p.type === "AssignmentPattern") {
            collectPatternIds(p.left);
        } else if (p.type === "RestElement") {
            collectPatternIds(p.argument);
        } else if (p.type === "ArrayPattern") {
            for (const el of (p.elements as unknown[]) ?? []) {
                collectPatternIds(el);
            }
        } else if (p.type === "ObjectPattern") {
            for (const prop of (p.properties as Node[]) ?? []) {
                if (prop.type === "RestElement") {
                    collectPatternIds(prop.argument);
                } else if (prop.type === "Property") {
                    collectPatternIds(prop.value);
                }
            }
        }
    };
    const isWrapperType = (t: string | undefined): boolean =>
        t === "TSAsExpression" ||
        t === "TSSatisfiesExpression" ||
        t === "TSNonNullExpression" ||
        t === "ParenthesizedExpression";

    const scanUnsafe = (
        node: unknown,
        outerParent: Node | null = null,
        outerKey = "",
    ) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) {
            for (const item of node) scanUnsafe(item, outerParent, outerKey);
            return;
        }
        const n = node as Node;
        const type = n.type as string | undefined;
        if (!type || (type.startsWith("TS") && !type.endsWith("Expression"))) {
            return;
        }
        if (type === "Identifier") {
            const name = n.name as string;
            if (propsAliases.has(name)) {
                const isNonRefKey =
                    (outerParent?.type === "MemberExpression" &&
                        outerKey === "property" &&
                        !outerParent.computed) ||
                    (outerParent?.type === "Property" &&
                        outerKey === "key" &&
                        !outerParent.computed &&
                        !outerParent.shorthand) ||
                    (outerParent?.type === "MethodDefinition" &&
                        outerKey === "key" &&
                        !outerParent.computed);
                const isSafePropsRead =
                    (outerParent?.type === "MemberExpression" &&
                        outerKey === "object") ||
                    (outerParent?.type === "JSXSpreadAttribute" &&
                        outerKey === "argument") ||
                    (outerParent?.type === "SpreadElement" &&
                        outerKey === "argument");
                if (!isNonRefKey && !isSafePropsRead) {
                    unsafeNames.add(name);
                }
            }
            return;
        }
        if (
            type === "FunctionDeclaration" ||
            type === "FunctionExpression" ||
            type === "ArrowFunctionExpression"
        ) {
            if (n.id) collectPatternIds(n.id);
            for (const param of (n.params as unknown[]) ?? []) {
                collectPatternIds(param);
            }
        } else if (type === "CatchClause") {
            if (n.param) collectPatternIds(n.param);
        } else if (type === "VariableDeclarator") {
            if (recognizedDeclarators.has(n)) {
                scanParamDefaults(n.id);
                if (
                    n.init &&
                    recognizedSplitPropsCalls.has(unwrap(n.init as Node))
                ) {
                    const call = unwrap(n.init as Node);
                    const args = (call.arguments as Node[]) ?? [];
                    for (let i = 1; i < args.length; i++) {
                        scanUnsafe(args[i], call, "arguments");
                    }
                }
                return;
            }
            collectPatternIds(n.id);
        } else if (type === "AssignmentExpression") {
            let target = unwrap(n.left as Node);
            while (target.type === "MemberExpression") {
                target = unwrap(target.object as Node);
            }
            collectPatternIds(target);
        } else if (type === "UpdateExpression") {
            let target = unwrap(n.argument as Node);
            while (target.type === "MemberExpression") {
                target = unwrap(target.object as Node);
            }
            collectPatternIds(target);
        } else if (type === "UnaryExpression" && n.operator === "delete") {
            let target = unwrap(n.argument as Node);
            while (target.type === "MemberExpression") {
                target = unwrap(target.object as Node);
            }
            collectPatternIds(target);
        }
        for (const [k, v] of Object.entries(n)) {
            if (k === "type" || k === "start" || k === "end") continue;
            if (isWrapperType(type) && k === "expression") {
                scanUnsafe(v, outerParent, outerKey);
            } else {
                scanUnsafe(v, n, k);
            }
        }
    };
    const scanParamDefaults = (pattern: unknown) => {
        if (!pattern || typeof pattern !== "object") return;
        const p = pattern as Node;
        if (p.type === "AssignmentPattern") {
            scanParamDefaults(p.left);
            scanUnsafe(p.right);
        } else if (p.type === "ObjectPattern") {
            for (const prop of (p.properties as Node[]) ?? []) {
                if (prop.type === "Property") {
                    if (prop.computed) {
                        scanUnsafe(prop.key);
                    }
                    scanParamDefaults(prop.value);
                } else if (prop.type === "RestElement") {
                    scanParamDefaults(prop.argument);
                }
            }
        } else if (p.type === "ArrayPattern") {
            for (const el of (p.elements as unknown[]) ?? []) {
                scanParamDefaults(el);
            }
        } else if (p.type === "RestElement") {
            scanParamDefaults(p.argument);
        }
    };
    for (const param of (fn.params as Node[]) ?? []) {
        scanParamDefaults(param);
    }
    scanUnsafe(body);
    const unsafeQueue = [...unsafeNames];
    while (unsafeQueue.length > 0) {
        const name = unsafeQueue.pop()!;
        propsAliases.delete(name);
        destructured.delete(name);
        const derived = derivedFrom.get(name);
        if (derived) {
            for (const child of derived) {
                if (!unsafeNames.has(child)) {
                    unsafeNames.add(child);
                    unsafeQueue.push(child);
                }
            }
        }
    }

    return { propsAliases, destructured };
};

const EMPTY_PROPS_CTX: PropsContext = {
    propsAliases: new Set(),
    destructured: new Map(),
};

interface AnalyzedSymbol {
    readonly symbol: UsageManifestSymbol;
    readonly fullBucket: BucketState;
}

interface WrapperEntry {
    readonly sig: WrapperSignature;
    readonly file: string;
    readonly fnNode: Node;
}

interface WrapperContext {
    readonly byFile: ReadonlyMap<string, ReadonlyMap<string, WrapperEntry>>;
    readonly resolveExport: (
        file: string,
        name: string,
    ) => WrapperEntry | undefined;
}

const EMPTY_WRAPPER_CTX: WrapperContext = {
    byFile: new Map(),
    resolveExport: () => undefined,
};

const fnBodyTouchesPureform = (
    fnNode: Node,
    mod: ParsedModule,
    knownWrappers: ReadonlySet<string>,
): boolean => {
    let found = false;
    const visit = (node: unknown) => {
        if (found || !node || typeof node !== "object") return;
        if (Array.isArray(node)) {
            for (const item of node) visit(item);
            return;
        }
        const n = node as Node;
        const type = n.type as string | undefined;
        if (!type || (type.startsWith("TS") && !type.endsWith("Expression"))) {
            return;
        }
        if (type === "Identifier" || type === "JSXIdentifier") {
            const name = n.name as string;
            if (
                mod.bindings.components.has(name) ||
                mod.bindings.componentNamespaces.has(name) ||
                mod.bindings.rootHooks.has(name) ||
                mod.bindings.externalPackages.has(name) ||
                mod.bindings.externalNamespaces.has(name) ||
                knownWrappers.has(name)
            ) {
                found = true;
                return;
            }
        }
        for (const [k, v] of Object.entries(n)) {
            if (k === "type" || k === "typeAnnotation") continue;
            if (v && typeof v === "object") visit(v);
        }
    };
    visit(fnNode.body);
    return found;
};

const resolveSymbolWrappers = (
    visitedModules: ReadonlySet<string>,
    cache: Map<string, ParsedModule | null>,
    isPureformPackage: (specifier: string, importer: string) => boolean,
    grammar?: ScannerGrammarOptions,
): WrapperContext => {
    const byFile = new Map<string, Map<string, WrapperEntry>>();
    for (const file of visitedModules) {
        byFile.set(file, new Map());
    }

    const resolveExport = (
        file: string,
        name: string,
    ): WrapperEntry | undefined => {
        const exports = resolveExports(file, cache, isPureformPackage);
        const resolved = exports.get(name);
        if (!resolved) return undefined;
        const mod = cache.get(resolved.file);
        if (!mod) return undefined;
        const fileWrappers = byFile.get(resolved.file);
        if (!fileWrappers) return undefined;
        for (const [localName, declNode] of mod.bindings.localDecls) {
            if (declNode === resolved.node) {
                const entry = fileWrappers.get(localName);
                if (entry) return entry;
            }
        }
        return fileWrappers.get(name);
    };

    let changed = true;
    let pass = 0;
    while (changed && pass < 8) {
        changed = false;
        pass++;
        for (const file of visitedModules) {
            const mod = cache.get(file);
            if (!mod) continue;
            const fileWrappers = byFile.get(file)!;
            const knownWrappers = new Set<string>(fileWrappers.keys());
            for (const [localName, imp] of mod.bindings.localImports) {
                if (resolveExport(imp.file, imp.imported)) {
                    knownWrappers.add(localName);
                }
            }
            for (const [localNs, targetFile] of mod.bindings.localNamespaces) {
                const nsWrappers = byFile.get(targetFile);
                if (nsWrappers && nsWrappers.size > 0) {
                    knownWrappers.add(localNs);
                }
            }
            for (const [name, declNode] of mod.bindings.localDecls) {
                if (fileWrappers.has(name)) continue;
                const fnNode = unwrapComponentFn(declNode, mod.bindings);
                if (!fnNode) continue;
                const jsdoc = mod.bindings.declJsdoc.get(name);
                const explicitRule = findMatchingWrapperRule(
                    grammar?.wrappers,
                    name,
                );
                const touchesPureform = fnBodyTouchesPureform(
                    fnNode,
                    mod,
                    knownWrappers,
                );
                const sig = resolveWrapperSignature({
                    name,
                    fnNode: fnNode as AstNode,
                    jsdoc,
                    explicitRule,
                    touchesPureform,
                    ...(grammar !== undefined && { options: grammar }),
                });
                if (sig) {
                    fileWrappers.set(name, { sig, file, fnNode });
                    changed = true;
                }
            }
        }
    }

    return { byFile, resolveExport };
};

const analyzeComponent = (
    mod: ParsedModule,
    fn: Node,
    cache: Map<string, ParsedModule | null>,
    isPureformPackage: (specifier: string, importer: string) => boolean,
    keep: readonly string[],
    activeStack: Set<string>,
    helperCache: Map<string, BucketState>,
    wrapperCtx: WrapperContext = EMPTY_WRAPPER_CTX,
    moduleEffects?: BucketState,
): AnalyzedSymbol | undefined =>
    analyzeBody(
        mod,
        fn.body as Node,
        collectPropsContext(fn, mod.bindings),
        cache,
        isPureformPackage,
        keep,
        activeStack,
        helperCache,
        (fn.params as Node[]) ?? [],
        wrapperCtx,
        moduleEffects,
    );

const analyzeBody = (
    mod: ParsedModule,
    bodyNode: Node,
    propsCtx: PropsContext,
    cache: Map<string, ParsedModule | null>,
    isPureformPackage: (specifier: string, importer: string) => boolean,
    keep: readonly string[],
    activeStack: Set<string>,
    helperCache: Map<string, BucketState>,
    paramNodes: readonly Node[] = [],
    wrapperCtx: WrapperContext = EMPTY_WRAPPER_CTX,
    moduleEffects?: BucketState,
    moduleLevel = false,
    activeWrapperSig?: WrapperSignature,
): AnalyzedSymbol | undefined => {
    const always = createBucket();
    for (const comp of keep) {
        always.components.add(comp);
        always.unrestricted.add(comp);
    }
    if (moduleEffects) mergeBuckets(always, moduleEffects);
    const whenBuckets = new Map<
        string,
        {
            readonly predicate: UsageManifestPredicate;
            readonly bucket: BucketState;
        }
    >();
    let opaque = false;
    let bail = false;

    const shadowedStack: Set<string>[] = [];

    const isShadowed = (name: string): boolean => {
        for (let i = shadowedStack.length - 1; i >= 0; i--) {
            if (shadowedStack[i]!.has(name)) return true;
        }
        return false;
    };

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

    const boundParamKind = (
        input: Node | undefined,
    ): GrammarBinding | undefined => {
        if (!input || !activeWrapperSig?.bodyBindings) return undefined;
        const node = unwrap(input);
        if (node.type === "Identifier") {
            const idName = node.name as string;
            if (isShadowed(idName)) return undefined;
            return activeWrapperSig.bodyBindings.locals.get(idName);
        }
        if (
            node.type === "MemberExpression" &&
            !node.computed &&
            (node.object as Node).type === "Identifier" &&
            (node.property as Node).type === "Identifier"
        ) {
            const objName = (node.object as Node).name as string;
            if (isShadowed(objName)) return undefined;
            return activeWrapperSig.bodyBindings.memberProps
                .get(objName)
                ?.get((node.property as Node).name as string);
        }
        return undefined;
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
            const keyNode = prop.key as Node;
            const key =
                keyNode.type === "Identifier"
                    ? (keyNode.name as string)
                    : keyNode.type === "Literal" &&
                        typeof keyNode.value === "string"
                      ? keyNode.value
                      : undefined;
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

    const resolveWrapperIdent = (local: string): WrapperEntry | undefined => {
        const localEntry = wrapperCtx.byFile.get(mod.file)?.get(local);
        if (localEntry) return localEntry;
        const imp = mod.bindings.localImports.get(local);
        if (imp) return wrapperCtx.resolveExport(imp.file, imp.imported);
        return undefined;
    };

    const resolveWrapperCallee = (callee: Node): WrapperEntry | undefined => {
        const inner = unwrap(callee);
        if (inner.type === "Identifier") {
            return resolveWrapperIdent(inner.name as string);
        }
        if (
            inner.type === "MemberExpression" &&
            !inner.computed &&
            (inner.object as Node).type === "Identifier" &&
            (inner.property as Node).type === "Identifier"
        ) {
            const nsFile = mod.bindings.localNamespaces.get(
                (inner.object as Node).name as string,
            );
            if (nsFile) {
                return wrapperCtx.resolveExport(
                    nsFile,
                    (inner.property as Node).name as string,
                );
            }
        }
        return undefined;
    };

    const resolveWrapperJsx = (name: Node): WrapperEntry | undefined => {
        if (name.type === "JSXIdentifier") {
            return resolveWrapperIdent(name.name as string);
        }
        if (
            name.type === "JSXMemberExpression" &&
            (name.object as Node).type === "JSXIdentifier" &&
            (name.property as Node).type === "JSXIdentifier"
        ) {
            const nsFile = mod.bindings.localNamespaces.get(
                (name.object as Node).name as string,
            );
            if (nsFile) {
                return wrapperCtx.resolveExport(
                    nsFile,
                    (name.property as Node).name as string,
                );
            }
        }
        return undefined;
    };

    const foldWrapperBody = (entry: WrapperEntry, target: BucketState) => {
        const cacheKey = `wrapper:${entry.file}:${entry.sig.name}`;
        if (activeStack.has(cacheKey)) return;
        const cached = helperCache.get(cacheKey);
        if (cached) {
            mergeBuckets(target, cached);
            return;
        }
        const wrapperMod = cache.get(entry.file);
        if (!wrapperMod) {
            bail = true;
            return;
        }
        activeStack.add(cacheKey);
        try {
            const child = analyzeBody(
                wrapperMod,
                entry.fnNode.body as Node,
                EMPTY_PROPS_CTX,
                cache,
                isPureformPackage,
                [],
                activeStack,
                helperCache,
                (entry.fnNode.params as Node[]) ?? [],
                wrapperCtx,
                undefined,
                false,
                entry.sig,
            );
            if (!child) {
                bail = true;
                return;
            }
            helperCache.set(cacheKey, child.fullBucket);
            mergeBuckets(target, child.fullBucket);
        } finally {
            activeStack.delete(cacheKey);
        }
    };

    const unwrapSelectionObject = (
        expr: Node | undefined,
    ): Node | undefined => {
        if (!expr) return undefined;
        let current = unwrap(expr);
        if (
            current.type === "ArrowFunctionExpression" ||
            current.type === "FunctionExpression"
        ) {
            const body = current.body as Node;
            if (body.type === "BlockStatement") {
                const stmts = body.body as Node[];
                if (
                    stmts.length === 1 &&
                    stmts[0]!.type === "ReturnStatement" &&
                    stmts[0]!.argument
                ) {
                    current = unwrap(stmts[0]!.argument as Node);
                } else {
                    return undefined;
                }
            } else {
                current = unwrap(body);
            }
        }
        return current.type === "ObjectExpression" ? current : undefined;
    };

    const applyWrapperBindings = (
        sig: WrapperSignature,
        entries: readonly {
            readonly binding: GrammarBinding;
            readonly expr: Node | undefined;
        }[],
        bucket: BucketState,
    ) => {
        if (sig.errors && sig.errors.length > 0) {
            bail = true;
            return;
        }
        if (sig.opaque) {
            bail = true;
            return;
        }
        for (const comp of sig.keep) {
            bucket.components.add(comp);
            bucket.unrestricted.add(comp);
        }
        if (sig.safe) return;
        const components: string[] = [];
        let deferredComponentOrAnatomy = false;
        let hasNonForwardedSelectionOrVariant = false;
        const variantBindings: Array<{
            readonly group: string;
            readonly component?: string;
            readonly expr: Node | undefined;
        }> = [];
        const selectionExprs: Node[] = [];
        let hasSelectionBinding = false;

        for (const { binding, expr } of entries) {
            if (typeof binding !== "string") {
                if (expr && boundParamKind(expr)) continue;
                if (!binding.component && expr) {
                    hasNonForwardedSelectionOrVariant = true;
                }
                variantBindings.push({
                    group: binding.group,
                    ...(binding.component !== undefined && {
                        component: binding.component,
                    }),
                    expr,
                });
                continue;
            }
            if (!expr) {
                if (binding === "component" || binding === "anatomy") {
                    bail = true;
                    return;
                }
                continue;
            }
            switch (binding) {
                case "component": {
                    if (boundParamKind(expr) === "component") {
                        deferredComponentOrAnatomy = true;
                        break;
                    }
                    const names = extractStaticStrings(expr as AstNode);
                    if (!names) {
                        bail = true;
                        return;
                    }
                    components.push(...names);
                    break;
                }
                case "selection": {
                    if (boundParamKind(expr) === "selection") break;
                    hasNonForwardedSelectionOrVariant = true;
                    hasSelectionBinding = true;
                    selectionExprs.push(expr);
                    break;
                }
                case "anatomy":
                    if (boundParamKind(expr) === "anatomy") {
                        deferredComponentOrAnatomy = true;
                        break;
                    }
                    bail = true;
                    return;
                case "registry":
                    if (boundParamKind(expr) === "registry") break;
                    bail = true;
                    return;
                case "token":
                case "defaults":
                case "indication":
                    break;
            }
        }

        if (deferredComponentOrAnatomy && hasNonForwardedSelectionOrVariant) {
            bail = true;
            return;
        }

        for (const vb of variantBindings) {
            const targets =
                vb.component !== undefined ? [vb.component] : components;
            for (const comp of targets) {
                bucket.components.add(comp);
                if (bucket.unrestricted.has(comp)) continue;
                let entryMap = bucket.variants.get(comp);
                if (!entryMap) {
                    entryMap = new Map();
                    bucket.variants.set(comp, entryMap);
                }
                if (!vb.expr) {
                    const existing = entryMap.get(vb.group);
                    if (!existing) entryMap.set(vb.group, new Set());
                } else {
                    const fwd = propNameOf(vb.expr, propsCtx);
                    if (fwd !== undefined) {
                        const fwdKey = `${fwd}\0${comp}\0${vb.group}`;
                        bucket.forwards.set(fwdKey, {
                            prop: fwd,
                            component: comp,
                            group: vb.group,
                        });
                    } else {
                        const vals = staticValues(vb.expr);
                        const existing = entryMap.get(vb.group);
                        entryMap.set(
                            vb.group,
                            existing ? unionValues(existing, vals) : vals,
                        );
                    }
                }
            }
        }

        if (components.length === 0) return;

        const selProps = new Map<string, StaticValues>();
        const selForwarded = new Map<string, Set<string>>();
        let selValid = hasSelectionBinding && selectionExprs.length > 0;
        if (selValid) {
            for (const se of selectionExprs) {
                const selObj = unwrapSelectionObject(se);
                if (!selObj) {
                    selValid = false;
                    break;
                }
                for (const prop of selObj.properties as Node[]) {
                    if (prop.type !== "Property" || prop.computed) {
                        selValid = false;
                        break;
                    }
                    const keyNode = prop.key as Node;
                    const keyName =
                        keyNode.type === "Identifier"
                            ? (keyNode.name as string)
                            : keyNode.type === "Literal" &&
                                typeof keyNode.value === "string"
                              ? keyNode.value
                              : undefined;
                    if (!keyName) {
                        selValid = false;
                        break;
                    }
                    const val = prop.value as Node;
                    const fwd = propNameOf(val, propsCtx);
                    if (fwd !== undefined) {
                        let propsSet = selForwarded.get(keyName);
                        if (!propsSet) {
                            propsSet = new Set();
                            selForwarded.set(keyName, propsSet);
                        }
                        propsSet.add(fwd);
                    } else {
                        const vals = staticValues(val);
                        const existing = selProps.get(keyName);
                        selProps.set(
                            keyName,
                            existing ? unionValues(existing, vals) : vals,
                        );
                    }
                }
                if (!selValid) break;
            }
        }

        for (const comp of components) {
            bucket.components.add(comp);
            if (!selValid) {
                bucket.unrestricted.add(comp);
                bucket.variants.delete(comp);
                continue;
            }
            if (bucket.unrestricted.has(comp)) continue;
            let entryMap = bucket.variants.get(comp);
            if (!entryMap) {
                entryMap = new Map();
                bucket.variants.set(comp, entryMap);
            }
            for (const [group, wrapperProps] of selForwarded) {
                for (const wrapperProp of wrapperProps) {
                    const fwdKey = `${wrapperProp}\0${comp}\0${group}`;
                    bucket.forwards.set(fwdKey, {
                        prop: wrapperProp,
                        component: comp,
                        group,
                    });
                }
            }
            for (const [group, values] of selProps) {
                const existing = entryMap.get(group);
                entryMap.set(
                    group,
                    existing ? unionValues(existing, values) : values,
                );
            }
        }
    };

    const getBucket = (
        pred: UsageManifestPredicate | undefined,
    ): BucketState => {
        if (!pred) return always;
        const key = predicateKey(pred);
        let entry = whenBuckets.get(key);
        if (!entry) {
            entry = { predicate: pred, bucket: createBucket() };
            whenBuckets.set(key, entry);
        }
        return entry.bucket;
    };

    const tagInfo = (
        name: Node,
    ):
        | {
              readonly kind: "builtin";
              readonly subpath: string;
              readonly part?: string;
          }
        | { readonly kind: "external"; readonly specifier: string }
        | {
              readonly kind: "local";
              readonly file: string;
              readonly name: string;
          }
        | { readonly kind: "solid"; readonly name: "Show" | "Switch" | "Match" }
        | { readonly kind: "bail" }
        | undefined => {
        let root = name;
        const path: string[] = [];
        while (root.type === "JSXMemberExpression") {
            path.unshift((root.property as Node).name as string);
            root = root.object as Node;
        }
        if (root.type !== "JSXIdentifier") return undefined;
        const local = root.name as string;

        if (path.length === 0) {
            if (mod.bindings.solidShow.has(local))
                return { kind: "solid", name: "Show" };
            if (mod.bindings.solidSwitch.has(local))
                return { kind: "solid", name: "Switch" };
            if (mod.bindings.solidMatch.has(local))
                return { kind: "solid", name: "Match" };
        }

        const builtinSubpath =
            mod.bindings.components.get(local) ??
            (path.length > 0
                ? mod.bindings.componentNamespaces.get(local)
                : undefined);
        if (builtinSubpath) {
            const isNamespace = !mod.bindings.components.has(local);
            const part = isNamespace
                ? path.length > 1
                    ? path.at(-1)
                    : undefined
                : path.at(-1);
            return {
                kind: "builtin",
                subpath: builtinSubpath,
                ...(part !== undefined && { part }),
            };
        }

        const extSpec =
            mod.bindings.externalPackages.get(local) ??
            (path.length > 0
                ? mod.bindings.externalNamespaces.get(local)
                : undefined);
        if (extSpec) return { kind: "external", specifier: extSpec };

        if (
            mod.bindings.bailLocals.has(local) ||
            mod.bindings.mutatedLocals.has(local)
        ) {
            return { kind: "bail" };
        }
        if (mod.bindings.localDecls.has(local)) {
            if (path.length > 0) return { kind: "bail" };
            return { kind: "local", file: mod.file, name: local };
        }
        const localImp = mod.bindings.localImports.get(local);
        if (localImp) {
            if (path.length > 0) return { kind: "bail" };
            return {
                kind: "local",
                file: localImp.file,
                name: localImp.imported,
            };
        }
        const localNs =
            path.length > 0
                ? mod.bindings.localNamespaces.get(local)
                : undefined;
        if (localNs) {
            if (path.length > 1) return { kind: "bail" };
            return { kind: "local", file: localNs, name: path[0]! };
        }
        return undefined;
    };

    const foldLocalTarget = (
        targetFile: string,
        targetName: string,
        bucket: BucketState,
        requireFn: boolean,
    ) => {
        const key = `${targetFile}\0${targetName}`;
        if (activeStack.has(key)) {
            bail = true;
            return;
        }
        activeStack.add(key);
        try {
            let implMod: ParsedModule | null = null;
            let declNode: Node | undefined;
            if (targetFile === mod.file) {
                implMod = mod;
                declNode = mod.bindings.localDecls.get(targetName);
            } else {
                const exports = resolveExports(
                    targetFile,
                    cache,
                    isPureformPackage,
                );
                const resolved = exports.get(targetName);
                if (!resolved) {
                    bail = true;
                    return;
                }
                implMod = parseModule(resolved.file, cache, isPureformPackage);
                declNode = resolved.node;
            }
            if (!implMod || !declNode) {
                bail = true;
                return;
            }
            if (implMod.bindings.mutatedLocals.has(targetName)) {
                bail = true;
                return;
            }
            for (const [localName, node] of implMod.bindings.localDecls) {
                if (
                    node === declNode &&
                    implMod.bindings.mutatedLocals.has(localName)
                ) {
                    bail = true;
                    return;
                }
            }
            const targetFn = unwrapComponentFn(declNode, implMod.bindings);
            if (targetFn) {
                const cacheKey = `${implMod.file}\0${declNode.start}:${declNode.end}\0fn`;
                const cached = helperCache.get(cacheKey);
                if (cached) {
                    mergeBuckets(bucket, cached);
                    return;
                }
                const child = analyzeComponent(
                    implMod,
                    targetFn,
                    cache,
                    isPureformPackage,
                    [],
                    activeStack,
                    helperCache,
                    wrapperCtx,
                );
                if (!child) {
                    bail = true;
                    return;
                }
                helperCache.set(cacheKey, child.fullBucket);
                mergeBuckets(bucket, child.fullBucket);
                return;
            }
            if (requireFn) {
                // Non-function local JSX component (e.g. Object.assign / custom HOC):
                // bail so the symbol falls back to the subpath-level manifest.
                bail = true;
                return;
            }
            const exprNode =
                declNode.type === "VariableDeclarator"
                    ? (declNode.init as Node | undefined)
                    : declNode;
            if (exprNode) {
                const cacheKey = `${implMod.file}\0${declNode.start}:${declNode.end}\0expr`;
                const cached = helperCache.get(cacheKey);
                if (cached) {
                    mergeBuckets(bucket, cached);
                    return;
                }
                const child = analyzeBody(
                    implMod,
                    exprNode,
                    EMPTY_PROPS_CTX,
                    cache,
                    isPureformPackage,
                    [],
                    activeStack,
                    helperCache,
                    [],
                    wrapperCtx,
                );
                if (!child) {
                    bail = true;
                    return;
                }
                helperCache.set(cacheKey, child.fullBucket);
                mergeBuckets(bucket, child.fullBucket);
            }
        } finally {
            activeStack.delete(key);
        }
    };

    const walk = (
        node: unknown,
        activePred: UsageManifestPredicate | undefined,
        parent: Node | null,
        key: string,
    ) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) {
            for (const item of node) walk(item, activePred, parent, key);
            return;
        }
        const n = node as Node;
        const type = n.type as string | undefined;
        if (!type) return;

        // Skip type annotations.
        if (type.startsWith("TS") && !type.endsWith("Expression")) return;

        if (moduleLevel) {
            if (
                type === "FunctionDeclaration" ||
                type === "FunctionExpression" ||
                type === "ArrowFunctionExpression" ||
                type === "ClassDeclaration" ||
                type === "ClassExpression"
            ) {
                return;
            }
            if (type === "AssignmentExpression") {
                const left = unwrap(n.left as Node);
                if (
                    left.type === "Identifier" ||
                    (left.type === "MemberExpression" && !left.computed)
                ) {
                    walk(n.right, activePred, n, "right");
                    return;
                }
            }
        }

        // Dynamic `import(...)` inside a component body cannot be resolved per-symbol;
        // bail so the consumer safely falls back to the subpath-level manifest.
        if (type === "ImportExpression") {
            bail = true;
            return;
        }

        if (type === "BlockStatement") {
            const frame = new Set<string>();
            for (const stmt of (n.body as Node[]) ?? []) {
                if (stmt.type === "VariableDeclaration") {
                    for (const d of stmt.declarations as Node[]) {
                        collectPatternNames(d.id, frame);
                    }
                } else if (
                    (stmt.type === "FunctionDeclaration" ||
                        stmt.type === "ClassDeclaration") &&
                    stmt.id
                ) {
                    frame.add((stmt.id as Node).name as string);
                }
            }
            shadowedStack.push(frame);
            try {
                for (const stmt of (n.body as Node[]) ?? []) {
                    walk(stmt, activePred, n, "body");
                }
            } finally {
                shadowedStack.pop();
            }
            return;
        }

        if (
            type === "FunctionDeclaration" ||
            type === "FunctionExpression" ||
            type === "ArrowFunctionExpression"
        ) {
            const frame = new Set<string>();
            for (const param of (n.params as Node[]) ?? []) {
                collectPatternNames(param, frame);
            }
            if (n.id && (n.id as Node).type === "Identifier") {
                frame.add((n.id as Node).name as string);
            }
            shadowedStack.push(frame);
            try {
                for (const [k, v] of Object.entries(n)) {
                    if (k === "type" || k === "typeAnnotation") continue;
                    if (v && typeof v === "object") {
                        walk(v, activePred, n, k);
                    }
                }
            } finally {
                shadowedStack.pop();
            }
            return;
        }

        if (type === "CallExpression") {
            if (activeWrapperSig) {
                const callee = unwrap(n.callee as Node);
                const args = (n.arguments as Node[]) ?? [];
                if (
                    callee.type === "Identifier" &&
                    mod.bindings.rootHooks.has(callee.name as string)
                ) {
                    const localName = callee.name as string;
                    const importedName =
                        mod.bindings.rootHookNames.get(localName) ?? localName;
                    const target = args[0] ? unwrap(args[0]) : undefined;
                    const kind = boundParamKind(target);
                    if (kind === "component" || kind === "anatomy") {
                        if (wrapperNarrowsVariants(activeWrapperSig)) {
                            if (FACTORY_HOOKS.has(importedName)) {
                                bail = true;
                                return;
                            }
                            if (
                                kind === "component" &&
                                args[1] &&
                                !isForwardedSelectionExpr(args[1])
                            ) {
                                bail = true;
                                return;
                            }
                            if (kind === "anatomy" && args[1]) {
                                const optionsArg = unwrap(args[1]);
                                const isNullish =
                                    (optionsArg.type === "Literal" &&
                                        optionsArg.value === null) ||
                                    (optionsArg.type === "Identifier" &&
                                        optionsArg.name === "undefined");
                                if (!isNullish) {
                                    if (
                                        optionsArg.type !== "ObjectExpression"
                                    ) {
                                        bail = true;
                                        return;
                                    }
                                    const props =
                                        optionsArg.properties as Node[];
                                    if (
                                        props.some(
                                            (p) =>
                                                p.type === "SpreadElement" ||
                                                p.computed,
                                        )
                                    ) {
                                        bail = true;
                                        return;
                                    }
                                    const selProp = props.find((p) => {
                                        if (p.type !== "Property") return false;
                                        const k = p.key as Node;
                                        return (
                                            (k.type === "Identifier" &&
                                                k.name === "selection") ||
                                            (k.type === "Literal" &&
                                                k.value === "selection")
                                        );
                                    });
                                    if (
                                        selProp &&
                                        !isForwardedSelectionExpr(
                                            selProp.value as Node,
                                        )
                                    ) {
                                        bail = true;
                                        return;
                                    }
                                }
                            }
                        }
                        for (let i = 1; i < args.length; i++) {
                            walk(args[i], activePred, n, "arguments");
                        }
                        return;
                    }
                    if (
                        target?.type === "Literal" &&
                        typeof target.value === "string"
                    ) {
                        const b = getBucket(activePred);
                        b.components.add(target.value);
                        b.unrestricted.add(target.value);
                        for (let i = 1; i < args.length; i++) {
                            walk(args[i], activePred, n, "arguments");
                        }
                        return;
                    }
                }
            }
            const wrapperEntry = resolveWrapperCallee(n.callee as Node);
            if (wrapperEntry) {
                const wrapperSig = wrapperEntry.sig;
                const args = (n.arguments as Node[]) ?? [];
                if (args.some((arg) => arg.type === "SpreadElement")) {
                    bail = true;
                    return;
                }
                const entries: {
                    readonly binding: GrammarBinding;
                    readonly expr: Node | undefined;
                }[] = [];
                for (const [idxStr, binding] of Object.entries(
                    wrapperSig.params,
                )) {
                    entries.push({ binding, expr: args[Number(idxStr)] });
                }
                const propEntries = Object.entries(wrapperSig.props);
                if (propEntries.length > 0) {
                    const optIdx = wrapperSig.optionsArg ?? 0;
                    const optArg = args[optIdx];
                    const optObj = optArg ? unwrap(optArg) : undefined;
                    const isNullish =
                        !optObj ||
                        (optObj.type === "Literal" && optObj.value === null) ||
                        (optObj.type === "Identifier" &&
                            optObj.name === "undefined");
                    if (!isNullish && optObj.type !== "ObjectExpression") {
                        bail = true;
                        return;
                    }
                    const propMap = new Map<string, Node>();
                    if (optObj && optObj.type === "ObjectExpression") {
                        for (const prop of optObj.properties as Node[]) {
                            if (prop.type === "SpreadElement") {
                                bail = true;
                                return;
                            }
                            if (prop.type !== "Property" || prop.computed) {
                                continue;
                            }
                            const keyNode = prop.key as Node;
                            const keyName =
                                keyNode.type === "Identifier"
                                    ? (keyNode.name as string)
                                    : keyNode.type === "Literal" &&
                                        typeof keyNode.value === "string"
                                      ? keyNode.value
                                      : undefined;
                            if (keyName) {
                                propMap.set(keyName, prop.value as Node);
                            }
                        }
                    }
                    for (const [key, binding] of propEntries) {
                        entries.push({ binding, expr: propMap.get(key) });
                    }
                }
                const targetBucket = getBucket(activePred);
                applyWrapperBindings(wrapperSig, entries, targetBucket);
                foldWrapperBody(wrapperEntry, targetBucket);
                for (const arg of args) {
                    walk(arg, activePred, n, "arguments");
                }
                return;
            }
        }

        if (type === "LogicalExpression" && n.operator === "&&") {
            walk(n.left, activePred, n, "left");
            const extracted = !activePred
                ? extractPredicate(n.left as Node, propsCtx)
                : undefined;
            walk(n.right, activePred ?? extracted, n, "right");
            return;
        }

        if (type === "ConditionalExpression") {
            walk(n.test, activePred, n, "test");
            const extracted = !activePred
                ? extractPredicate(n.test as Node, propsCtx)
                : undefined;
            walk(n.consequent, activePred ?? extracted, n, "consequent");
            walk(n.alternate, activePred, n, "alternate");
            return;
        }

        if (type === "IfStatement") {
            walk(n.test, activePred, n, "test");
            const extracted = !activePred
                ? extractPredicate(n.test as Node, propsCtx)
                : undefined;
            walk(n.consequent, activePred ?? extracted, n, "consequent");
            if (n.alternate) walk(n.alternate, activePred, n, "alternate");
            return;
        }

        if (type === "JSXElement") {
            const opening = n.openingElement as Node;
            const wrapperEntry = resolveWrapperJsx(opening.name as Node);
            if (wrapperEntry) {
                const wrapperSig = wrapperEntry.sig;
                const propMap = new Map<string, Node | undefined>();
                for (const attr of opening.attributes as Node[]) {
                    if (attr.type === "JSXSpreadAttribute") {
                        bail = true;
                        return;
                    }
                    if (attr.type !== "JSXAttribute") continue;
                    const propName = (attr.name as Node).name as string;
                    const attrVal = attr.value as Node | null;
                    if (attrVal === null) {
                        propMap.set(propName, { type: "Literal", value: true });
                    } else if (attrVal.type === "JSXExpressionContainer") {
                        propMap.set(propName, attrVal.expression as Node);
                        walk(
                            attrVal.expression,
                            activePred,
                            attrVal,
                            "expression",
                        );
                    } else {
                        propMap.set(propName, attrVal);
                        walk(attrVal, activePred, attr, "value");
                    }
                }
                const entries: {
                    readonly binding: GrammarBinding;
                    readonly expr: Node | undefined;
                }[] = [];
                for (const [key, binding] of Object.entries(wrapperSig.props)) {
                    entries.push({ binding, expr: propMap.get(key) });
                }
                const targetBucket = getBucket(activePred);
                applyWrapperBindings(wrapperSig, entries, targetBucket);
                foldWrapperBody(wrapperEntry, targetBucket);
                for (const child of (n.children as Node[]) ?? []) {
                    walk(child, activePred, n, "children");
                }
                return;
            }
            const info = tagInfo(opening.name as Node);

            // Solid <Show when={cond} fallback={fb}>children</Show>
            if (info?.kind === "solid" && info.name === "Show") {
                let whenExpr: Node | undefined;
                let fallbackExpr: Node | undefined;
                let hasSpread = false;
                for (const attr of opening.attributes as Node[]) {
                    if (attr.type === "JSXSpreadAttribute") {
                        hasSpread = true;
                        walk(attr.argument, activePred, attr, "argument");
                        continue;
                    }
                    if (attr.type !== "JSXAttribute") continue;
                    const attrName = (attr.name as Node).name as string;
                    const attrVal = attr.value as Node | null;
                    if (
                        attrName === "when" &&
                        attrVal?.type === "JSXExpressionContainer"
                    ) {
                        whenExpr = attrVal.expression as Node;
                    } else if (
                        attrName === "fallback" &&
                        attrVal?.type === "JSXExpressionContainer"
                    ) {
                        fallbackExpr = attrVal.expression as Node;
                    } else if (attrVal) {
                        walk(attrVal, activePred, attr, "value");
                    }
                }
                if (whenExpr) walk(whenExpr, activePred, opening, "when");
                if (fallbackExpr) {
                    walk(fallbackExpr, activePred, opening, "fallback");
                }
                const extracted =
                    !activePred && !hasSpread && whenExpr
                        ? extractPredicate(whenExpr, propsCtx)
                        : undefined;
                for (const child of (n.children as Node[]) ?? []) {
                    walk(child, activePred ?? extracted, n, "children");
                }
                return;
            }

            // Solid <Switch fallback={fb}><Match when={cond}>...</Match></Switch>
            if (info?.kind === "solid" && info.name === "Switch") {
                for (const attr of opening.attributes as Node[]) {
                    walk(attr, activePred, opening, "attributes");
                }
                for (const child of (n.children as Node[]) ?? []) {
                    if (child.type === "JSXElement") {
                        const childOpening = child.openingElement as Node;
                        const childInfo = tagInfo(childOpening.name as Node);
                        if (
                            childInfo?.kind === "solid" &&
                            childInfo.name === "Match"
                        ) {
                            let whenExpr: Node | undefined;
                            let hasSpread = false;
                            for (const attr of childOpening.attributes as Node[]) {
                                if (attr.type === "JSXSpreadAttribute") {
                                    hasSpread = true;
                                    walk(
                                        attr.argument,
                                        activePred,
                                        attr,
                                        "argument",
                                    );
                                    continue;
                                }
                                if (
                                    attr.type === "JSXAttribute" &&
                                    (attr.name as Node).name === "when" &&
                                    (attr.value as Node | null)?.type ===
                                        "JSXExpressionContainer"
                                ) {
                                    whenExpr = (attr.value as Node)
                                        .expression as Node;
                                } else {
                                    walk(
                                        attr,
                                        activePred,
                                        childOpening,
                                        "attributes",
                                    );
                                }
                            }
                            if (whenExpr) {
                                walk(
                                    whenExpr,
                                    activePred,
                                    childOpening,
                                    "when",
                                );
                            }
                            const extracted =
                                !activePred && !hasSpread && whenExpr
                                    ? extractPredicate(whenExpr, propsCtx)
                                    : undefined;
                            for (const grand of (child.children as Node[]) ??
                                []) {
                                walk(
                                    grand,
                                    activePred ?? extracted,
                                    child,
                                    "children",
                                );
                            }
                            continue;
                        }
                    }
                    walk(child, activePred, n, "children");
                }
                return;
            }

            const bucket = getBucket(activePred);

            if (info?.kind === "builtin") {
                const usage = (
                    COMPONENT_USAGE as Record<string, ComponentUsage>
                )[info.subpath]!;
                let hasSpread = false;
                const props = new Map<string, StaticValues>();
                const exactFalse = new Set<string>();
                const exactFalsy = new Set<string>();
                const forwardedProps = new Map<string, string>();

                for (const attr of opening.attributes as Node[]) {
                    if (attr.type === "JSXSpreadAttribute") {
                        hasSpread = true;
                        walk(attr.argument, activePred, attr, "argument");
                        continue;
                    }
                    const propName = (attr.name as Node).name as string;
                    const attrVal = attr.value as Node | null;
                    forwardedProps.delete(propName);
                    exactFalse.delete(propName);
                    exactFalsy.delete(propName);
                    if (attrVal === null) {
                        props.set(propName, new Set(["true"]));
                    } else {
                        if (attrVal.type === "JSXExpressionContainer") {
                            const expr = attrVal.expression as Node;
                            const wrapperProp = propNameOf(expr, propsCtx);
                            if (wrapperProp !== undefined) {
                                forwardedProps.set(propName, wrapperProp);
                            }
                            walk(expr, activePred, attrVal, "expression");
                        } else {
                            walk(attrVal, activePred, attr, "value");
                        }
                        props.set(propName, staticValues(attrVal));
                        if (isDefinitelyFalse(attrVal)) {
                            exactFalse.add(propName);
                        }
                        if (isDefinitelyFalsy(attrVal)) {
                            exactFalsy.add(propName);
                        }
                    }
                }

                const jsxChildren = ((n.children as Node[]) ?? []).filter(
                    (child) => {
                        if (child.type === "JSXText") {
                            return (
                                normalizeJsxText(child.value as string) !== ""
                            );
                        }
                        if (child.type === "JSXExpressionContainer") {
                            return (
                                (child.expression as Node).type !==
                                "JSXEmptyExpression"
                            );
                        }
                        return true;
                    },
                );
                if (jsxChildren.length > 0) {
                    forwardedProps.delete("children");
                    exactFalse.delete("children");
                    exactFalsy.delete("children");
                    if (jsxChildren.length === 1) {
                        const only = jsxChildren[0]!;
                        if (only.type === "JSXExpressionContainer") {
                            const expr = only.expression as Node;
                            const wrapperProp = propNameOf(expr, propsCtx);
                            if (wrapperProp !== undefined) {
                                forwardedProps.set("children", wrapperProp);
                            }
                            props.set("children", staticValues(only));
                            if (isDefinitelyFalse(only)) {
                                exactFalse.add("children");
                            }
                            if (isDefinitelyFalsy(only)) {
                                exactFalsy.add("children");
                            }
                        } else if (only.type === "JSXText") {
                            props.set(
                                "children",
                                normalizeJsxTextCandidates(
                                    only.value as string,
                                ),
                            );
                        } else {
                            props.set("children", ALL);
                        }
                    } else {
                        props.set("children", ALL);
                    }
                }

                for (const [entry, groups] of Object.entries(usage.entries)) {
                    addComponentEntry(
                        bucket,
                        entry,
                        groups,
                        props,
                        forwardedProps,
                        hasSpread,
                    );
                }

                if (usage.conditional) {
                    if (hasSpread) {
                        for (const rule of usage.conditional) {
                            for (const [entry, groups] of Object.entries(
                                rule.entries,
                            )) {
                                addComponentEntry(
                                    bucket,
                                    entry,
                                    groups,
                                    props,
                                    forwardedProps,
                                    true,
                                );
                            }
                        }
                    } else {
                        const site = {
                            props,
                            hasSpread: false,
                            exactFalse,
                            exactFalsy,
                            ...(info.part !== undefined && { part: info.part }),
                        };
                        for (const rule of usage.conditional) {
                            const innerProp =
                                rule.when.kind === "part"
                                    ? undefined
                                    : rule.when.prop;
                            const liftedWrapperProp =
                                innerProp !== undefined
                                    ? forwardedProps.get(innerProp)
                                    : undefined;
                            if (
                                liftedWrapperProp !== undefined &&
                                !activePred &&
                                rule.when.kind !== "part"
                            ) {
                                const liftedPred: UsageManifestPredicate = {
                                    ...rule.when,
                                    prop: liftedWrapperProp,
                                };
                                const liftedBucket = getBucket(liftedPred);
                                for (const [entry, groups] of Object.entries(
                                    rule.entries,
                                )) {
                                    addComponentEntry(
                                        liftedBucket,
                                        entry,
                                        groups,
                                        props,
                                        forwardedProps,
                                        false,
                                    );
                                }
                            } else if (evaluatePropPredicate(rule.when, site)) {
                                for (const [entry, groups] of Object.entries(
                                    rule.entries,
                                )) {
                                    addComponentEntry(
                                        bucket,
                                        entry,
                                        groups,
                                        props,
                                        forwardedProps,
                                        false,
                                    );
                                }
                            }
                        }
                    }
                }
            } else if (info?.kind === "external") {
                bucket.packages.add(info.specifier);
                for (const attr of opening.attributes as Node[]) {
                    walk(attr, activePred, opening, "attributes");
                }
            } else if (info?.kind === "bail") {
                bail = true;
                return;
            } else if (info?.kind === "local") {
                foldLocalTarget(info.file, info.name, bucket, true);
                for (const attr of opening.attributes as Node[]) {
                    walk(attr, activePred, opening, "attributes");
                }
            } else {
                for (const attr of opening.attributes as Node[]) {
                    walk(attr, activePred, opening, "attributes");
                }
            }

            for (const child of (n.children as Node[]) ?? []) {
                walk(child, activePred, n, "children");
            }
            return;
        }

        // Non-JSX value reference to a Pureform component or external Pureform package:
        // widen conservatively and mark symbol opaque.
        if (type === "Identifier") {
            const name = n.name as string;
            const isPropKey =
                (parent?.type === "MemberExpression" &&
                    key === "property" &&
                    !parent.computed) ||
                (parent?.type === "Property" &&
                    key === "key" &&
                    !parent.computed) ||
                parent?.type === "JSXAttribute" ||
                parent?.type === "JSXIdentifier" ||
                parent?.type === "JSXOpeningElement" ||
                parent?.type === "JSXClosingElement" ||
                parent?.type === "ImportSpecifier" ||
                parent?.type === "ImportDefaultSpecifier" ||
                parent?.type === "ImportNamespaceSpecifier";
            if (!isPropKey) {
                if (
                    mod.bindings.rootHooks.has(name) ||
                    resolveWrapperIdent(name) !== undefined
                ) {
                    bail = true;
                    return;
                }
                const builtinSubpath =
                    mod.bindings.components.get(name) ??
                    mod.bindings.componentNamespaces.get(name);
                if (builtinSubpath) {
                    opaque = true;
                    addFullModule(always, builtinSubpath);
                } else {
                    const extSpec =
                        mod.bindings.externalPackages.get(name) ??
                        mod.bindings.externalNamespaces.get(name);
                    if (extSpec) {
                        opaque = true;
                        always.packages.add(extSpec);
                    } else if (
                        mod.bindings.localNamespaces.has(name) ||
                        mod.bindings.bailLocals.has(name) ||
                        mod.bindings.mutatedLocals.has(name)
                    ) {
                        bail = true;
                    } else if (mod.bindings.localDecls.has(name)) {
                        foldLocalTarget(
                            mod.file,
                            name,
                            getBucket(activePred),
                            false,
                        );
                    } else {
                        const localImp = mod.bindings.localImports.get(name);
                        if (localImp) {
                            foldLocalTarget(
                                localImp.file,
                                localImp.imported,
                                getBucket(activePred),
                                false,
                            );
                        }
                    }
                }
            }
            return;
        }

        for (const [childKey, childVal] of Object.entries(n)) {
            if (
                childKey === "type" ||
                childKey === "start" ||
                childKey === "end"
            )
                continue;
            walk(childVal, activePred, n, childKey);
        }
    };

    const walkParamDefaults = (pattern: unknown) => {
        if (!pattern || typeof pattern !== "object") return;
        const p = pattern as Node;
        if (p.type === "AssignmentPattern") {
            walkParamDefaults(p.left);
            walk(p.right, undefined, p, "right");
        } else if (p.type === "ObjectPattern") {
            for (const prop of (p.properties as Node[]) ?? []) {
                if (prop.type === "Property") {
                    if (prop.computed) {
                        walk(prop.key, undefined, prop, "key");
                    }
                    walkParamDefaults(prop.value);
                } else if (prop.type === "RestElement") {
                    walkParamDefaults(prop.argument);
                }
            }
        } else if (p.type === "ArrayPattern") {
            for (const el of (p.elements as unknown[]) ?? []) {
                walkParamDefaults(el);
            }
        } else if (p.type === "RestElement") {
            walkParamDefaults(p.argument);
        }
    };
    for (const param of paramNodes) {
        walkParamDefaults(param);
    }
    walk(bodyNode, undefined, null, "body");
    if (bail) return undefined;

    // Compute `full` as the union of `always` and all `when` buckets.
    const fullBucket = createBucket();
    mergeBuckets(fullBucket, always);
    const whenRules: UsageManifestWhenRule[] = [];
    for (const [, { predicate, bucket }] of [...whenBuckets.entries()].sort(
        ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0),
    )) {
        mergeBuckets(fullBucket, bucket);
        const use = bucketToFragment(bucket, false);
        const forwards = sortedForwards(bucket);
        if (
            use.components.length > 0 ||
            (use.packages && use.packages.length > 0) ||
            forwards.length > 0
        ) {
            whenRules.push({
                when: predicate,
                use,
                ...(forwards.length > 0 && { forward: forwards }),
            });
        }
    }

    // Widen all forwarded variant groups in `fullBucket` to ALL so both `full`
    // and local-helper merges (`foldLocalTarget`) preserve every possible value.
    for (const fwd of fullBucket.forwards.values()) {
        let entryMap = fullBucket.variants.get(fwd.component);
        if (!entryMap) {
            entryMap = new Map();
            fullBucket.variants.set(fwd.component, entryMap);
        }
        entryMap.set(fwd.group, ALL);
    }

    const full = bucketToFragment(fullBucket, true);
    if (opaque) {
        return {
            symbol: {
                always: full,
                full,
                opaque: true,
            },
            fullBucket,
        };
    }

    const alwaysFrag = bucketToFragment(always, false);
    const alwaysForwards = sortedForwards(always);
    return {
        symbol: {
            always: alwaysFrag,
            ...(whenRules.length > 0 && { when: whenRules }),
            ...(alwaysForwards.length > 0 && { forward: alwaysForwards }),
            full,
        },
        fullBucket,
    };
};

/** Scans exported component symbols for a library subpath's entry file(s). */
export interface SubpathSymbolScanResult {
    readonly symbols?: Readonly<Record<string, UsageManifestSymbol>>;
    /** True when any reachable module in the subpath has module-level Pureform effects,
     *  side-effect imports, or failed to parse. When true, per-export metadata (both
     *  `symbols` and `wrappers`) must be omitted so consumers keep the subpath union. */
    readonly hasModuleEffects: boolean;
}

export const scanSubpathSymbols = (
    entryFiles: readonly string[],
    isPureformPackage: (specifier: string, importer: string) => boolean,
    keep: readonly string[] = [],
    grammar?: ScannerGrammarOptions,
): SubpathSymbolScanResult => {
    const cache = new Map<string, ParsedModule | null>();
    const helperCache = new Map<string, BucketState>();
    const moduleEffectCache = new Map<string, BucketState | null>();
    let wrapperCtx: WrapperContext = EMPTY_WRAPPER_CTX;
    const getModuleEffects = (mod: ParsedModule): BucketState | null => {
        if (moduleEffectCache.has(mod.file)) {
            return moduleEffectCache.get(mod.file)!;
        }
        if (mod.hasSideEffectImport) {
            moduleEffectCache.set(mod.file, null);
            return null;
        }
        if (mod.moduleEffectNodes.length === 0) {
            const empty = createBucket();
            moduleEffectCache.set(mod.file, empty);
            return empty;
        }
        const analyzed = analyzeBody(
            mod,
            { type: "BlockStatement", body: mod.moduleEffectNodes },
            EMPTY_PROPS_CTX,
            cache,
            isPureformPackage,
            [],
            new Set(),
            helperCache,
            [],
            wrapperCtx,
            undefined,
            true,
        );
        const result = analyzed ? analyzed.fullBucket : null;
        moduleEffectCache.set(mod.file, result);
        return result;
    };

    const hasModuleEffects = (bucket: BucketState): boolean =>
        bucket.components.size > 0 || bucket.packages.size > 0;

    const visitedModules = new Set<string>();
    const moduleStack = [...entryFiles];
    while (moduleStack.length > 0) {
        const current = moduleStack.pop()!;
        if (visitedModules.has(current)) continue;
        visitedModules.add(current);
        const currentMod = parseModule(current, cache, isPureformPackage);
        if (!currentMod) return { hasModuleEffects: true };
        for (const dep of currentMod.localDependencies) {
            if (!visitedModules.has(dep)) moduleStack.push(dep);
        }
    }

    wrapperCtx = resolveSymbolWrappers(
        visitedModules,
        cache,
        isPureformPackage,
        grammar,
    );

    for (const file of visitedModules) {
        const currentMod = cache.get(file);
        if (!currentMod) return { hasModuleEffects: true };
        const eff = getModuleEffects(currentMod);
        if (!eff || hasModuleEffects(eff)) return { hasModuleEffects: true };
    }

    const allExports = new Map<string, ResolvedExport>();
    const collided = new Set<string>();

    for (const entry of entryFiles) {
        const resolved = resolveExports(entry, cache, isPureformPackage);
        for (const [name, target] of resolved) {
            if (allExports.has(name)) {
                collided.add(name);
            } else {
                allExports.set(name, target);
            }
        }
    }

    const symbols: Record<string, UsageManifestSymbol> = {};
    for (const name of [...allExports.keys()].sort()) {
        if (collided.has(name)) continue;
        const target = allExports.get(name)!;
        const mod = parseModule(target.file, cache, isPureformPackage);
        if (!mod) continue;
        const fn = unwrapComponentFn(target.node, mod.bindings);
        if (!fn) continue;
        // Skip exported wrapper functions (already emitted under `exports[subpath].wrappers`).
        let isWrapperExport = false;
        const fileWrappers = wrapperCtx.byFile.get(target.file);
        if (fileWrappers) {
            for (const [localName, declNode] of mod.bindings.localDecls) {
                if (declNode === target.node && fileWrappers.has(localName)) {
                    isWrapperExport = true;
                    break;
                }
            }
        }
        if (isWrapperExport) continue;
        const targetEffects = getModuleEffects(mod);
        if (!targetEffects || hasModuleEffects(targetEffects)) continue;
        // Skip exports that have compound sub-components mutated onto them (`Comp.Part = ...`).
        let isMutated = mod.bindings.mutatedLocals.has(name);
        if (!isMutated) {
            for (const [localName, declNode] of mod.bindings.localDecls) {
                if (
                    declNode === target.node &&
                    mod.bindings.mutatedLocals.has(localName)
                ) {
                    isMutated = true;
                    break;
                }
            }
        }
        if (isMutated) continue;
        const analyzed = analyzeComponent(
            mod,
            fn,
            cache,
            isPureformPackage,
            keep,
            new Set([`${target.file}\0${name}`]),
            helperCache,
            wrapperCtx,
        );
        if (analyzed) {
            symbols[name] = analyzed.symbol;
        }
    }

    return {
        ...(Object.keys(symbols).length > 0 && { symbols }),
        hasModuleEffects: false,
    };
};
