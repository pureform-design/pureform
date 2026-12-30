// The pureform bundler plugin over `@pureform/generate`. Each bundler has its own subpath
// (`@pureform/bundler/vite`, `/rollup`, `/rolldown`, `/esbuild`, `/metro`); this entry has the
// unplugin instance and what they share.

export {
    describeResult,
    generateOptions,
    pruneOptions,
    REGISTRY_ID,
} from "./options";
export type { PruneOptions, PureformPluginOptions } from "./options";
export {
    describePruning,
    derivePackageEntries,
    findUsage,
    scanPackageUsage,
    scanUsage,
} from "./prune";
export type {
    ExternalImport,
    GrammarBinding,
    GrammarSymbol,
    PackageScanOptions,
    PackageScanResult,
    Pruning,
    ScannerGrammarOptions,
    ScanOptions,
    ScanResult,
    TokenUse,
    WrapperRule,
} from "./prune";
export { pureform, unpluginFactory } from "./plugin";
export { pureformScanner, scannerUnpluginFactory } from "./scanner";
export type { PureformScannerOptions } from "./scanner";
