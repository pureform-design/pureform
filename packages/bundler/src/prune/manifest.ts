// Resolution and traversal of library usage manifests (`pureform.usage.json`) for consumer pruning
// and producer package dependency detection.

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";

import { BINDING_PACKAGES } from "@pureform/binding-core/usage";
import {
    manifestEntryToUsage,
    mergeUsage,
    parseUsageManifest,
    USAGE_MANIFEST_FILENAME,
} from "@pureform/generate";
import type {
    Usage,
    UsageManifest,
    UsageManifestEntry,
    UsageManifestTokens,
    VariantUsage,
} from "@pureform/generate";

const BINDING_SET = new Set<string>(BINDING_PACKAGES);

export interface ParsedPackageSpecifier {
    readonly pkg: string;
    readonly subpath: string;
}

/** Splits a bare module specifier into package name and export subpath (`"."` or `"./..."`),
 *  or returns `undefined` for relative, absolute, builtin, virtual, or `@pureform/*` specifiers. */
export const parsePackageSpecifier = (
    specifier: string,
): ParsedPackageSpecifier | undefined => {
    if (
        !specifier ||
        specifier.startsWith(".") ||
        specifier.startsWith("/") ||
        specifier.startsWith("#") ||
        specifier.startsWith("\0") ||
        specifier.includes(":") ||
        isAbsolute(specifier) ||
        isBuiltin(specifier)
    ) {
        return undefined;
    }
    const clean = specifier.split("?")[0]!;
    if (clean.startsWith("@")) {
        const parts = clean.split("/");
        if (parts.length < 2) return undefined;
        const pkg = `${parts[0]}/${parts[1]}`;
        if (pkg.startsWith("@pureform/")) return undefined;
        const rest = parts.slice(2).join("/");
        return { pkg, subpath: rest ? `./${rest}` : "." };
    }
    const slash = clean.indexOf("/");
    if (slash === -1) return { pkg: clean, subpath: "." };
    return {
        pkg: clean.slice(0, slash),
        subpath: `./${clean.slice(slash + 1)}`,
    };
};

const canonicalize = (file: string): string => {
    try {
        return realpathSync(file);
    } catch {
        return file;
    }
};

/** Locates an installed package's `package.json` from `importer`, working for ESM-only packages
 *  that do not export `./package.json` in both Node and Bun. */
export const findPackageJson = (
    pkg: string,
    importer: string,
): string | undefined => {
    const req = createRequire(importer);
    try {
        return canonicalize(req.resolve(`${pkg}/package.json`));
    } catch {
        // ESM-only packages often omit `./package.json` from `exports`.
    }
    const paths = req.resolve.paths(pkg) ?? [];
    for (const base of paths) {
        const candidate = join(base, pkg, "package.json");
        if (existsSync(candidate)) return canonicalize(candidate);
    }
    return undefined;
};

const readJson = (file: string): unknown =>
    JSON.parse(readFileSync(file, "utf8")) as unknown;

const resolveBounded = (
    pkgDir: string,
    relPath: string,
): string | undefined => {
    if (relPath.length === 0) return undefined;
    const candidate = resolve(pkgDir, relPath);
    if (
        (candidate === pkgDir || candidate.startsWith(pkgDir + sep)) &&
        existsSync(candidate)
    ) {
        return canonicalize(candidate);
    }
    return undefined;
};

const BROWSER_IMPORT_CONDITIONS = new Set(["browser", "import", "default"]);
const NODE_IMPORT_CONDITIONS = new Set(["node", "import", "default"]);
const BROWSER_REQUIRE_CONDITIONS = new Set(["browser", "require", "default"]);
const NODE_REQUIRE_CONDITIONS = new Set(["node", "require", "default"]);

