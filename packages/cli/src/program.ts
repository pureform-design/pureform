// The `pureform` command line: commands and flags, parsed with Node's `parseArgs`. Generation
// itself is @pureform/generate's, the same step the bundler plugin runs.

import { parseArgs } from "node:util";

import { TARGETS } from "./codegen-file";
import type { GenerateFlags } from "./codegen-file";
import { CliError } from "./errors";
import { runGenerate } from "./generate";
import type { CliIO } from "./generate";
import { VERSION } from "./package-version";
import { runScan } from "./scan";
import type { ScanFlags } from "./scan";

export const USAGE = `Usage: pureform <command> [options]

Commands:
  generate    Write the generated registry to .pureform/ (the style registry's modules
              and declarations) from pureform.config.ts, without a bundler.
  scan        Scan a library package's exports and write pureform.usage.json so consumer
              apps can keep pruning enabled.

Options:
  -h, --help     Show this help, or a command's with \`pureform <command> --help\`.
  -v, --version  Show the version.`;

export const GENERATE_USAGE = `Usage: pureform generate [options]

Writes the generated registry to .pureform/ from pureform.config.ts with each target's
adapter, as the bundler plugin does when dev or build starts: every target's full output
in .pureform/<target>/full/, and the entries and declarations at the top. The options come
from the codegen file's \`codegen\` export (pureform.codegen.ts), with these flags over them.

Options:
  --check              Compare .pureform/ with what would be written, write nothing,
                       and exit 1 when it differs (for a committed registry in CI).
  --watch              Generate again whenever the config or a file it imports changes.
  --prune              Also write each target's pruned output (.pureform/<target>/pruned/),
                       from a scan of the app's source, as a build does.
  --root <dir>         The app's root (default: the working directory).
  --config <file>      The config, relative to the root
                       (default: the first pureform.config.{ts,mts,cts,js,mjs,cjs}).
  --codegen <file>     The module exporting the options as \`codegen\` or by default
                       (default: the first pureform.codegen.{ts,mts,cts,js,mjs,cjs} in the root).
  --target <target>    The adapter to generate with: ${TARGETS.join(", ")}.
                       Replaces the codegen file's \`targets\` with this one.
  --options <json>     The adapter's options as a JSON object, over the codegen file's.
  --components <names> The components to generate, comma-separated (default: all).
  --lazy <names>       The components whose registry entries load on demand.
  --out-dir <dir>      The folder to write, relative to the root (default: .pureform).
  --no-version-check     Skip checking that the installed pureform packages share a version.
  -h, --help           Show this help.`;

export const SCAN_USAGE = `Usage: pureform scan [options]

Scans a component library's source entry points and writes pureform.usage.json so
consumer apps can keep \`prune: true\` enabled.

Options:
  --root <dir>           Package root directory (default: the working directory).
  --entry <subpath=file> Entry point to scan (repeatable; defaults to package.json#exports
                         mapped to src/, or src/index.{ts,tsx,js,jsx}).
  --out <file>           Output file path relative to --root
                         (default: dist/pureform.usage.json).
  --keep <names>         Extra component names to include (comma-separated or repeatable).
  --exclude <paths>      Source files or directories to skip (comma-separated or repeatable).
  --keep-tokens <paths>  Extra token paths to preserve (comma-separated or repeatable).
  --vars <names>         Extra CSS custom property names (comma-separated or repeatable).
  --no-tokens            Skip scanning for CSS token variables and theme reads.
  --no-strict            Warn instead of failing on dynamic component usage.
  --check                Compare the existing manifest with what would be written, write
                         nothing, and exit 1 when it differs.
  -h, --help             Show this help.`;

const defaultIO = (): CliIO => ({
    cwd: process.cwd(),
    stdout: (text) => process.stdout.write(`${text}\n`),
    stderr: (text) => process.stderr.write(`${text}\n`),
});

