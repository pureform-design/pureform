// Static library usage manifest (`pureform.usage.json`): published by component libraries built
// on Pureform so consumer apps can keep `prune: true` without losing library-rendered components,
// variants, or tokens.

import type { Usage, VariantUsage } from "./usage";

export const USAGE_MANIFEST_VERSION = 1 as const;
export const USAGE_MANIFEST_FILENAME = "pureform.usage.json" as const;

/** Token metadata recorded per library export subpath. */
export interface UsageManifestTokens {
    /** Custom property names (without leading `--`) read by this subpath's source/styles. */
    readonly vars?: readonly string[];
    /** Dotted token refs/globs (e.g. `colors.primary`, `radii.*`) kept by this subpath. */
    readonly keepTokens?: readonly string[];
    /** Whether this subpath uses runtime themes whose tokens cannot be pruned statically. */
    readonly runtimeTheme?: boolean;
    /** Whether this subpath constructs CSS custom property or token names dynamically. */
    readonly dynamic?: boolean;
}

/** A component/variant/package usage slice used inside per-symbol manifest summaries. */
export interface UsageManifestFragment {
    /** Component registry entry names rendered by this slice. */
    readonly components: readonly string[];
    /** Variant values selected per component. Omitted component or group keeps all values. */
    readonly variants?: VariantUsage;
    /** Bare package specifiers referenced by this slice. */
    readonly packages?: readonly string[];
}

/** A prop on a wrapper component forwarded directly to a Pureform component's variant group. */
export interface UsageManifestPropForward {
    /** Prop name on the wrapper component. */
    readonly prop: string;
    /** Target Pureform component registry entry name (e.g. `"button"`). */
    readonly component: string;
    /** Target variant group name on `component` (e.g. `"variant"`). */
    readonly group: string;
}

/** A static JSX call-site predicate evaluated against a wrapper component's props. */
export type UsageManifestPredicate =
    | { readonly kind: "present"; readonly prop: string }
    | { readonly kind: "truthy"; readonly prop: string }
    | { readonly kind: "notFalse"; readonly prop: string }
    | {
          readonly kind: "equals";
          readonly prop: string;
          readonly values: readonly string[];
      }
    | { readonly kind: "part"; readonly part: string };

/** Usage contributed only when a wrapper call site satisfies `when`. */
export interface UsageManifestWhenRule {
    readonly when: UsageManifestPredicate;
    readonly use: UsageManifestFragment;
    readonly forward?: readonly UsageManifestPropForward[];
}

/** Per-exported-symbol usage summary enabling prop-aware consumer pruning. */
export interface UsageManifestSymbol {
    /** Unconditional usage whenever this symbol is rendered. */
    readonly always: UsageManifestFragment;
    /** Conditional usage gated by static JSX prop predicates. */
    readonly when?: readonly UsageManifestWhenRule[];
    /** Unconditional prop-to-variant forwarding rules. */
    readonly forward?: readonly UsageManifestPropForward[];
    /** Conservative full union used on spread props, dynamic refs, or opaque call sites. */
    readonly full: UsageManifestFragment;
    /** True when the symbol's body could not be statically decomposed (consumer falls back to `full`). */
    readonly opaque?: boolean;
}

/** Grammar symbols that a wrapper parameter or JSX prop can bind to. */
export type UsageManifestGrammarSymbol =
    | "component"
    | "selection"
    | "anatomy"
    | "indication"
    | "defaults"
    | "token"
    | "registry";

/** A grammar binding for a wrapper parameter or JSX prop. */
export type UsageManifestGrammarBinding =
    | UsageManifestGrammarSymbol
    | {
          readonly kind: "variant";
          readonly group: string;
          readonly component?: string;
      };