const resolveExportTarget = (
    target: unknown,
    conditions: ReadonlySet<string>,
): string | undefined => {
    if (typeof target === "string") return target;
    if (Array.isArray(target)) {
        for (const item of target) {
            const resolved = resolveExportTarget(item, conditions);
            if (resolved) return resolved;
        }
        return undefined;
    }
    if (target && typeof target === "object") {
        const record = target as Record<string, unknown>;
        for (const [key, value] of Object.entries(record)) {
            if (!conditions.has(key)) continue;
            const resolved = resolveExportTarget(value, conditions);
            if (resolved) return resolved;
        }
    }
    return undefined;
};

/** Resolves `${pkg}/pureform.usage.json` from `importer` for all applicable ESM targets
 *  (`browser` and `node` separately so neither target's manifest silently shadows the other
 *  for a single generated `.pureform/` output), preferring `import` over `require`, then
 *  falling back to `require`, `package.json#pureform.usage`, and `createRequire().resolve`. */
export const resolveManifestPaths = (
    pkg: string,
    importer: string,
): readonly string[] => {
    const pkgJsonPath = findPackageJson(pkg, importer);
    if (pkgJsonPath) {
        try {
            const pkgDir = dirname(pkgJsonPath);
            const pkgJson = readJson(pkgJsonPath) as {
                exports?: Record<string, unknown>;
                pureform?: { usage?: unknown };
            };
            const manifestExport =
                pkgJson?.exports?.[`./${USAGE_MANIFEST_FILENAME}`];
            const resolveTarget = (
                importConditions: ReadonlySet<string>,
                requireConditions: ReadonlySet<string>,
            ): string | undefined => {
                const target =
                    resolveExportTarget(manifestExport, importConditions) ??
                    resolveExportTarget(manifestExport, requireConditions);
                return target ? resolveBounded(pkgDir, target) : undefined;
            };
            const found: string[] = [];
            for (const resolved of [
                resolveTarget(
                    BROWSER_IMPORT_CONDITIONS,
                    BROWSER_REQUIRE_CONDITIONS,
                ),
                resolveTarget(NODE_IMPORT_CONDITIONS, NODE_REQUIRE_CONDITIONS),
            ]) {
                if (resolved && !found.includes(resolved)) found.push(resolved);
            }
            if (found.length > 0) return found;

            const usagePath = pkgJson?.pureform?.usage;
            if (typeof usagePath === "string") {
                const resolved = resolveBounded(pkgDir, usagePath);
                if (resolved) return [resolved];
            }
        } catch {
            // Fall through to CommonJS resolution below.
        }
    }
    const req = createRequire(importer);
    try {
        return [canonicalize(req.resolve(`${pkg}/${USAGE_MANIFEST_FILENAME}`))];
    } catch {
        return [];
    }
};

/** Resolves the first `${pkg}/pureform.usage.json` path from `importer`. */
export const resolveManifestPath = (
    pkg: string,
    importer: string,
): string | undefined => resolveManifestPaths(pkg, importer)[0];

/** Whether a `package.json` declares any `@pureform/*` binding package in dependencies or
 *  peerDependencies. */
export const packageUsesPureformBindings = (pkgJsonPath: string): boolean => {
    try {
        const pkgJson = readJson(pkgJsonPath) as {
            dependencies?: Record<string, unknown>;
            peerDependencies?: Record<string, unknown>;
        };
        for (const field of [pkgJson.dependencies, pkgJson.peerDependencies]) {
            if (!field || typeof field !== "object") continue;
            for (const dep of Object.keys(field)) {
                if (BINDING_SET.has(dep)) return true;
            }
        }
    } catch {
        // Unreadable package.json.
    }
    return false;
};

export interface AggregatedManifestTokens {
    readonly vars: readonly string[];
    readonly keepTokens: readonly string[];
    readonly runtimeTheme: boolean;
    readonly dynamic: boolean;
}

export interface ManifestResolution {
    readonly usages: readonly Usage[];
    readonly defaults: readonly (VariantUsage | "*")[];
    readonly tokens: AggregatedManifestTokens;
    readonly warnings: readonly string[];
}

