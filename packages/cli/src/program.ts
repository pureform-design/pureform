// The `pureform` command line: commands and flags, built with `commander` and
// `@commander-js/extra-typings`. Generation itself is @pureform/generate's, and library
// scanning is @pureform/bundler's.

import { Command, CommanderError } from "@commander-js/extra-typings";

import { TARGETS } from "./codegen-file";
import type { GenerateFlags } from "./codegen-file";
import { CliError } from "./errors";
import { runGenerate } from "./generate";
import type { CliIO } from "./generate";
import { VERSION } from "./package-version";
import { runScan } from "./scan";
import type { ScanFlags } from "./scan";

const defaultIO = (): CliIO => ({
    cwd: process.cwd(),
    stdout: (text) => process.stdout.write(`${text}\n`),
    stderr: (text) => process.stderr.write(`${text}\n`),
});

const collect = (value: string, previous: string[] = []): string[] => [
    ...previous,
    value,
];

const trimTrailingNewline = (text: string): string =>
    text.endsWith("\n") ? text.slice(0, -1) : text;

const GENERATE_VALUE_OPTIONS = new Set([
    "--root",
    "--config",
    "--codegen",
    "--target",
    "--options",
    "--components",
    "--lazy",
    "--out-dir",
]);

const SCAN_VALUE_OPTIONS = new Set([
    "--root",
    "--entry",
    "--out",
    "--keep",
    "--exclude",
    "--keep-tokens",
    "--vars",
]);

const assertNoMissingOptionOperand = (
    args: readonly string[],
    valueOptions: ReadonlySet<string>,
    subcommand: string,
): void => {
    for (let i = 0; i < args.length; i++) {
        const arg = args[i]!;
        if (arg === "--") break;
        if (!valueOptions.has(arg)) continue;
        const next = args[i + 1];
        if (next !== undefined && next.startsWith("-") && next !== "-") {
            throw new CliError(
                `pureform: option '${arg}' argument missing.\nRun \`pureform ${subcommand} --help\` for the options.`,
            );
        }
        i++;
    }
};

const buildGenerateCommand = () =>
    new Command("generate")
        .description(
            "Write the generated registry to .pureform/ from pureform.config.ts, without a bundler.",
        )
        .allowExcessArguments(false)
        .option(
            "--check",
            "Compare .pureform/ with what would be written, write nothing, and exit 1 when it differs.",
        )
        .option("--no-check", "Write .pureform/ instead of checking (default).")
        .option(
            "--watch",
            "Generate again whenever the config or a file it imports changes.",
        )
        .option("--no-watch", "Generate once without watching (default).")
        .option(
            "--prune",
            "Also write each target's pruned output (.pureform/<target>/pruned/), from a scan of the app's source.",
        )
        .option("--no-prune", "Do not write pruned output (default).")
        .option("--root <dir>", "The app's root (default: working directory).")
        .option(
            "--config <file>",
            "The config, relative to the root (default: the first pureform.config.{ts,mts,cts,js,mjs,cjs}).",
        )
        .option(
            "--codegen <file>",
            "The module exporting the options as `codegen` or by default.",
        )
        .option(
            "--target <target>",
            `The adapter to generate with: ${TARGETS.join(", ")}. Replaces the codegen file's targets.`,
        )
        .option(
            "--options <json>",
            "The adapter's options as a JSON object, over the codegen file's.",
        )
        .option(
            "--components <names>",
            "The components to generate, comma-separated (default: all).",
        )
        .option(
            "--lazy <names>",
            "The components whose registry entries load on demand.",
        )
        .option(
            "--out-dir <dir>",
            "The folder to write, relative to the root (default: .pureform).",
        )
        .option(
            "--version-check",
            "Check that installed pureform packages share a version.",
        )
        .option(
            "--no-version-check",
            "Skip checking that the installed pureform packages share a version.",
        );