/** Serialized signature for an exported Pureform wrapper helper or component. */
export interface UsageManifestWrapper {
    /** Positional parameter bindings (0-based argument index). */
    readonly params?: Readonly<Record<number, UsageManifestGrammarBinding>>;
    /** JSX prop or options-object property bindings. */
    readonly props?: Readonly<Record<string, UsageManifestGrammarBinding>>;
    /** Positional argument index whose object literal holds `props` bindings. */
    readonly optionsArg?: number;
    /** Default variant selection when `component` is passed without `selection`/`variant`. */
    readonly defaultSelection?: "all" | "defaults";
    /** Components unconditionally kept whenever this wrapper is called. */
    readonly keep?: readonly string[];
    /** Token paths/globs kept whenever this wrapper is called. */
    readonly keepTokens?: readonly string[];
    /** Whether calling this wrapper accesses tokens dynamically. */
    readonly dynamicTokens?: boolean;
    /** Marks a wrapper that accesses registry metadata without looking up entries. */
    readonly safe?: boolean;
    /** Marks a wrapper as opaque so calling it bails out. */
    readonly opaque?: boolean;
}

/** Usage metadata for a single package export subpath (e.g. `"."`, `"./docs"`). */
export interface UsageManifestEntry {
    /** Component registry entry names rendered or referenced by this subpath. */
    readonly components: readonly string[];
    /** Variant values selected per component. Omitted component or group keeps all values. */
    readonly variants?: VariantUsage;
    /** Provider variant defaults declared by this subpath (`"*"` when dynamic defaults keep all
     *  variants), applied to consumer and transitive components at consumer scan time. */
    readonly defaults?: VariantUsage | "*";
    /** Token usage metadata for `"safe"` token pruning. */
    readonly tokens?: UsageManifestTokens;
    /** Bare package specifiers (e.g. `"@pureform-mdx/solid-web/docs"`) resolved transitively
     *  at consumer build time. */
    readonly packages?: readonly string[];
    /** Optional per-exported-symbol usage summaries for prop-aware consumer pruning. */
    readonly symbols?: Readonly<Record<string, UsageManifestSymbol>>;
    /** Optional exported wrapper signatures so consumer apps can scan call sites statically. */
    readonly wrappers?: Readonly<Record<string, UsageManifestWrapper>>;
}

