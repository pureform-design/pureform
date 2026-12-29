// Library scanner bundler plugin (`pureformScanner`): scans a component library's source entries
// during build and emits `pureform.usage.json` so consumer apps can keep `prune: true`.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, normalize, resolve } from "node:path";

import {
    formatUsageManifest,
    USAGE_MANIFEST_FILENAME,
} from "@pureform/generate";
import { createUnplugin } from "unplugin";
import type { UnpluginFactory } from "unplugin";

import { derivePackageEntries, scanPackageUsage } from "./prune/package-scan";
import type { PackageScanOptions } from "./prune/package-scan";

export interface PureformScannerOptions extends Omit<
    PackageScanOptions,
    "root"
> {
    /** Library package root. Default: the bundler's root (Vite's `root`) or `process.cwd()`. */
    readonly root?: string;
    /** Output path for the emitted manifest. A relative path without `..` (default
     *  `"pureform.usage.json"`) is emitted as a bundle asset inside the build `outDir`; an
     *  absolute path or a path traversing outside `outDir` is written directly to disk relative
     *  to `root`. */
    readonly usageOutputPath?: string;
}

export const scannerUnpluginFactory: UnpluginFactory<
    PureformScannerOptions | undefined,
    false
> = (rawOptions) => {
    const options = rawOptions ?? {};
    let root = resolve(options.root ?? process.cwd());
    let libEntry: unknown;
    let serving = false;
    let warn = (text: string) => console.warn(text);

    const emitManifest = (context: {
        emitFile: (file: {
            type: "asset";
            fileName: string;
            source: string;
        }) => void;
    }) => {
        if (serving) return;
        const entries = options.entries ?? derivePackageEntries(root, libEntry);
        const result = scanPackageUsage({
            ...options,
            root,
            entries,
        });
        for (const line of result.warnings) warn(line);
        const source = formatUsageManifest(result.manifest);
        const outputPath = options.usageOutputPath ?? USAGE_MANIFEST_FILENAME;
        const normalized = normalize(outputPath);

        if (
            isAbsolute(outputPath) ||
            normalized === ".." ||
            normalized.startsWith("../") ||
            normalized.startsWith("..\\")
        ) {
            const target = resolve(root, outputPath);
            mkdirSync(dirname(target), { recursive: true });
            writeFileSync(target, source, "utf8");
            return;
        }
        context.emitFile({
            type: "asset",
            fileName: normalized.replace(/^\.\//, ""),
            source,
        });
    };

    return {
        name: "pureform-scanner",

        vite: {
            apply: "build",
            configResolved(config) {
                serving = config.command === "serve";
                root = resolve(options.root ?? config.root ?? process.cwd());
                libEntry =
                    typeof config.build.lib === "object"
                        ? config.build.lib.entry
                        : undefined;
                warn = (text) => config.logger.warn(text);
            },
            generateBundle() {
                emitManifest(this);
            },
        },

        rollup: {
            generateBundle() {
                emitManifest(this);
            },
        },

        rolldown: {
            generateBundle() {
                emitManifest(this);
            },
        },
    };
};

/** The library usage scanner plugin for every bundler unplugin supports:
 *  `pureformScanner.vite(options)`, `.rollup(options)`, `.rolldown(options)`, … */
export const pureformScanner = /* #__PURE__ */ createUnplugin(
    scannerUnpluginFactory,
);