/** Parses `pureform generate`'s flags (the arguments after `generate`). */
export const parseGenerateFlags = (
    args: readonly string[],
): GenerateFlags & { readonly help?: boolean } => {
    let parsed;
    try {
        parsed = parseArgs({
            args: [...args],
            strict: true,
            allowPositionals: false,
            allowNegative: true,
            options: {
                check: { type: "boolean" },
                watch: { type: "boolean" },
                prune: { type: "boolean" },
                root: { type: "string" },
                config: { type: "string" },
                codegen: { type: "string" },
                target: { type: "string" },
                options: { type: "string" },
                components: { type: "string" },
                lazy: { type: "string" },
                "out-dir": { type: "string" },
                "version-check": { type: "boolean" },
                help: { type: "boolean", short: "h" },
            },
        });
    } catch (error) {
        throw new CliError(
            `pureform: ${error instanceof Error ? error.message : String(error)}\nRun \`pureform generate --help\` for the options.`,
        );
    }
    const {
        "out-dir": outDir,
        "version-check": versionCheck,
        target,
        ...rest
    } = parsed.values;
    if (
        target !== undefined &&
        !(TARGETS as readonly string[]).includes(target)
    ) {
        throw new CliError(
            `pureform: --target ${target} isn't a target. Use one of ${TARGETS.join(", ")}.`,
        );
    }
    if (rest.watch && rest.check) {
        throw new CliError("pureform: --watch and --check don't go together.");
    }
    return {
        ...rest,
        ...(outDir === undefined ? {} : { outDir }),
        ...(versionCheck === undefined ? {} : { versionCheck: versionCheck }),
        ...(target === undefined
            ? {}
            : { target: target as (typeof TARGETS)[number] }),
    };
};

/** Parses `pureform scan`'s flags (the arguments after `scan`). */
export const parseScanFlags = (
    args: readonly string[],
): ScanFlags & { readonly help?: boolean } => {
    let parsed;
    try {
        parsed = parseArgs({
            args: [...args],
            strict: true,
            allowPositionals: false,
            allowNegative: true,
            options: {
                root: { type: "string" },
                entry: { type: "string", multiple: true },
                out: { type: "string" },
                keep: { type: "string", multiple: true },
                exclude: { type: "string", multiple: true },
                "keep-tokens": { type: "string", multiple: true },
                vars: { type: "string", multiple: true },
                tokens: { type: "boolean" },
                strict: { type: "boolean" },
                check: { type: "boolean" },
                help: { type: "boolean", short: "h" },
            },
        });
    } catch (error) {
        throw new CliError(
            `pureform: ${error instanceof Error ? error.message : String(error)}\nRun \`pureform scan --help\` for the options.`,
        );
    }
    const { "keep-tokens": keepTokens, ...rest } = parsed.values;
    return {
        ...rest,
        ...(keepTokens === undefined ? {} : { keepTokens }),
    };
};

/** Runs the command line with these arguments (without `node` and the script). Resolves to the
 *  exit code: 0, 1 when the command fails, 2 when it's called wrong. */
export const main = async (
    args: readonly string[],
    io: Partial<CliIO> = {},
): Promise<number> => {
    const settled = { ...defaultIO(), ...io };
    const [command, ...rest] = args;

    if (command === undefined || command === "--help" || command === "-h") {
        (command === undefined ? settled.stderr : settled.stdout)(USAGE);
        return command === undefined ? 2 : 0;
    }
    if (command === "--version" || command === "-v") {
        settled.stdout(VERSION);
        return 0;
    }
    if (command === "scan") {
        let scanFlags: ReturnType<typeof parseScanFlags>;
        try {
            scanFlags = parseScanFlags(rest);
        } catch (error) {
            settled.stderr(
                error instanceof Error ? error.message : String(error),
            );
            return 2;
        }
        if (scanFlags.help) {
            settled.stdout(SCAN_USAGE);
            return 0;
        }
        return runScan(scanFlags, settled);
    }
    if (command !== "generate") {
        settled.stderr(
            `pureform: unknown command ${command}. Run \`pureform --help\` for the commands.`,
        );
        return 2;
    }

    let flags: ReturnType<typeof parseGenerateFlags>;
    try {
        flags = parseGenerateFlags(rest);
    } catch (error) {
        settled.stderr(error instanceof Error ? error.message : String(error));
        return 2;
    }
    if (flags.help) {
        settled.stdout(GENERATE_USAGE);
        return 0;
    }
    return runGenerate(flags, settled);
};