/** Versioned package usage manifest emitted as `pureform.usage.json`. */
export interface UsageManifest {
    readonly schemaVersion: typeof USAGE_MANIFEST_VERSION;
    /** Usage keyed by package export subpath (`"."`, `"./docs"`, etc.). */
    readonly exports: Readonly<Record<string, UsageManifestEntry>>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const isStringArray = (value: unknown): value is readonly string[] =>
    Array.isArray(value) && value.every((item) => typeof item === "string");

function fail(message: string, source?: string): never {
    throw new Error(
        `pureform: invalid ${USAGE_MANIFEST_FILENAME}${source ? ` at ${source}` : ""}: ${message}`,
    );
}

const parseVariants = (
    value: unknown,
    subpath: string,
    source?: string,
    field = "variants",
): VariantUsage => {
    if (!isRecord(value)) {
        fail(`exports["${subpath}"].${field} must be an object`, source);
    }
    const variants: Record<string, Record<string, readonly string[]>> = {};
    for (const [component, groups] of Object.entries(value)) {
        if (!isRecord(groups)) {
            fail(
                `exports["${subpath}"].${field}["${component}"] must be an object`,
                source,
            );
        }
        const parsedGroups: Record<string, readonly string[]> = {};
        for (const [group, values] of Object.entries(groups)) {
            if (!isStringArray(values)) {
                fail(
                    `exports["${subpath}"].${field}["${component}"]["${group}"] must be a string array`,
                    source,
                );
            }
            parsedGroups[group] = [...new Set(values)].sort();
        }
        variants[component] = parsedGroups;
    }
    return variants;
};

const parseTokens = (
    value: unknown,
    subpath: string,
    source?: string,
): UsageManifestTokens => {
    if (!isRecord(value)) {
        fail(`exports["${subpath}"].tokens must be an object`, source);
    }
    const { vars, keepTokens, runtimeTheme, dynamic } = value;
    if (vars !== undefined && !isStringArray(vars)) {
        fail(
            `exports["${subpath}"].tokens.vars must be a string array`,
            source,
        );
    }
    if (keepTokens !== undefined && !isStringArray(keepTokens)) {
        fail(
            `exports["${subpath}"].tokens.keepTokens must be a string array`,
            source,
        );
    }
    if (runtimeTheme !== undefined && typeof runtimeTheme !== "boolean") {
        fail(
            `exports["${subpath}"].tokens.runtimeTheme must be a boolean`,
            source,
        );
    }
    if (dynamic !== undefined && typeof dynamic !== "boolean") {
        fail(`exports["${subpath}"].tokens.dynamic must be a boolean`, source);
    }
    return {
        ...(vars && vars.length > 0 && { vars: [...new Set(vars)].sort() }),
        ...(keepTokens &&
            keepTokens.length > 0 && {
                keepTokens: [...new Set(keepTokens)].sort(),
            }),
        ...(runtimeTheme !== undefined && { runtimeTheme }),
        ...(dynamic !== undefined && { dynamic }),
    };
};

const isNonEmptyString = (value: unknown): value is string =>
    typeof value === "string" && value.length > 0;

const parseFragment = (
    value: unknown,
    subpath: string,
    field: string,
    source?: string,
): UsageManifestFragment => {
    if (!isRecord(value)) {
        fail(`exports["${subpath}"].${field} must be an object`, source);
    }
    const components = value["components"];
    if (!isStringArray(components)) {
        fail(
            `exports["${subpath}"].${field}.components must be a string array`,
            source,
        );
    }
    const variants =
        value["variants"] === undefined
            ? undefined
            : parseVariants(
                  value["variants"],
                  subpath,
                  source,
                  `${field}.variants`,
              );
    const packages = value["packages"];
    if (packages !== undefined && !isStringArray(packages)) {
        fail(
            `exports["${subpath}"].${field}.packages must be a string array`,
            source,
        );
    }
    return {
        components: [...new Set(components)].sort(),
        ...(variants && Object.keys(variants).length > 0 && { variants }),
        ...(packages &&
            packages.length > 0 && {
                packages: [...new Set(packages)].sort(),
            }),
    };
};

const parseForwards = (
    value: unknown,
    subpath: string,
    field: string,
    source?: string,
): readonly UsageManifestPropForward[] => {
    if (!Array.isArray(value)) {
        fail(`exports["${subpath}"].${field} must be an array`, source);
    }
    const seen = new Map<string, UsageManifestPropForward>();
    for (let index = 0; index < value.length; index++) {
        const item = value[index];
        if (!isRecord(item)) {
            fail(
                `exports["${subpath}"].${field}[${index}] must be an object`,
                source,
            );
        }
        const { prop, component, group } = item;
        if (
            !isNonEmptyString(prop) ||
            !isNonEmptyString(component) ||
            !isNonEmptyString(group)
        ) {
            fail(
                `exports["${subpath}"].${field}[${index}] must have non-empty string prop, component, and group`,
                source,
            );
        }
        const key = `${prop}\0${component}\0${group}`;
        seen.set(key, { prop, component, group });
    }
    return [...seen.entries()]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([, entry]) => entry);
};

const parsePredicate = (
    value: unknown,
    subpath: string,
    field: string,
    source?: string,
): UsageManifestPredicate => {
    if (!isRecord(value)) {
        fail(`exports["${subpath}"].${field} must be an object`, source);
    }
    const kind = value["kind"];
    switch (kind) {
        case "present":
        case "truthy":
        case "notFalse": {
            const prop = value["prop"];
            if (!isNonEmptyString(prop)) {
                fail(
                    `exports["${subpath}"].${field}.prop must be a non-empty string`,
                    source,
                );
            }
            return { kind, prop };
        }
        case "equals": {
            const prop = value["prop"];
            const values = value["values"];
            if (!isNonEmptyString(prop)) {
                fail(
                    `exports["${subpath}"].${field}.prop must be a non-empty string`,
                    source,
                );
            }
            if (!isStringArray(values) || values.length === 0) {
                fail(
                    `exports["${subpath}"].${field}.values must be a non-empty string array`,
                    source,
                );
            }
            return { kind, prop, values: [...new Set(values)].sort() };
        }
        case "part": {
            const part = value["part"];
            if (!isNonEmptyString(part)) {
                fail(
                    `exports["${subpath}"].${field}.part must be a non-empty string`,
                    source,
                );
            }
            return { kind, part };
        }
        default:
            fail(
                `exports["${subpath}"].${field}.kind must be one of present, truthy, notFalse, equals, part`,
                source,
            );
    }
};

