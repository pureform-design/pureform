import { describe, expect, it } from "vitest";

import { run, tempApp } from "./__fixtures__/app";
import { VERSION } from "./package-version";
import {
    GENERATE_USAGE,
    parseGenerateFlags,
    parseScanFlags,
    USAGE,
} from "./program";

describe("parseGenerateFlags", () => {
    it("reads every flag", () => {
        expect(
            parseGenerateFlags([
                "--check",
                "--root",
                "app",
                "--config",
                "my.config.ts",
                "--codegen",
                "codegen.ts",
                "--target",
                "css",
                "--options",
                "{}",
                "--components",
                "button,chip",
                "--lazy",
                "chip",
                "--out-dir",
                "out",
                "--no-version-check",
            ]),
        ).toEqual({
            check: true,
            root: "app",
            config: "my.config.ts",
            codegen: "codegen.ts",
            target: "css",
            options: "{}",
            components: "button,chip",
            lazy: "chip",
            outDir: "out",
            versionCheck: false,
        });
        expect(parseGenerateFlags([])).toEqual({});
    });

    it("rejects unknown flags, unknown targets, and --watch with --check", () => {
        expect(() => parseGenerateFlags(["--nope"])).toThrow(
            /unknown option '--nope'/i,
        );
        expect(() => parseGenerateFlags(["--target", "vue"])).toThrow(
            "pureform: --target vue isn't a target. Use one of panda, css, tailwind, native.",
        );
        expect(() => parseGenerateFlags(["--watch", "--check"])).toThrow(
            "don't go together",
        );
        expect(() => parseGenerateFlags(["extra"])).toThrow(
            /too many arguments/i,
        );
    });
});

describe("main", () => {
    it("prints the usage, the version, and each command's help", async () => {
        const root = tempApp();
        expect(await run(root, [])).toEqual({
            code: 2,
            stdout: "",
            stderr: USAGE,
        });
        expect(await run(root, ["--help"])).toEqual({
            code: 0,
            stdout: USAGE,
            stderr: "",
        });
        expect(await run(root, ["--version"])).toEqual({
            code: 0,
            stdout: VERSION,
            stderr: "",
        });
        expect(await run(root, ["generate", "--help"])).toEqual({
            code: 0,
            stdout: GENERATE_USAGE,
            stderr: "",
        });
        expect(await run(root, ["help"])).toEqual({
            code: 0,
            stdout: USAGE,
            stderr: "",
        });
        expect(await run(root, ["help", "generate"])).toEqual({
            code: 0,
            stdout: GENERATE_USAGE,
            stderr: "",
        });
        expect((await run(root, ["help", "bogus"])).code).toBe(2);
    });

    it("exits 2 on a wrong call", async () => {
        const root = tempApp();
        const unknown = await run(root, ["build"]);
        expect(unknown.code).toBe(2);
        expect(unknown.stderr).toContain("unknown command 'build'");
        const flag = await run(root, ["generate", "--target"]);
        expect(flag.code).toBe(2);
        expect(flag.stderr).toContain("argument missing");
    });

    it("supports negated boolean flags with last-option-wins and rejects missing option operands before flags", async () => {
        expect(
            parseGenerateFlags(["--no-check", "--no-watch", "--no-prune"]),
        ).toEqual({
            check: false,
            watch: false,
            prune: false,
        });
        expect(parseGenerateFlags(["--check", "--no-check"])).toEqual({
            check: false,
        });
        expect(parseGenerateFlags(["--no-check", "--check"])).toEqual({
            check: true,
        });
        expect(parseScanFlags(["--no-check"])).toEqual({ check: false });
        expect(parseScanFlags(["--check", "--no-check"])).toEqual({
            check: false,
        });

        expect(() => parseScanFlags(["--out", "--check"])).toThrow(
            /argument missing/,
        );
        expect(parseScanFlags(["--out=--check"])).toEqual({ out: "--check" });

        const root = tempApp();
        const missing = await run(root, ["scan", "--out", "--check"]);
        expect(missing.code).toBe(2);
        expect(missing.stderr).toContain("argument missing");
    });
});