export interface ResolvedSymbolEntry {
    readonly manifestPath: string;
    readonly subpath: string;
    readonly entry: UsageManifestEntry;
}

export interface ManifestResolver {
    /** Resolves an imported bare specifier and any transitive `packages` into usage, tokens,
     *  and warnings. */
    resolve(specifier: string, importer: string): void;
    /** Looks up a single-target manifest entry that provides per-symbol `symbols` metadata,
     *  recording its subpath-level `defaults` and `tokens`. Returns `undefined` when the
     *  specifier should fall back to subpath-level `resolve()`. */
    lookupEntry(
        specifier: string,
        importer: string,
    ): ResolvedSymbolEntry | undefined;
    /** Whether a bare specifier points to a package with a usage manifest or Pureform bindings
     *  (used by producer scans to record transitive `packages`). */
    isPureformPackage(specifier: string, importer: string): boolean;
    /** Accumulated result across all `resolve()` calls. */
    result(): ManifestResolution;
}

/** Creates a memoized resolver for a single scan pass. */
export const createManifestResolver = (): ManifestResolver => {
    const manifestPathCache = new Map<string, readonly string[]>();
    const manifestCache = new Map<string, UsageManifest | null>();
    const pkgJsonCache = new Map<string, string | null>();
    const visitedEntries = new Set<string>();
    const warnedMissing = new Set<string>();
    const warnedSubpath = new Set<string>();
    const warnings: string[] = [];
    const usages: Usage[] = [];
    const defaults: (VariantUsage | "*")[] = [];
    const vars = new Set<string>();
    const keepTokens = new Set<string>();
    let runtimeTheme = false;
    let dynamic = false;

    const getManifestPaths = (
        pkg: string,
        importer: string,
    ): readonly string[] => {
        const key = `${dirname(importer)}\0${pkg}`;
        const cached = manifestPathCache.get(key);
        if (cached) return cached;
        const found = resolveManifestPaths(pkg, importer);
        manifestPathCache.set(key, found);
        return found;
    };

    const getPkgJsonPath = (
        pkg: string,
        importer: string,
    ): string | undefined => {
        const key = `${dirname(importer)}\0${pkg}`;
        if (pkgJsonCache.has(key)) return pkgJsonCache.get(key) ?? undefined;
        const found = findPackageJson(pkg, importer);
        pkgJsonCache.set(key, found ?? null);
        return found;
    };

    const loadManifest = (manifestPath: string): UsageManifest | undefined => {
        if (manifestCache.has(manifestPath)) {
            return manifestCache.get(manifestPath) ?? undefined;
        }
        try {
            const parsed = parseUsageManifest(
                readJson(manifestPath),
                manifestPath,
            );
            manifestCache.set(manifestPath, parsed);
            return parsed;
        } catch (error) {
            manifestCache.set(manifestPath, null);
            warnings.push(
                error instanceof Error ? error.message : String(error),
            );
            return undefined;
        }
    };

    const recordTokens = (tokens: UsageManifestTokens | undefined) => {
        if (!tokens) return;
        for (const v of tokens.vars ?? []) vars.add(v);
        for (const k of tokens.keepTokens ?? []) keepTokens.add(k);
        if (tokens.runtimeTheme) runtimeTheme = true;
        if (tokens.dynamic) dynamic = true;
    };

    const visitedMeta = new Set<string>();

    const recordEntryMeta = (
        manifestPath: string,
        subpath: string,
        entry: UsageManifestEntry,
    ) => {
        const key = `${manifestPath}\0${subpath}`;
        if (visitedMeta.has(key)) return;
        visitedMeta.add(key);
        if (entry.defaults) defaults.push(entry.defaults);
        recordTokens(entry.tokens);
    };

    const visitEntry = (
        manifestPath: string,
        subpath: string,
        entry: UsageManifestEntry,
    ) => {
        const key = `${manifestPath}\0${subpath}`;
        if (visitedEntries.has(key)) return;
        visitedEntries.add(key);
        usages.push(manifestEntryToUsage(entry));
        recordEntryMeta(manifestPath, subpath, entry);
        for (const dep of entry.packages ?? []) {
            resolveSpecifier(dep, manifestPath);
        }
    };

    const resolveSpecifier = (specifier: string, importer: string) => {
        const parsed = parsePackageSpecifier(specifier);
        if (!parsed) return;
        const { pkg, subpath } = parsed;
        const manifestPaths = getManifestPaths(pkg, importer);
        if (manifestPaths.length > 0) {
            for (const manifestPath of manifestPaths) {
                const manifest = loadManifest(manifestPath);
                if (!manifest) continue;
                const entry = manifest.exports[subpath];
                if (entry) {
                    visitEntry(manifestPath, subpath, entry);
                    continue;
                }
                const warnKey = `${manifestPath}\0${subpath}`;
                if (!warnedSubpath.has(warnKey)) {
                    warnedSubpath.add(warnKey);
                    warnings.push(
                        `pureform: ${pkg}'s ${USAGE_MANIFEST_FILENAME} has no entry for "${subpath}"; keeping all exports from ${pkg}.`,
                    );
                }
                for (const [expSubpath, expEntry] of Object.entries(
                    manifest.exports,
                )) {
                    visitEntry(manifestPath, expSubpath, expEntry);
                }
            }
            return;
        }
        // Safety net: warn if an imported package depends on Pureform bindings without a manifest.
        if (warnedMissing.has(pkg)) return;
        const pkgJsonPath = getPkgJsonPath(pkg, importer);
        if (pkgJsonPath && packageUsesPureformBindings(pkgJsonPath)) {
            warnedMissing.add(pkg);
            warnings.push(
                `pureform: ${pkg} depends on Pureform bindings but does not export ${USAGE_MANIFEST_FILENAME}; components it renders may be pruned. Publish a manifest with pureformScanner or \`pureform scan\`, add its components to \`prune.keep\`, or set \`prune: false\`.`,
            );
        }
    };

    const lookupEntry = (
        specifier: string,
        importer: string,
    ): ResolvedSymbolEntry | undefined => {
        const parsed = parsePackageSpecifier(specifier);
        if (!parsed) return undefined;
        const { pkg, subpath } = parsed;
        const manifestPaths = getManifestPaths(pkg, importer);
        if (manifestPaths.length !== 1) return undefined;
        const manifestPath = manifestPaths[0]!;
        const manifest = loadManifest(manifestPath);
        if (!manifest) return undefined;
        const entry = manifest.exports[subpath];
        const hasSymbols =
            entry?.symbols !== undefined &&
            Object.keys(entry.symbols).length > 0;
        const hasWrappers =
            entry?.wrappers !== undefined &&
            Object.keys(entry.wrappers).length > 0;
        if (!entry || (!hasSymbols && !hasWrappers)) {
            return undefined;
        }
        recordEntryMeta(manifestPath, subpath, entry);
        return { manifestPath, subpath, entry };
    };

    return {
        resolve: resolveSpecifier,
        lookupEntry,
        isPureformPackage(specifier: string, importer: string): boolean {
            const parsed = parsePackageSpecifier(specifier);
            if (!parsed) return false;
            if (getManifestPaths(parsed.pkg, importer).length > 0) return true;
            const pkgJsonPath = getPkgJsonPath(parsed.pkg, importer);
            return (
                pkgJsonPath !== undefined &&
                packageUsesPureformBindings(pkgJsonPath)
            );
        },
        result(): ManifestResolution {
            return {
                usages,
                defaults,
                tokens: {
                    vars: [...vars].sort(),
                    keepTokens: [...keepTokens].sort(),
                    runtimeTheme,
                    dynamic,
                },
                warnings,
            };
        },
    };
};