const parseSymbols = (
    value: unknown,
    subpath: string,
    source?: string,
): Readonly<Record<string, UsageManifestSymbol>> => {
    if (!isRecord(value)) {
        fail(`exports["${subpath}"].symbols must be an object`, source);
    }
    const symbols: Record<string, UsageManifestSymbol> = {};
    for (const name of Object.keys(value).sort()) {
        const raw = value[name];
        const base = `symbols["${name}"]`;
        if (!isRecord(raw)) {
            fail(`exports["${subpath}"].${base} must be an object`, source);
        }
        const always = parseFragment(
            raw["always"],
            subpath,
            `${base}.always`,
            source,
        );
        const full = parseFragment(
            raw["full"],
            subpath,
            `${base}.full`,
            source,
        );
        const rawWhen = raw["when"];
        let when: readonly UsageManifestWhenRule[] | undefined;
        if (rawWhen !== undefined) {
            if (!Array.isArray(rawWhen)) {
                fail(
                    `exports["${subpath}"].${base}.when must be an array`,
                    source,
                );
            }
            when = rawWhen.map((rule, index) => {
                const ruleField = `${base}.when[${index}]`;
                if (!isRecord(rule)) {
                    fail(
                        `exports["${subpath}"].${ruleField} must be an object`,
                        source,
                    );
                }
                const predicate = parsePredicate(
                    rule["when"],
                    subpath,
                    `${ruleField}.when`,
                    source,
                );
                const use = parseFragment(
                    rule["use"],
                    subpath,
                    `${ruleField}.use`,
                    source,
                );
                const forward =
                    rule["forward"] === undefined
                        ? undefined
                        : parseForwards(
                              rule["forward"],
                              subpath,
                              `${ruleField}.forward`,
                              source,
                          );
                return {
                    when: predicate,
                    use,
                    ...(forward && forward.length > 0 && { forward }),
                };
            });
        }
        const forward =
            raw["forward"] === undefined
                ? undefined
                : parseForwards(
                      raw["forward"],
                      subpath,
                      `${base}.forward`,
                      source,
                  );
        const opaque = raw["opaque"];
        if (opaque !== undefined && typeof opaque !== "boolean") {
            fail(
                `exports["${subpath}"].${base}.opaque must be a boolean`,
                source,
            );
        }
        symbols[name] = {
            always,
            ...(when && when.length > 0 && { when }),
            ...(forward && forward.length > 0 && { forward }),
            full,
            ...(opaque !== undefined && { opaque }),
        };
    }
    return symbols;
};

const GRAMMAR_SYMBOLS = new Set<string>([
    "component",
    "selection",
    "anatomy",
    "indication",
    "defaults",
    "token",
    "registry",
]);

const NON_NEG_INT_KEY = /^(?:0|[1-9]\d*)$/;

const parseGrammarBinding = (
    value: unknown,
    subpath: string,
    field: string,
    source?: string,
): UsageManifestGrammarBinding => {
    if (typeof value === "string") {
        if (GRAMMAR_SYMBOLS.has(value)) {
            return value as UsageManifestGrammarSymbol;
        }
        fail(
            `exports["${subpath}"].${field} must be a valid grammar symbol`,
            source,
        );
    }
    if (isRecord(value) && value["kind"] === "variant") {
        const group = value["group"];
        const component = value["component"];
        if (!isNonEmptyString(group)) {
            fail(
                `exports["${subpath}"].${field}.group must be a non-empty string`,
                source,
            );
        }
        if (component !== undefined && !isNonEmptyString(component)) {
            fail(
                `exports["${subpath}"].${field}.component must be a non-empty string`,
                source,
            );
        }
        return {
            kind: "variant",
            group,
            ...(component !== undefined && { component }),
        };
    }
    fail(
        `exports["${subpath}"].${field} must be a grammar symbol or { kind: "variant", group }`,
        source,
    );
};