const buildScanCommand = () =>
    new Command("scan")
        .description(
            "Scan a library package's exports and write pureform.usage.json so consumer apps can keep pruning enabled.",
        )
        .allowExcessArguments(false)
        .option(
            "--root <dir>",
            "Package root directory (default: working directory).",
        )
        .option(
            "--entry <subpath=file>",
            "Entry point to scan (repeatable; defaults to package.json#exports or src/index.*).",
            collect,
        )
        .option(
            "--out <file>",
            "Output file path relative to --root (default: dist/pureform.usage.json).",
        )
        .option(
            "--keep <names>",
            "Extra component names to include (comma-separated or repeatable).",
            collect,
        )
        .option(
            "--exclude <paths>",
            "Source files or directories to skip (comma-separated or repeatable).",
            collect,
        )
        .option(
            "--keep-tokens <paths>",
            "Extra token paths to preserve (comma-separated or repeatable).",
            collect,
        )
        .option(
            "--vars <names>",
            "Extra CSS custom property names (comma-separated or repeatable).",
            collect,
        )
        .option(
            "--tokens",
            "Scan for CSS token variables and theme reads (default).",
        )
        .option(
            "--no-tokens",
            "Skip scanning for CSS token variables and theme reads.",
        )
        .option("--strict", "Fail on dynamic component usage (default).")
        .option(
            "--no-strict",
            "Warn instead of failing on dynamic component usage.",
        )
        .option(
            "--check",
            "Compare the existing manifest with what would be written, write nothing, and exit 1 when it differs.",
        )
        .option(
            "--no-check",
            "Write the manifest instead of checking (default).",
        );

type GenerateCommand = ReturnType<typeof buildGenerateCommand>;
type ScanCommand = ReturnType<typeof buildScanCommand>;

const extractGenerateFlags = (cmd: GenerateCommand): GenerateFlags => {
    const opts = cmd.opts();
    if (
        opts.target !== undefined &&
        !(TARGETS as readonly string[]).includes(opts.target)
    ) {
        throw new CliError(
            `pureform: --target ${opts.target} isn't a target. Use one of ${TARGETS.join(", ")}.`,
        );
    }
    const checkFromCli = cmd.getOptionValueSource("check") === "cli";
    const watchFromCli = cmd.getOptionValueSource("watch") === "cli";
    const pruneFromCli = cmd.getOptionValueSource("prune") === "cli";
    const versionCheckFromCli =
        cmd.getOptionValueSource("versionCheck") === "cli";
    if (watchFromCli && opts.watch && checkFromCli && opts.check) {
        throw new CliError("pureform: --watch and --check don't go together.");
    }
    return {
        ...(checkFromCli ? { check: opts.check } : {}),
        ...(watchFromCli ? { watch: opts.watch } : {}),
        ...(pruneFromCli ? { prune: opts.prune } : {}),
        ...(opts.root === undefined ? {} : { root: opts.root }),
        ...(opts.config === undefined ? {} : { config: opts.config }),
        ...(opts.codegen === undefined ? {} : { codegen: opts.codegen }),
        ...(opts.target === undefined
            ? {}
            : { target: opts.target as (typeof TARGETS)[number] }),
        ...(opts.options === undefined ? {} : { options: opts.options }),
        ...(opts.components === undefined
            ? {}
            : { components: opts.components }),
        ...(opts.lazy === undefined ? {} : { lazy: opts.lazy }),
        ...(opts.outDir === undefined ? {} : { outDir: opts.outDir }),
        ...(versionCheckFromCli ? { versionCheck: opts.versionCheck } : {}),
    };
};

const extractScanFlags = (cmd: ScanCommand): ScanFlags => {
    const opts = cmd.opts();
    const tokensFromCli = cmd.getOptionValueSource("tokens") === "cli";
    const strictFromCli = cmd.getOptionValueSource("strict") === "cli";
    const checkFromCli = cmd.getOptionValueSource("check") === "cli";
    return {
        ...(opts.root === undefined ? {} : { root: opts.root }),
        ...(opts.entry === undefined ? {} : { entry: opts.entry }),
        ...(opts.out === undefined ? {} : { out: opts.out }),
        ...(opts.keep === undefined ? {} : { keep: opts.keep }),
        ...(opts.exclude === undefined ? {} : { exclude: opts.exclude }),
        ...(opts.keepTokens === undefined
            ? {}
            : { keepTokens: opts.keepTokens }),
        ...(opts.vars === undefined ? {} : { vars: opts.vars }),
        ...(tokensFromCli ? { tokens: opts.tokens } : {}),
        ...(strictFromCli ? { strict: opts.strict } : {}),
        ...(checkFromCli ? { check: opts.check } : {}),
    };
};

