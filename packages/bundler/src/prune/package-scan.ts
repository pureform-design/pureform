// Library-level package scanner: scans each export subpath independently and emits a
// `UsageManifest` (`pureform.usage.json`) recording components, variants, tokens, and transitive
// Pureform package dependencies.

import { existsSync, readFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";

import { mergeUsage, USAGE_MANIFEST_VERSION } from "@pureform/generate";
import type {
    UsageManifest,
    UsageManifestEntry,
    UsageManifestTokens,
} from "@pureform/generate";

import { createManifestResolver } from "./manifest";
import { scanUsage } from "./scan";

const RUNTIME_THEME = /runtime-theme|themeScope\b|defineRuntimeTheme\b/;
const DYNAMIC_CUSTOM_PROPERTY = /--(?:[A-Za-z][\w-]*)?\$\{|["'`]--["'`]\s*\+/;

/** Options for scanning a component library to produce `pureform.usage.json`. */
export interface PackageScanOptions {
    /** Library package root, absolute. */
    readonly root: string;
    /** Export subpaths mapped to their source entry file(s), relative to `root`.
     *  Example: `{ ".": "src/index.ts", "./docs": "src/docs/index.ts" }`.
     *  When omitted, inferred from `package.json#exports` or `src/index.{ts,tsx,js,jsx}`. */
    readonly entries?: Readonly<Record<string, string | readonly string[]>>;
    /** Component names to keep with all variants (e.g. custom preset components accessed via
     *  dynamic `registry.entry(name)`). Pass an array for all subpaths, or a record keyed by
     *  subpath (`"."`, `"./docs"`). */
    readonly keep?:
        | readonly string[]
        | Readonly<Record<string, readonly string[]>>;
    /** Files or folders to skip, relative to `root` (e.g. dynamic registry wrappers). */
    readonly exclude?: readonly string[];
    /** Scan token custom properties and `tokenVar(...)` calls per subpath. Default `true`. */
    readonly tokens?: boolean;
    /** Extra dotted token refs/globs (e.g. `"colors.primary"`, `"radii.*"`) to record in
     *  `tokens.keepTokens`. */
    readonly keepTokens?: readonly string[];
    /** Extra custom property names (without leading `--`) to record in `tokens.vars`. */
    readonly vars?: readonly string[];
    /** Fail when any subpath scan bails out on dynamic registry usage. Default `true`. */
    readonly strict?: boolean;
}

export interface PackageScanResult {
    readonly manifest: UsageManifest;
    readonly warnings: readonly string[];
}

const normalizeSubpath = (name: string): string => {
    if (name === "." || name === "index") return ".";
    const cleaned = name.replace(/^\.\//, "").replace(/\/index$/, "");
    return cleaned === "" || cleaned === "index" ? "." : `./${cleaned}`;
};

const SOURCE_EXTENSIONS = [".ts", ".tsx", ".mts", ".js", ".jsx", ".mjs"];

const findSourceEntry = (root: string, stem: string): string | undefined => {
    for (const ext of SOURCE_EXTENSIONS) {
        const direct = join(root, `${stem}${ext}`);
        if (existsSync(direct)) return `${stem}${ext}`;
    }
    for (const ext of SOURCE_EXTENSIONS) {
        const index = join(root, stem, `index${ext}`);
        if (existsSync(index)) return `${stem}/index${ext}`;
    }
    return undefined;
};

const isTypesOnlyExport = (target: unknown): boolean => {
    if (typeof target === "string") return target.endsWith(".d.ts");
    if (!target || typeof target !== "object") return false;
    const keys = Object.keys(target as Record<string, unknown>);
    return keys.length > 0 && keys.every((key) => key === "types");
};

/** Derives subpath → source entry mappings from Vite `build.lib.entry` and/or `package.json`. */
export const derivePackageEntries = (
    root: string,
    libEntry?: unknown,
): Record<string, string | readonly string[]> => {
    const entries: Record<string, string | readonly string[]> = {};
    if (typeof libEntry === "string") {
        entries["."] = libEntry;
        return entries;
    }
    if (Array.isArray(libEntry)) {
        for (const item of libEntry) {
            if (typeof item !== "string") continue;
            const stem = basename(item, extname(item));
            entries[normalizeSubpath(stem)] = item;
        }
        return entries;
    }
    if (libEntry && typeof libEntry === "object") {
        for (const [name, file] of Object.entries(
            libEntry as Record<string, unknown>,
        )) {
            if (typeof file !== "string") continue;
            entries[normalizeSubpath(name)] = file;
        }
        return entries;
    }

    // Fallback: inspect package.json#exports and probe matching `src/` files.
    const pkgPath = join(root, "package.json");
    if (existsSync(pkgPath)) {
        try {
            const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as {
                exports?: Record<string, unknown>;
            };
            if (pkg.exports && typeof pkg.exports === "object") {
                for (const [subpath, target] of Object.entries(pkg.exports)) {
                    if (
                        !subpath.startsWith(".") ||
                        subpath.endsWith(".json") ||
                        isTypesOnlyExport(target)
                    ) {
                        continue;
                    }
                    const key = normalizeSubpath(subpath);
                    const stem =
                        key === "." ? "src/index" : `src/${key.slice(2)}`;
                    const found = findSourceEntry(root, stem);
                    if (found) entries[key] = found;
                }
            }
        } catch {
            // Fall through to default `src/index.*`.
        }
    }
    if (Object.keys(entries).length === 0) {
        const fallback = findSourceEntry(root, "src/index");
        if (fallback) entries["."] = fallback;
    }
    return entries;
};

const keepForSubpath = (
    keep: PackageScanOptions["keep"],
    subpath: string,
): readonly string[] => {
    if (!keep) return [];
    if (Array.isArray(keep)) return keep;
    return (keep as Readonly<Record<string, readonly string[]>>)[subpath] ?? [];
};

const scanFilesTokens = (files: readonly string[]) => {
    const vars = new Set<string>();
    let runtimeTheme = false;
    let dynamic = false;
    for (const file of files) {
        let source: string;
        try {
            source = readFileSync(file, "utf8");
        } catch {
            continue;
        }
        if (RUNTIME_THEME.test(source)) runtimeTheme = true;
        if (DYNAMIC_CUSTOM_PROPERTY.test(source)) dynamic = true;
        for (const match of source.matchAll(/--([A-Za-z][\w-]*)/g)) {
            vars.add(match[1]!);
        }
    }
    return { vars, runtimeTheme, dynamic };
};

/** Scans each export subpath of a library package and builds its `UsageManifest`. */
export const scanPackageUsage = (
    options: PackageScanOptions,
): PackageScanResult => {
    const root = resolve(options.root);
    const entries = options.entries ?? derivePackageEntries(root);
    const subpathKeys = Object.keys(entries).sort();
    if (subpathKeys.length === 0) {
        throw new Error(
            `pureform: no library entries found under ${root}. Pass \`entries\` (e.g. { ".": "src/index.ts" }) or configure Vite \`build.lib.entry\`.`,
        );
    }

    const strict = options.strict !== false;
    const scanTokens = options.tokens !== false;
    const resolver = createManifestResolver();
    const warnings: string[] = [];
    const exports: Record<string, UsageManifestEntry> = {};

    for (const rawSubpath of subpathKeys) {
        const subpath = normalizeSubpath(rawSubpath);
        const rawEntry = entries[rawSubpath]!;
        const include = Array.isArray(rawEntry) ? rawEntry : [rawEntry];
        for (const entryPath of include) {
            const absEntry = resolve(root, entryPath);
            if (!existsSync(absEntry)) {
                throw new Error(
                    `pureform: export "${subpath}" entry "${entryPath}" does not exist (${absEntry}).`,
                );
            }
        }
        const scanned = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include,
            ...(options.exclude && { exclude: options.exclude }),
            resolveExternal: false,
        });

        const subpathKeep = keepForSubpath(options.keep, subpath);
        if (!scanned.usage) {
            const reason = `export "${subpath}" could not be statically scanned: ${scanned.warnings.join("; ")}`;
            if (strict) {
                throw new Error(
                    `pureform: ${reason}. Exclude dynamic registry wrapper files with \`exclude\` and list their components in \`keep\`, or pass \`strict: false\`.`,
                );
            }
            warnings.push(`pureform: ${reason}`);
            exports[subpath] = {
                components: [...new Set(subpathKeep)].sort(),
            };
            continue;
        }

        const merged =
            subpathKeep.length > 0
                ? mergeUsage(scanned.usage, { components: subpathKeep })
                : scanned.usage;

        const packages = new Set<string>();
        for (const imp of scanned.externalImports ?? []) {
            if (resolver.isPureformPackage(imp.specifier, imp.importer)) {
                packages.add(imp.specifier);
            }
        }

        let tokens: UsageManifestTokens | undefined;
        if (scanTokens) {
            const fileTokens = scanFilesTokens(scanned.files);
            const vars = new Set<string>([
                ...fileTokens.vars,
                ...(options.vars ?? []),
            ]);
            const keepTokens = new Set<string>([
                ...(scanned.manifestTokens?.keepTokens ?? []),
                ...(options.keepTokens ?? []),
            ]);
            const runtimeTheme =
                fileTokens.runtimeTheme ||
                (scanned.manifestTokens?.runtimeTheme ?? false);
            const dynamic =
                fileTokens.dynamic ||
                (scanned.manifestTokens?.dynamic ?? false);
            if (
                vars.size > 0 ||
                keepTokens.size > 0 ||
                runtimeTheme ||
                dynamic
            ) {
                tokens = {
                    ...(vars.size > 0 && { vars: [...vars].sort() }),
                    ...(keepTokens.size > 0 && {
                        keepTokens: [...keepTokens].sort(),
                    }),
                    ...(runtimeTheme && { runtimeTheme }),
                    ...(dynamic && { dynamic }),
                };
            }
        }

        exports[subpath] = {
            components: merged.components,
            ...(merged.variants &&
                Object.keys(merged.variants).length > 0 && {
                    variants: merged.variants,
                }),
            ...(tokens && { tokens }),
            ...(packages.size > 0 && { packages: [...packages].sort() }),
        };
    }

    return {
        manifest: {
            schemaVersion: USAGE_MANIFEST_VERSION,
            exports,
        },
        warnings,
    };
};
