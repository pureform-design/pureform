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

/** Serializes a `UsageManifest` deterministically with sorted keys and a trailing newline. */
export const formatUsageManifest = (manifest: UsageManifest): string => {
    const normalized = parseUsageManifest(manifest);
    const sortedExports: Record<string, UsageManifestEntry> = {};
    for (const subpath of Object.keys(normalized.exports).sort()) {
        const entry = normalized.exports[subpath]!;
        const sortedVariants = sortVariantUsage(entry.variants);
        const sortedDefaults =
            entry.defaults === "*" ? "*" : sortVariantUsage(entry.defaults);
        sortedExports[subpath] = {
            components: [...entry.components].sort(),
            ...(sortedVariants && { variants: sortedVariants }),
            ...(sortedDefaults && { defaults: sortedDefaults }),
            ...(entry.tokens && { tokens: entry.tokens }),
            ...(entry.packages &&
                entry.packages.length > 0 && {
                    packages: [...entry.packages].sort(),
                }),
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