const parseWrappers = (
    value: unknown,
    subpath: string,
    source?: string,
): Readonly<Record<string, UsageManifestWrapper>> => {
    if (!isRecord(value)) {
        fail(`exports["${subpath}"].wrappers must be an object`, source);
    }
    const wrappers: Record<string, UsageManifestWrapper> = {};
    for (const name of Object.keys(value).sort()) {
        const raw = value[name];
        const base = `wrappers["${name}"]`;
        if (!isRecord(raw)) {
            fail(`exports["${subpath}"].${base} must be an object`, source);
        }
        let params: Record<number, UsageManifestGrammarBinding> | undefined;
        if (raw["params"] !== undefined) {
            if (!isRecord(raw["params"])) {
                fail(
                    `exports["${subpath}"].${base}.params must be an object`,
                    source,
                );
            }
            params = {};
            const keys = Object.keys(raw["params"]).sort(
                (a, b) => Number(a) - Number(b),
            );
            for (const key of keys) {
                if (!NON_NEG_INT_KEY.test(key)) {
                    fail(
                        `exports["${subpath}"].${base}.params["${key}"] must be a non-negative integer index`,
                        source,
                    );
                }
                params[Number(key)] = parseGrammarBinding(
                    raw["params"][key],
                    subpath,
                    `${base}.params["${key}"]`,
                    source,
                );
            }
        }
        let props: Record<string, UsageManifestGrammarBinding> | undefined;
        if (raw["props"] !== undefined) {
            if (!isRecord(raw["props"])) {
                fail(
                    `exports["${subpath}"].${base}.props must be an object`,
                    source,
                );
            }
            props = {};
            for (const key of Object.keys(raw["props"]).sort()) {
                if (!isNonEmptyString(key)) {
                    fail(
                        `exports["${subpath}"].${base}.props key must be a non-empty string`,
                        source,
                    );
                }
                props[key] = parseGrammarBinding(
                    raw["props"][key],
                    subpath,
                    `${base}.props["${key}"]`,
                    source,
                );
            }
        }
        const optionsArg = raw["optionsArg"];
        if (
            optionsArg !== undefined &&
            (typeof optionsArg !== "number" ||
                !Number.isInteger(optionsArg) ||
                optionsArg < 0)
        ) {
            fail(
                `exports["${subpath}"].${base}.optionsArg must be a non-negative integer`,
                source,
            );
        }
        const defaultSelection = raw["defaultSelection"];
        if (
            defaultSelection !== undefined &&
            defaultSelection !== "all" &&
            defaultSelection !== "defaults"
        ) {
            fail(
                `exports["${subpath}"].${base}.defaultSelection must be "all" or "defaults"`,
                source,
            );
        }
        const keep = raw["keep"];
        if (keep !== undefined && !isStringArray(keep)) {
            fail(
                `exports["${subpath}"].${base}.keep must be a string array`,
                source,
            );
        }
        const keepTokens = raw["keepTokens"];
        if (keepTokens !== undefined && !isStringArray(keepTokens)) {
            fail(
                `exports["${subpath}"].${base}.keepTokens must be a string array`,
                source,
            );
        }
        const dynamicTokens = raw["dynamicTokens"];
        if (dynamicTokens !== undefined && typeof dynamicTokens !== "boolean") {
            fail(
                `exports["${subpath}"].${base}.dynamicTokens must be a boolean`,
                source,
            );
        }
        const safe = raw["safe"];
        if (safe !== undefined && typeof safe !== "boolean") {
            fail(
                `exports["${subpath}"].${base}.safe must be a boolean`,
                source,
            );
        }
        const opaque = raw["opaque"];
        if (opaque !== undefined && typeof opaque !== "boolean") {
            fail(
                `exports["${subpath}"].${base}.opaque must be a boolean`,
                source,
            );
        }
        wrappers[name] = {
            ...(params && Object.keys(params).length > 0 && { params }),
            ...(props && Object.keys(props).length > 0 && { props }),
            ...(optionsArg !== undefined && { optionsArg }),
            ...(defaultSelection !== undefined && { defaultSelection }),
            ...(keep && keep.length > 0 && { keep: [...new Set(keep)].sort() }),
            ...(keepTokens &&
                keepTokens.length > 0 && {
                    keepTokens: [...new Set(keepTokens)].sort(),
                }),
            ...(dynamicTokens !== undefined && { dynamicTokens }),
            ...(safe !== undefined && { safe }),
            ...(opaque !== undefined && { opaque }),
        };
    }
    return wrappers;
};

