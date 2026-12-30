// Pruning as the plugin and the Metro wrapper run it: scan the app, apply the options, and say
// what was kept.

import { mergeUsage } from "@pureform/generate";
import type { GenerateResult, Usage, VariantUsage } from "@pureform/generate";

import type { PruneOptions } from "../options";
import { loadUsageInput } from "./manifest";
import { scanTokenUse, scanUsage } from "./scan";

export { scanUsage } from "./scan";
export type { ExternalImport, ScanOptions, ScanResult, TokenUse } from "./scan";
export { derivePackageEntries, scanPackageUsage } from "./package-scan";
export type { PackageScanOptions, PackageScanResult } from "./package-scan";
export type {
    GrammarBinding,
    GrammarSymbol,
    ScannerGrammarOptions,
    WrapperRule,
} from "./grammar";

/** What pruning found for a build. */
export interface Pruning {
    /** The usage to generate for, or `undefined` to keep everything. */
    readonly usage: Usage | undefined;
    /** Lines to print: why everything was kept, or non-fatal warnings. */
    readonly warnings: readonly string[];
}

const scanOptions = (options: PruneOptions) => ({
    ...(options.include && { include: options.include }),
    ...(options.exclude && { exclude: options.exclude }),
    ...(options.grammar && { grammar: options.grammar }),
});

/** Scans an app and applies the pruning options to what it found. */
export const findUsage = (
    root: string,
    outDir: string,
    options: PruneOptions,
): Pruning => {
    const extraWarnings: string[] = [];
    const extraUsages: Usage[] = [];
    const extraDefaults: (VariantUsage | "*")[] = [];
    const extraVars = new Set<string>();
    const extraKeepTokens = new Set<string>();
    let extraRuntimeTheme = false;
    let extraDynamic = false;

    for (const input of options.usage ?? []) {
        try {
            const loaded = loadUsageInput(input, root);
            extraUsages.push(loaded.usage);
            for (const d of loaded.defaults ?? []) extraDefaults.push(d);
            for (const warning of loaded.warnings ?? []) {
                extraWarnings.push(warning);
            }
            for (const v of loaded.tokens?.vars ?? []) extraVars.add(v);
            for (const k of loaded.tokens?.keepTokens ?? []) {
                extraKeepTokens.add(k);
            }
            if (loaded.tokens?.runtimeTheme) extraRuntimeTheme = true;
            if (loaded.tokens?.dynamic) extraDynamic = true;
        } catch (error) {
            return {
                usage: undefined,
                warnings: [
                    ...extraWarnings,
                    `pureform: pruning kept every component and variant, since loading \`prune.usage\` failed: ${error instanceof Error ? error.message : String(error)}`,
                ],
            };
        }
    }

    let scanned;
    try {
        scanned = scanUsage({
            root,
            outDir,
            ...scanOptions(options),
            ...(extraUsages.length > 0 && { extraUsages }),
            ...(extraDefaults.length > 0 && { extraDefaults }),
        });
    } catch (error) {
        return {
            usage: undefined,
            warnings: [
                `pureform: pruning kept every component and variant, since scanning the app failed: ${error instanceof Error ? error.message : String(error)}`,
            ],
        };
    }
    if (!scanned.usage) {
        return {
            usage: undefined,
            warnings: [
                `pureform: pruning kept every component and variant, since ${scanned.warnings.join("; ")}. Pass the components to keep in the plugin's \`prune.keep\` and fix these, or set \`prune: false\`.`,
            ],
        };
    }

    const warnings: string[] = [...scanned.warnings, ...extraWarnings];
    for (const v of scanned.manifestTokens?.vars ?? []) extraVars.add(v);
    for (const k of scanned.manifestTokens?.keepTokens ?? []) {
        extraKeepTokens.add(k);
    }
    if (scanned.manifestTokens?.runtimeTheme) extraRuntimeTheme = true;
    if (scanned.manifestTokens?.dynamic) extraDynamic = true;

    const keep = options.keep ?? [];
    let merged: Usage;
    try {
        merged = mergeUsage(
            scanned.usage,
            ...extraUsages,
            ...(keep.length > 0 ? [{ components: keep }] : []),
        );
    } catch (error) {
        return {
            usage: undefined,
            warnings: [
                ...warnings,
                `pureform: pruning kept every component and variant, since merging \`prune.usage\` failed: ${error instanceof Error ? error.message : String(error)}`,
            ],
        };
    }

    let tokens: Pick<Usage, "pruneTokens" | "keepTokens" | "appVars"> = {};
    if (options.tokens === "safe") {
        const use = scanTokenUse(
            { root, outDir, ...scanOptions(options) },
            scanned.files,
        );
        if (use.runtimeTheme || extraRuntimeTheme) {
            warnings.push(
                "pureform: token pruning is off, since the app uses runtime-theme, whose tokens a build can't see.",
            );
        } else if (use.unreadable) {
            warnings.push(
                `pureform: token pruning is off, since ${use.unreadable} couldn't be read.`,
            );
        } else if (use.dynamic || extraDynamic) {
            warnings.push(
                "pureform: token pruning is off, since the app reads custom properties by names it builds at runtime, which the scan can't identify.",
            );
        } else {
            const appVars = [
                ...new Set([
                    ...use.vars,
                    ...extraVars,
                    ...(merged.appVars ?? []),
                ]),
            ].sort();
            const keepTokens = [
                ...new Set([
                    ...(options.keepTokens ?? []),
                    ...extraKeepTokens,
                    ...(merged.keepTokens ?? []),
                ]),
            ].sort();
            tokens = {
                pruneTokens: true,
                appVars,
                ...(keepTokens.length > 0 && { keepTokens }),
            };
        }
    }
    return {
        usage: {
            components: merged.components,
            variants: options.variants === false ? {} : (merged.variants ?? {}),
            ...(options.themes && { themes: options.themes }),
            ...tokens,
        },
        warnings,
    };
};

// What token pruning dropped, as a clause to append, or nothing when it dropped none.
const dropped = ({ tokenPruning }: GenerateResult): string => {
    if (!tokenPruning) return "";
    const { tokens, themes } = tokenPruning;
    const parts = [
        ...(tokens.kept < tokens.total
            ? [`${tokens.kept} of ${tokens.total} tokens`]
            : []),
        ...(themes.kept < themes.total
            ? [`${themes.kept} of ${themes.total} themes`]
            : []),
    ];
    return parts.length > 0 ? `; kept ${parts.join(", ")}` : "";
};

/** One line saying what a pruned build kept. */
export const describePruning = (result: GenerateResult): string => {
    const names = result.components;
    const shown =
        names.length <= 8
            ? names.join(", ")
            : `${names.slice(0, 8).join(", ")}, …`;
    return `pureform: pruned the generated registry to the ${names.length} component${names.length === 1 ? "" : "s"} the app uses${names.length > 0 ? ` (${shown})` : ""}, and the variant values it selects${dropped(result)}`;
};
