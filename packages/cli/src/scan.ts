// `pureform scan [--check]`: scans a component library's source entries and writes
// `pureform.usage.json` so consumer apps can keep `prune: true` enabled.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";

import { scanPackageUsage } from "@pureform/bundler";
import {
    formatUsageManifest,
    USAGE_MANIFEST_FILENAME,
} from "@pureform/generate";

import { CliError } from "./errors";
import type { CliIO } from "./generate";

/** Flags accepted by `pureform scan`. */
export interface ScanFlags {
    readonly root?: string;
    readonly entry?: readonly string[];
    readonly out?: string;
    readonly keep?: readonly string[];
    readonly exclude?: readonly string[];
    readonly keepTokens?: readonly string[];
    readonly vars?: readonly string[];
    readonly tokens?: boolean;
    readonly strict?: boolean;
    readonly check?: boolean;
}

const toPosix = (path: string): string => path.split(sep).join("/");

const splitCommaValues = (
    values: readonly string[] | undefined,
): string[] | undefined => {
    if (!values || values.length === 0) return undefined;
    const out: string[] = [];
    for (const value of values) {
        for (const part of value.split(",")) {
            const trimmed = part.trim();
            if (trimmed.length > 0) out.push(trimmed);
        }
    }
    return out.length > 0 ? out : undefined;
};

const parseEntries = (
    values: readonly string[] | undefined,
): Record<string, string> | undefined => {
    if (!values || values.length === 0) return undefined;
    const entries: Record<string, string> = {};
    for (const raw of values) {
        const eq = raw.indexOf("=");
        if (eq === -1) {
            const trimmed = raw.trim();
            if (!trimmed) {
                throw new CliError(
                    `pureform: --entry "${raw}" must be a non-empty file path or <subpath>=<file>.`,
                );
            }
            if (values.length > 1) {
                throw new CliError(
                    `pureform: --entry "${raw}" must use <subpath>=<file> when passing multiple entries (for example --entry .=src/index.ts --entry ./docs=src/docs.ts).`,
                );
            }
            entries["."] = trimmed;
            continue;
        }
        const subpath = raw.slice(0, eq).trim();
        const file = raw.slice(eq + 1).trim();
        if (!subpath || !file) {
            throw new CliError(
                `pureform: --entry "${raw}" must be <subpath>=<file>.`,
            );
        }
        entries[subpath] = file;
    }
    return entries;
};

/** Runs `pureform scan` and resolves to the exit code (0 on success, 1 on failure or `--check` drift). */
export const runScan = (flags: ScanFlags, io: CliIO): number => {
    const show = (path: string) => toPosix(relative(io.cwd, path)) || ".";
    try {
        const root = flags.root ? resolve(io.cwd, flags.root) : io.cwd;
        const outPath = resolve(
            root,
            flags.out ?? `dist/${USAGE_MANIFEST_FILENAME}`,
        );
        const entries = parseEntries(flags.entry);
        const keep = splitCommaValues(flags.keep);
        const exclude = splitCommaValues(flags.exclude);
        const keepTokens = splitCommaValues(flags.keepTokens);
        const vars = splitCommaValues(flags.vars);

        const result = scanPackageUsage({
            root,
            ...(entries === undefined ? {} : { entries }),
            ...(keep === undefined ? {} : { keep }),
            ...(exclude === undefined ? {} : { exclude }),
            ...(keepTokens === undefined ? {} : { keepTokens }),
            ...(vars === undefined ? {} : { vars }),
            ...(flags.tokens === undefined ? {} : { tokens: flags.tokens }),
            ...(flags.strict === undefined ? {} : { strict: flags.strict }),
        });

        for (const warning of result.warnings) {
            io.stderr(
                warning.startsWith("pureform:")
                    ? warning
                    : `pureform: ${warning}`,
            );
        }

        const formatted = formatUsageManifest(result.manifest);
        const existing = existsSync(outPath)
            ? readFileSync(outPath, "utf8")
            : undefined;
        const label = show(outPath);

        if (flags.check) {
            if (existing === formatted) {
                io.stdout(`pureform: ${label} is up to date`);
                return 0;
            }
            io.stderr(
                `pureform: ${label} is ${existing === undefined ? "missing" : "out of date"}. Run \`pureform scan\` to update it.`,
            );
            return 1;
        }

        if (existing === formatted) {
            io.stdout(`pureform: ${label} is up to date`);
            return 0;
        }

        mkdirSync(dirname(outPath), { recursive: true });
        writeFileSync(outPath, formatted, "utf8");
        const exportCount = Object.keys(result.manifest.exports).length;
        io.stdout(
            `pureform: wrote ${label} (${exportCount} ${exportCount === 1 ? "export" : "exports"})`,
        );
        return 0;
    } catch (error) {
        io.stderr(
            error instanceof CliError
                ? error.message
                : `pureform: scan failed: ${error instanceof Error ? error.message : String(error)}`,
        );
        return 1;
    }
};