/** Validates and normalizes an unknown JSON value into a `UsageManifest`. */
export const parseUsageManifest = (
    value: unknown,
    source?: string,
): UsageManifest => {
    if (!isRecord(value)) fail("manifest must be a JSON object", source);
    if (value["schemaVersion"] !== USAGE_MANIFEST_VERSION) {
        fail(
            `unsupported schemaVersion ${String(value["schemaVersion"])} (expected ${USAGE_MANIFEST_VERSION})`,
            source,
        );
    }
    const rawExports = value["exports"];
    if (!isRecord(rawExports)) fail("exports must be an object", source);

    const exports: Record<string, UsageManifestEntry> = {};
    for (const subpath of Object.keys(rawExports).sort()) {
        const entry = rawExports[subpath];
        if (!isRecord(entry)) {
            fail(`exports["${subpath}"] must be an object`, source);
        }
        const components = entry["components"];
        if (!isStringArray(components)) {
            fail(
                `exports["${subpath}"].components must be a string array`,
                source,
            );
        }
        const variants =
            entry["variants"] === undefined
                ? undefined
                : parseVariants(entry["variants"], subpath, source);
        const rawDefaults = entry["defaults"];
        const defaults: VariantUsage | "*" | undefined =
            rawDefaults === undefined
                ? undefined
                : rawDefaults === "*"
                  ? "*"
                  : parseVariants(rawDefaults, subpath, source, "defaults");
        const tokens =
            entry["tokens"] === undefined
                ? undefined
                : parseTokens(entry["tokens"], subpath, source);
        const packages = entry["packages"];
        if (packages !== undefined && !isStringArray(packages)) {
            fail(
                `exports["${subpath}"].packages must be a string array`,
                source,
            );
        }
        const symbols =
            entry["symbols"] === undefined
                ? undefined
                : parseSymbols(entry["symbols"], subpath, source);
        const wrappers =
            entry["wrappers"] === undefined
                ? undefined
                : parseWrappers(entry["wrappers"], subpath, source);
        exports[subpath] = {
            components: [...new Set(components)].sort(),
            ...(variants && Object.keys(variants).length > 0 && { variants }),
            ...(defaults &&
                (defaults === "*" || Object.keys(defaults).length > 0) && {
                    defaults,
                }),
            ...(tokens && Object.keys(tokens).length > 0 && { tokens }),
            ...(packages &&
                packages.length > 0 && {
                    packages: [...new Set(packages)].sort(),
                }),
            ...(symbols && Object.keys(symbols).length > 0 && { symbols }),
            ...(wrappers && Object.keys(wrappers).length > 0 && { wrappers }),
        };
    }

    return { schemaVersion: USAGE_MANIFEST_VERSION, exports };
};

/** Converts a manifest entry into a `Usage` suitable for `mergeUsage`. */
export const manifestEntryToUsage = (entry: UsageManifestEntry): Usage => ({
    components: [...new Set(entry.components)].sort(),
    ...(entry.variants && { variants: entry.variants }),
    ...(entry.tokens?.vars &&
        entry.tokens.vars.length > 0 && {
            appVars: [...new Set(entry.tokens.vars)].sort(),
        }),
    ...(entry.tokens?.keepTokens &&
        entry.tokens.keepTokens.length > 0 && {
            keepTokens: [...new Set(entry.tokens.keepTokens)].sort(),
        }),
});

const sortVariantUsage = (
    usage: VariantUsage | undefined,
): VariantUsage | undefined => {
    if (!usage || Object.keys(usage).length === 0) return undefined;
    const next: Record<string, Record<string, readonly string[]>> = {};
    for (const comp of Object.keys(usage).sort()) {
        const groups = usage[comp]!;
        const nextGroups: Record<string, readonly string[]> = {};
        for (const group of Object.keys(groups).sort()) {
            nextGroups[group] = [...groups[group]!].sort();
        }
        next[comp] = nextGroups;
    }
    return next;
};

const sortFragment = (
    fragment: UsageManifestFragment,
): UsageManifestFragment => {
    const sortedVariants = sortVariantUsage(fragment.variants);
    return {
        components: [...fragment.components].sort(),
        ...(sortedVariants && { variants: sortedVariants }),
        ...(fragment.packages &&
            fragment.packages.length > 0 && {
                packages: [...fragment.packages].sort(),
            }),
    };
};

