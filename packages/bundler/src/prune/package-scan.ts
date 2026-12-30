// Library-level package scanner: scans each export subpath independently and emits a
// `UsageManifest` (`pureform.usage.json`) recording components, variants, tokens, and transitive
// Pureform package dependencies.

import { accessSync, constants, existsSync, readFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";

import { mergeUsage, USAGE_MANIFEST_VERSION } from "@pureform/generate";
import type {
    UsageManifest,
    UsageManifestEntry,
    UsageManifestTokens,
} from "@pureform/generate";

import type { ScannerGrammarOptions } from "./grammar";
import { createManifestResolver } from "./manifest";
import { scanUsage } from "./scan";
import { scanSubpathSymbols } from "./symbol-scan";

const RUNTIME_THEME = /runtime-theme|themeScope\b|defineRuntimeTheme\b/;
const DYNAMIC_CUSTOM_PROPERTY =
    /--(?:[A-Za-z][\w-]*)?\$\{|["'`]--(?:[A-Za-z0-9_-]*)["'`]\s*\+/;
const STYLESHEET_IMPORT =
    /(?:import(?:\s+[^'"]+?\s+from)?\s*|import\s*\(\s*)["'](\.\.?\/[^"']+\.(?:css|scss|sass|less|pcss))(?:\?[^"']*)?["']/g;
const CSS_AT_IMPORT =
    /@(?:import|use|forward)\s+(?:url\(\s*(?:["']([^"']+)["']|([^\s"')]+))\s*\)|["']([^"']+)["'])/g;
const STYLESHEET_EXT_RE = /\.(?:css|scss|sass|less|pcss)$/i;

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
    /** Scanner grammar rules and convention options for custom Pureform wrappers. */
    readonly grammar?: ScannerGrammarOptions;
    /** Fail when any subpath scan bails out on dynamic registry usage. Default `true`. */
    readonly strict?: boolean;
}

export interface PackageScanResult {
    readonly manifest: UsageManifest;
    readonly warnings: readonly string[];
}

/** Normalizes an explicit package export subpath without collapsing `"./index"` or `"./docs/index"`. */
const normalizeExportSubpath = (name: string): string => {
    if (name === ".") return ".";
    const cleaned = name.replace(/^\.\//, "");
    return cleaned === "" ? "." : `./${cleaned}`;
};

/** Maps Vite `build.lib.entry` names (`index`, `docs/index`, `docs`) to package export subpaths. */
const viteEntryNameToSubpath = (name: string): string => {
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
            entries[viteEntryNameToSubpath(stem)] = item;
        }
        return entries;
    }
    if (libEntry && typeof libEntry === "object") {
        for (const [name, file] of Object.entries(
            libEntry as Record<string, unknown>,
        )) {
            if (typeof file !== "string") continue;
            entries[viteEntryNameToSubpath(name)] = file;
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
                    const key = normalizeExportSubpath(subpath);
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

const resolveStylesheetImport = (
    dir: string,
    rawSpecifier: string,
    parentExt: string,
): string | undefined => {
    const specifier = rawSpecifier.split(/[?#]/, 1)[0]!;
    if (!specifier.startsWith("./") && !specifier.startsWith("../")) {
        return undefined;
    }
    if (STYLESHEET_EXT_RE.test(specifier)) {
        const direct = resolve(dir, specifier);
        return existsSync(direct) ? direct : undefined;
    }
    if (extname(specifier) !== "") return undefined;

    const base = resolve(dir, specifier);
    const ext = parentExt.toLowerCase();
    if (ext === ".scss" || ext === ".sass") {
        const baseDir = dirname(base);
        const name = basename(base);
        const candidates = [
            `${base}.scss`,
            `${base}.sass`,
            `${base}.css`,
            join(baseDir, `_${name}.scss`),
            join(baseDir, `_${name}.sass`),
            join(base, "index.scss"),
            join(base, "_index.scss"),
            join(base, "index.sass"),
            join(base, "_index.sass"),
        ];
        return candidates.find((candidate) => existsSync(candidate));
    }
    if (ext === ".less") {
        const candidates = [`${base}.less`, `${base}.css`];
        return candidates.find((candidate) => existsSync(candidate));
    }
    return undefined;
};

const collectImportedStylesheets = (
    scriptFiles: readonly string[],
): string[] => {
    const visited = new Set<string>();
    const queue: string[] = [];

    for (const file of scriptFiles) {
        let source: string;
        try {
            source = readFileSync(file, "utf8");
        } catch {
            continue;
        }
        const dir = dirname(file);
        for (const match of source.matchAll(STYLESHEET_IMPORT)) {
            const target = resolve(dir, match[1]!);
            if (!visited.has(target) && existsSync(target)) {
                visited.add(target);
                queue.push(target);
            }
        }
    }

    const result: string[] = [];
    while (queue.length > 0) {
        const cssFile = queue.shift()!;
        result.push(cssFile);
        let source: string;
        try {
            source = readFileSync(cssFile, "utf8");
        } catch {
            continue;
        }
        const dir = dirname(cssFile);
        const parentExt = extname(cssFile);
        for (const match of source.matchAll(CSS_AT_IMPORT)) {
            const raw = match[1] ?? match[2] ?? match[3];
            if (!raw) continue;
            const target = resolveStylesheetImport(dir, raw, parentExt);
            if (target && !visited.has(target)) {
                visited.add(target);
                queue.push(target);
            }
        }
    }

    return result;
};

const collectEntryTokens = (
    files: readonly string[],
    scannedTokens: UsageManifestTokens | undefined,
    options: PackageScanOptions,
    scanTokens: boolean,
): UsageManifestTokens | undefined => {
    const vars = new Set<string>(options.vars ?? []);
    const keepTokens = new Set<string>(options.keepTokens ?? []);
    let runtimeTheme = false;
    let dynamic = false;

    if (scanTokens) {
        for (const v of scannedTokens?.vars ?? []) vars.add(v);
        for (const k of scannedTokens?.keepTokens ?? []) keepTokens.add(k);
        if (scannedTokens?.runtimeTheme) runtimeTheme = true;
        if (scannedTokens?.dynamic) dynamic = true;
        const stylesheets = collectImportedStylesheets(files);
        const fileTokens = scanFilesTokens([...files, ...stylesheets]);
        for (const v of fileTokens.vars) vars.add(v);
        if (fileTokens.runtimeTheme) runtimeTheme = true;
        if (fileTokens.dynamic) dynamic = true;
    }

    if (vars.size === 0 && keepTokens.size === 0 && !runtimeTheme && !dynamic) {
        return undefined;
    }
    return {
        ...(vars.size > 0 && { vars: [...vars].sort() }),
        ...(keepTokens.size > 0 && { keepTokens: [...keepTokens].sort() }),
        ...(runtimeTheme && { runtimeTheme }),
        ...(dynamic && { dynamic }),
    };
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
        const subpath = normalizeExportSubpath(rawSubpath);
        const rawEntry = entries[rawSubpath]!;
        const include = Array.isArray(rawEntry) ? rawEntry : [rawEntry];
        for (const entryPath of include) {
            const absEntry = resolve(root, entryPath);
            if (!existsSync(absEntry)) {
                throw new Error(
                    `pureform: export "${subpath}" entry "${entryPath}" does not exist (${absEntry}).`,
                );
            }
            try {
                accessSync(absEntry, constants.R_OK);
            } catch (error) {
                throw new Error(
                    `pureform: export "${subpath}" entry "${entryPath}" is not readable (${absEntry}): ${error instanceof Error ? error.message : String(error)}`,
                    { cause: error },
                );
            }
        }
        const scanned = scanUsage({
            root,
            outDir: join(root, ".pureform"),
            include,
            ...(options.exclude && { exclude: options.exclude }),
            ...(options.grammar && { grammar: options.grammar }),
            resolveExternal: false,
        });

        const subpathKeep = keepForSubpath(options.keep, subpath);
        const tokens = collectEntryTokens(
            scanned.files,
            scanned.manifestTokens,
            options,
            scanTokens,
        );
        const packages = new Set<string>();
        for (const imp of scanned.externalImports ?? []) {
            if (resolver.isPureformPackage(imp.specifier, imp.importer)) {
                packages.add(imp.specifier);
            }
        }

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
                ...(tokens && { tokens }),
                ...(packages.size > 0 && { packages: [...packages].sort() }),
            };
            continue;
        }

        const merged =
            subpathKeep.length > 0
                ? mergeUsage(scanned.usage, { components: subpathKeep })
                : scanned.usage;

        const absEntries = include.map((entryPath) => resolve(root, entryPath));
        const symbolScan = scanSubpathSymbols(
            absEntries,
            (specifier, importer) =>
                resolver.isPureformPackage(specifier, importer),
            subpathKeep,
            options.grammar,
        );

        exports[subpath] = {
            components: merged.components,
            ...(merged.variants &&
                Object.keys(merged.variants).length > 0 && {
                    variants: merged.variants,
                }),
            ...(scanned.providerDefaults && {
                defaults: scanned.providerDefaults,
            }),
            ...(tokens && { tokens }),
            ...(packages.size > 0 && { packages: [...packages].sort() }),
            ...(symbolScan.symbols && { symbols: symbolScan.symbols }),
            ...(!symbolScan.hasModuleEffects &&
                scanned.wrappers &&
                Object.keys(scanned.wrappers).length > 0 && {
                    wrappers: scanned.wrappers,
                }),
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