/** Builds the `pureform` Commander program wired to `io` and optional exit-code sink. */
export const createProgram = (
    io: Partial<CliIO> = {},
    onExitCode?: (code: number) => void,
) => {
    const settled = { ...defaultIO(), ...io };
    const outputConfig = {
        writeOut: (str: string) => settled.stdout(trimTrailingNewline(str)),
        writeErr: (str: string) => settled.stderr(trimTrailingNewline(str)),
    };

    const program = new Command()
        .name("pureform")
        .version(VERSION, "-v, --version", "Show the version.")
        .description("Pureform codegen and library usage scanner CLI.")
        .exitOverride()
        .configureOutput(outputConfig)
        .showSuggestionAfterError(false);

    const generateCmd = buildGenerateCommand()
        .exitOverride()
        .configureOutput(outputConfig)
        .showSuggestionAfterError(false)
        .action(async (_opts, cmd) => {
            const flags = extractGenerateFlags(cmd);
            const code = await runGenerate(flags, settled);
            onExitCode?.(code);
        });

    const scanCmd = buildScanCommand()
        .exitOverride()
        .configureOutput(outputConfig)
        .showSuggestionAfterError(false)
        .action((_opts, cmd) => {
            const flags = extractScanFlags(cmd);
            const code = runScan(flags, settled);
            onExitCode?.(code);
        });

    program.addCommand(generateCmd);
    program.addCommand(scanCmd);
    return program;
};

const templateProgram = createProgram({
    stdout: () => {},
    stderr: () => {},
});

export const USAGE = trimTrailingNewline(templateProgram.helpInformation());
export const GENERATE_USAGE = trimTrailingNewline(
    templateProgram.commands
        .find((c) => c.name() === "generate")!
        .helpInformation(),
);
export const SCAN_USAGE = trimTrailingNewline(
    templateProgram.commands
        .find((c) => c.name() === "scan")!
        .helpInformation(),
);

const silentOutput = {
    writeOut: () => {},
    writeErr: () => {},
};

/** Parses `pureform generate`'s flags (the arguments after `generate`). */
export const parseGenerateFlags = (
    args: readonly string[],
): GenerateFlags & { readonly help?: boolean } => {
    assertNoMissingOptionOperand(args, GENERATE_VALUE_OPTIONS, "generate");
    const cmd = buildGenerateCommand()
        .exitOverride()
        .configureOutput(silentOutput)
        .showSuggestionAfterError(false);
    try {
        cmd.parse(args, { from: "user" });
    } catch (error) {
        if (error instanceof CommanderError) {
            if (error.code === "commander.helpDisplayed") {
                return { help: true };
            }
            throw new CliError(
                `pureform: ${error.message}\nRun \`pureform generate --help\` for the options.`,
                { cause: error },
            );
        }
        throw error;
    }
    return extractGenerateFlags(cmd);
};

/** Parses `pureform scan`'s flags (the arguments after `scan`). */
export const parseScanFlags = (
    args: readonly string[],
): ScanFlags & { readonly help?: boolean } => {
    assertNoMissingOptionOperand(args, SCAN_VALUE_OPTIONS, "scan");
    const cmd = buildScanCommand()
        .exitOverride()
        .configureOutput(silentOutput)
        .showSuggestionAfterError(false);
    try {
        cmd.parse(args, { from: "user" });
    } catch (error) {
        if (error instanceof CommanderError) {
            if (error.code === "commander.helpDisplayed") {
                return { help: true };
            }
            throw new CliError(
                `pureform: ${error.message}\nRun \`pureform scan --help\` for the options.`,
                { cause: error },
            );
        }
        throw error;
    }
    return extractScanFlags(cmd);
};

/** Runs the command line with these arguments (without `node` and the script). Resolves to the
 *  exit code: 0, 1 when the command fails, 2 when it's called wrong. */
export const main = async (
    args: readonly string[],
    io: Partial<CliIO> = {},
): Promise<number> => {
    const settled = { ...defaultIO(), ...io };
    if (args.length === 0) {
        settled.stderr(USAGE);
        return 2;
    }

    let exitCode = 0;
    const program = createProgram(settled, (code) => {
        exitCode = code;
    });

    try {
        if (args[0] === "generate") {
            assertNoMissingOptionOperand(
                args.slice(1),
                GENERATE_VALUE_OPTIONS,
                "generate",
            );
        } else if (args[0] === "scan") {
            assertNoMissingOptionOperand(
                args.slice(1),
                SCAN_VALUE_OPTIONS,
                "scan",
            );
        }
        await program.parseAsync(args, { from: "user" });
        return exitCode;
    } catch (error) {
        if (error instanceof CommanderError) {
            return error.exitCode === 0 ? 0 : 2;
        }
        if (error instanceof CliError) {
            settled.stderr(error.message);
            return 2;
        }
        settled.stderr(
            `pureform: ${error instanceof Error ? error.message : String(error)}`,
        );
        return 1;
    }
};