const sortSymbols = (
    symbols: Readonly<Record<string, UsageManifestSymbol>> | undefined,
): Readonly<Record<string, UsageManifestSymbol>> | undefined => {
    if (!symbols || Object.keys(symbols).length === 0) return undefined;
    const sorted: Record<string, UsageManifestSymbol> = {};
    for (const name of Object.keys(symbols).sort()) {
        const symbol = symbols[name]!;
        sorted[name] = {
            always: sortFragment(symbol.always),
            ...(symbol.when &&
                symbol.when.length > 0 && {
                    when: symbol.when.map((rule) => ({
                        when: rule.when,
                        use: sortFragment(rule.use),
                        ...(rule.forward &&
                            rule.forward.length > 0 && {
                                forward: rule.forward,
                            }),
                    })),
                }),
            ...(symbol.forward &&
                symbol.forward.length > 0 && { forward: symbol.forward }),
            full: sortFragment(symbol.full),
            ...(symbol.opaque !== undefined && { opaque: symbol.opaque }),
        };
    }
    return sorted;
};

const sortWrappers = (
    wrappers: Readonly<Record<string, UsageManifestWrapper>> | undefined,
): Readonly<Record<string, UsageManifestWrapper>> | undefined => {
    if (!wrappers || Object.keys(wrappers).length === 0) return undefined;
    const sorted: Record<string, UsageManifestWrapper> = {};
    for (const name of Object.keys(wrappers).sort()) {
        const wrapper = wrappers[name]!;
        let params: Record<number, UsageManifestGrammarBinding> | undefined;
        if (wrapper.params && Object.keys(wrapper.params).length > 0) {
            params = {};
            for (const key of Object.keys(wrapper.params).sort(
                (a, b) => Number(a) - Number(b),
            )) {
                params[Number(key)] = wrapper.params[Number(key)]!;
            }
        }
        let props: Record<string, UsageManifestGrammarBinding> | undefined;
        if (wrapper.props && Object.keys(wrapper.props).length > 0) {
            props = {};
            for (const key of Object.keys(wrapper.props).sort()) {
                props[key] = wrapper.props[key]!;
            }
        }
        sorted[name] = {
            ...(params && { params }),
            ...(props && { props }),
            ...(wrapper.optionsArg !== undefined && {
                optionsArg: wrapper.optionsArg,
            }),
            ...(wrapper.defaultSelection !== undefined && {
                defaultSelection: wrapper.defaultSelection,
            }),
            ...(wrapper.keep &&
                wrapper.keep.length > 0 && {
                    keep: [...wrapper.keep].sort(),
                }),
            ...(wrapper.keepTokens &&
                wrapper.keepTokens.length > 0 && {
                    keepTokens: [...wrapper.keepTokens].sort(),
                }),
            ...(wrapper.dynamicTokens !== undefined && {
                dynamicTokens: wrapper.dynamicTokens,
            }),
            ...(wrapper.safe !== undefined && { safe: wrapper.safe }),
            ...(wrapper.opaque !== undefined && { opaque: wrapper.opaque }),
        };
    }
    return sorted;
};

/** Serializes a `UsageManifest` deterministically with sorted keys and a trailing newline. */
export const formatUsageManifest = (manifest: UsageManifest): string => {
    const normalized = parseUsageManifest(manifest);
    const sortedExports: Record<string, UsageManifestEntry> = {};
    for (const subpath of Object.keys(normalized.exports).sort()) {
        const entry = normalized.exports[subpath]!;
        const sortedVariants = sortVariantUsage(entry.variants);
        const sortedDefaults =
            entry.defaults === "*" ? "*" : sortVariantUsage(entry.defaults);
        const sortedSymbols = sortSymbols(entry.symbols);
        const sortedWrappers = sortWrappers(entry.wrappers);
        sortedExports[subpath] = {
            components: [...entry.components].sort(),
            ...(sortedVariants && { variants: sortedVariants }),
            ...(sortedDefaults && { defaults: sortedDefaults }),
            ...(entry.tokens && { tokens: entry.tokens }),
            ...(entry.packages &&
                entry.packages.length > 0 && {
                    packages: [...entry.packages].sort(),
                }),
            ...(sortedSymbols && { symbols: sortedSymbols }),
            ...(sortedWrappers && { wrappers: sortedWrappers }),
        };
    }
    return `${JSON.stringify(
        {
            schemaVersion: normalized.schemaVersion,
            exports: sortedExports,
        },
        null,
        2,
    )}\n`;
};