/** Loads an explicit `prune.usage` entry: either an inline `Usage` object or a path to a
 *  `pureform.usage.json` manifest or raw `Usage` JSON file. */
export const loadUsageInput = (
    input: string | Usage,
    root: string,
): {
    readonly usage: Usage;
    readonly defaults?: readonly (VariantUsage | "*")[];
    readonly tokens?: UsageManifestTokens;
    readonly warnings?: readonly string[];
} => {
    if (typeof input !== "string") return { usage: input };
    const file = resolve(root, input);
    const raw = readJson(file) as Record<string, unknown>;
    if (raw && typeof raw === "object" && "schemaVersion" in raw) {
        const manifest = parseUsageManifest(raw, file);
        const entries = Object.values(manifest.exports);
        const resolver = createManifestResolver();
        const defaults: (VariantUsage | "*")[] = [];
        const vars = new Set<string>();
        const keepTokens = new Set<string>();
        let runtimeTheme = false;
        let dynamic = false;
        for (const entry of entries) {
            if (entry.defaults) defaults.push(entry.defaults);
            for (const v of entry.tokens?.vars ?? []) vars.add(v);
            for (const k of entry.tokens?.keepTokens ?? []) keepTokens.add(k);
            if (entry.tokens?.runtimeTheme) runtimeTheme = true;
            if (entry.tokens?.dynamic) dynamic = true;
            for (const pkg of entry.packages ?? []) {
                resolver.resolve(pkg, file);
            }
        }
        const transitive = resolver.result();
        defaults.push(...transitive.defaults);
        for (const v of transitive.tokens.vars) vars.add(v);
        for (const k of transitive.tokens.keepTokens) keepTokens.add(k);
        if (transitive.tokens.runtimeTheme) runtimeTheme = true;
        if (transitive.tokens.dynamic) dynamic = true;

        const usage = mergeUsage(
            ...entries.map(manifestEntryToUsage),
            ...transitive.usages,
        );
        return {
            usage,
            ...(defaults.length > 0 && { defaults }),
            tokens: {
                ...(vars.size > 0 && { vars: [...vars].sort() }),
                ...(keepTokens.size > 0 && {
                    keepTokens: [...keepTokens].sort(),
                }),
                ...(runtimeTheme && { runtimeTheme }),
                ...(dynamic && { dynamic }),
            },
            ...(transitive.warnings.length > 0 && {
                warnings: transitive.warnings,
            }),
        };
    }
    if (
        !raw ||
        typeof raw !== "object" ||
        !Array.isArray(raw["components"]) ||
        !raw["components"].every((c) => typeof c === "string")
    ) {
        throw new Error(
            `pureform: invalid usage file at ${file}: expected a UsageManifest or a Usage object with a string[] "components" field.`,
        );
    }
    if (raw["variants"] !== undefined) {
        const variants = raw["variants"];
        const validVariants =
            Boolean(variants) &&
            typeof variants === "object" &&
            !Array.isArray(variants) &&
            Object.values(variants as Record<string, unknown>).every(
                (groups) =>
                    Boolean(groups) &&
                    typeof groups === "object" &&
                    !Array.isArray(groups) &&
                    Object.values(groups as Record<string, unknown>).every(
                        (vals) =>
                            Array.isArray(vals) &&
                            vals.every((v) => typeof v === "string"),
                    ),
            );
        if (!validVariants) {
            throw new Error(
                `pureform: invalid usage file at ${file}: "variants" must map component names to objects of string[] variant values.`,
            );
        }
    }
    for (const field of ["keepTokens", "appVars", "themes"] as const) {
        const value = raw[field];
        if (
            value !== undefined &&
            (!Array.isArray(value) ||
                !value.every((v) => typeof v === "string"))
        ) {
            throw new Error(
                `pureform: invalid usage file at ${file}: "${field}" must be a string[].`,
            );
        }
    }
    return { usage: raw as unknown as Usage };
};
