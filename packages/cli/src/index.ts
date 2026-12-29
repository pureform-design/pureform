// The `pureform` command (its bin is `src/cli/index.ts`), and its parts for tools that run it
// in-process.

export { CliError } from "./errors";
export { describeError, runGenerate } from "./generate";
export type { CliIO } from "./generate";
export { gitignoreHint } from "./gitignore";
export {
    findCodegenFile,
    CODEGEN_FILES,
    loadCodegenOptions,
    resolveCodegenOptions,
    TARGETS,
} from "./codegen-file";
export type {
    GenerateFlags,
    CodegenFileOptions,
    ResolvedCodegenOptions,
} from "./codegen-file";
export { VERSION } from "./package-version";
export {
    createProgram,
    GENERATE_USAGE,
    main,
    parseGenerateFlags,
    parseScanFlags,
    SCAN_USAGE,
    USAGE,
} from "./program";
export { runScan } from "./scan";
export type { ScanFlags } from "./scan";
