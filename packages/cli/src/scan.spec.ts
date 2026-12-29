import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { parseUsageManifest } from "@pureform/generate";
import { afterEach, describe, expect, it } from "vitest";

import { main, SCAN_USAGE } from "./program";

const temps: string[] = [];

const makeDir = (files: Record<string, string>): string => {
    const dir = mkdtempSync(join(tmpdir(), "pureform-cli-scan-"));
    temps.push(dir);
    for (const [rel, body] of Object.entries(files)) {
        const path = join(dir, rel);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, body, "utf8");
    }
    return dir;
};

const runCli = async (args: readonly string[], cwd: string) => {
    const out: string[] = [];
    const err: string[] = [];
    const code = await main(args, {
        cwd,
        stdout: (line) => out.push(line),
        stderr: (line) => err.push(line),
    });
    return { code, out: out.join("\n"), err: err.join("\n") };
};

afterEach(() => {
    while (temps.length > 0) {
        const dir = temps.pop();
        if (dir) rmSync(dir, { recursive: true, force: true });
    }
});

describe("pureform scan", () => {
    it("prints help with --help", async () => {
        const root = makeDir({});
        const res = await runCli(["scan", "--help"], root);
        expect(res.code).toBe(0);
        expect(res.out).toBe(SCAN_USAGE);
    });

    it("writes pureform.usage.json and validates with --check", async () => {
        const root = makeDir({
            "src/index.tsx": `
                import { Button } from "@pureform/react-web/button";
                import { tokenVar } from "@pureform/styling-web/theme-vars";
                export const color = tokenVar("colors.primary");
                export const Demo = () => <Button variant="filled">Go</Button>;
            `,
            "src/docs.tsx": `
                import { Text } from "@pureform/react-web/text";
                export const Doc = () => <Text>Hello</Text>;
            `,
        });

        const checkMissing = await runCli(
            [
                "scan",
                "--entry",
                ".=src/index.tsx",
                "--entry",
                "./docs=src/docs.tsx",
                "--check",
            ],
            root,
        );
        expect(checkMissing.code).toBe(1);
        expect(checkMissing.err).toContain("missing");

        const writeRes = await runCli(
            [
                "scan",
                "--entry",
                ".=src/index.tsx",
                "--entry",
                "./docs=src/docs.tsx",
                "--keep",
                "doc-callout",
                "--keep-tokens",
                "colors.surface",
            ],
            root,
        );
        expect(writeRes.code).toBe(0);
        expect(writeRes.out).toContain("dist/pureform.usage.json");

        const manifest = parseUsageManifest(
            JSON.parse(
                readFileSync(join(root, "dist/pureform.usage.json"), "utf8"),
            ),
        );
        expect(manifest.exports["."]?.components).toEqual([
            "button",
            "doc-callout",
            "ripple",
        ]);
        expect(manifest.exports["."]?.tokens).toEqual({
            keepTokens: ["colors.primary", "colors.surface"],
        });
        expect(manifest.exports["./docs"]?.components).toEqual([
            "doc-callout",
            "text",
        ]);

        const checkOk = await runCli(
            [
                "scan",
                "--entry",
                ".=src/index.tsx",
                "--entry",
                "./docs=src/docs.tsx",
                "--keep",
                "doc-callout",
                "--keep-tokens",
                "colors.surface",
                "--check",
            ],
            root,
        );
        expect(checkOk.code).toBe(0);
        expect(checkOk.out).toContain("up to date");
    });

    it("exits 2 on unknown flags and exits 1 on malformed --entry", async () => {
        const root = makeDir({});
        const unknown = await runCli(["scan", "--bogus"], root);
        expect(unknown.code).toBe(2);

        const badEntry = await runCli(
            ["scan", "--entry", "src/a.ts", "--entry", "src/b.ts"],
            root,
        );
        expect(badEntry.code).toBe(1);
        expect(badEntry.err).toContain("<subpath>=<file>");

        const emptyEntry = await runCli(["scan", "--entry", ""], root);
        expect(emptyEntry.code).toBe(1);
        expect(emptyEntry.err).toContain("non-empty");
    });
});
