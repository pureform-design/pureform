import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { isGenerateError } from "@pureform/generate";
import { describe, expect, it } from "vitest";

import {
    configSource,
    eventually,
    fakeAdapter,
    outputFile,
    tempApp,
    writeTree,
} from "./__fixtures__/app";
import { withPureform } from "./metro";
import type { MetroResolutionContext } from "./metro";
import { REGISTRY_ID } from "./options";

const rejection = async (promise: Promise<unknown>) => {
    try {
        await promise;
    } catch (error) {
        return error;
    }
    throw new Error("expected a rejection");
};

// A resolution context whose own resolver answers with the module's name.
const context = (root: string): MetroResolutionContext => ({
    originModulePath: join(root, "App.tsx"),
    resolveRequest: (_, moduleName) => ({ type: "context", moduleName }),
});

describe("withPureform", () => {
    it("generates before Metro starts, and resolves the registry to the index", async () => {
        const root = tempApp("chip");
        const config = await withPureform(
            { projectRoot: root, transformer: { keep: true } },
            { target: fakeAdapter(), watch: false },
        );
        expect(config.transformer).toEqual({ keep: true });
        expect(outputFile(root, "fake/full/web/chip.ts")).toContain('"chip"');
        const resolve = config.resolver!.resolveRequest!;
        expect(resolve(context(root), REGISTRY_ID, "ios")).toEqual({
            type: "sourceFile",
            filePath: join(root, ".pureform/fake/full/index.ts"),
        });
        expect(resolve(context(root), "react", "ios")).toEqual({
            type: "context",
            moduleName: "react",
        });

        rmSync(join(root, ".pureform"), { recursive: true });
        let error: unknown;
        try {
            resolve(context(root), REGISTRY_ID, "ios");
        } catch (thrown) {
            error = thrown;
        }
        expect(isGenerateError(error, "missing-output")).toBe(true);
        expect((error as Error).message).toContain(
            "the generated registry in .pureform/ is missing (imported from App.tsx)",
        );
    });

    it("goes through the config's own resolveRequest for other modules", async () => {
        const root = tempApp("chip");
        const config = await withPureform(
            {
                projectRoot: root,
                resolver: {
                    sourceExts: ["ts"],
                    resolveRequest: (_, moduleName) => ({
                        type: "own",
                        moduleName,
                    }),
                },
            },
            { target: fakeAdapter(), watch: false },
        );
        expect(config.resolver?.["sourceExts"]).toEqual(["ts"]);
        expect(
            config.resolver!.resolveRequest!(context(root), "react", null),
        ).toEqual({ type: "own", moduleName: "react" });
    });

    it("fails when the first generation does", async () => {
        const root = tempApp("chip");
        writeTree(root, { "pureform.config.ts": "export default 1;\n" });
        for (const watch of [false, true]) {
            const error = await rejection(
                withPureform(
                    { projectRoot: root },
                    { target: fakeAdapter(), watch },
                ),
            );
            expect(isGenerateError(error, "config-export")).toBe(true);
        }
    });

    // oxlint-disable-next-line vitest/expect-expect -- `eventually` is the assertion: it throws when the regenerated file never appears
    it("generates again when the config changes", async () => {
        const root = tempApp("chip");
        await withPureform({ projectRoot: root }, { target: fakeAdapter() });
        writeFileSync(
            join(root, "pureform.config.ts"),
            configSource("chip", "badge"),
        );
        await eventually(() =>
            existsSync(join(root, ".pureform/fake/full/web/badge.ts")),
        );
    });
});

describe("withPureform with several targets", () => {
    it("resolves the registry and .pureform/'s entries to the native target", async () => {
        const root = tempApp("chip");
        const config = await withPureform(
            { projectRoot: root },
            {
                targets: {
                    web: { target: fakeAdapter() },
                    native: { target: fakeAdapter("native") },
                },
                watch: false,
            },
        );
        const resolve = config.resolver!.resolveRequest!;
        expect(resolve(context(root), REGISTRY_ID, "ios")).toEqual({
            type: "sourceFile",
            filePath: join(root, ".pureform/native/full/index.ts"),
        });
        const entry: MetroResolutionContext = {
            originModulePath: join(root, "App.tsx"),
            resolveRequest: () => ({
                type: "sourceFile",
                filePath: join(root, ".pureform/index.ts"),
            }),
        };
        expect(resolve(entry, "./.pureform", "ios")).toEqual({
            type: "sourceFile",
            filePath: join(root, ".pureform/native/full/index.ts"),
        });
    });

    it("resolves to the pruned output with prune", async () => {
        const root = tempApp("chip", "divider");
        writeTree(root, {
            "main.ts": `import { registry } from "virtual:pureform/registry";\nexport const names = registry.names;\nexport const classes = [];\nexport const themes = [];\n`,
            "src/ui.tsx": `import { Chip } from "@pureform/solid-web/chip";\nexport const ui = <Chip variant="assist" />;\n`,
        });
        const config = await withPureform(
            { projectRoot: root },
            { target: fakeAdapter("native"), watch: false, prune: true },
        );
        expect(
            config.resolver!.resolveRequest!(context(root), REGISTRY_ID, "ios"),
        ).toEqual({
            type: "sourceFile",
            filePath: join(root, ".pureform/fake/pruned/index.ts"),
        });
        expect(outputFile(root, "fake/pruned/index.ts")).not.toContain(
            '"divider"',
        );
    });

    it("prunes conditional built-in and per-symbol library entries in React Native with prune: true", async () => {
        const root = tempApp(
            "dataTable",
            "checkbox",
            "ripple",
            "card",
            "dialog",
        );
        writeTree(root, {
            "parts.ts": `const part = (name: string) => ({ kind: "component", name, recipe: { base: {} } });\nexport const parts = { dataTable: part("dataTable"), checkbox: part("checkbox"), ripple: part("ripple"), card: part("card"), dialog: part("dialog") };\n`,
            "main.ts": `import { registry } from "virtual:pureform/registry";\nexport const names = registry.names;\nexport const classes = [];\nexport const themes = [];\n`,
            "node_modules/@example/rn-ui/package.json": JSON.stringify({
                name: "@example/rn-ui",
                type: "module",
                exports: {
                    ".": "./dist/index.js",
                    "./pureform.usage.json": "./dist/pureform.usage.json",
                },
            }),
            "node_modules/@example/rn-ui/dist/pureform.usage.json":
                JSON.stringify({
                    schemaVersion: 1,
                    exports: {
                        ".": {
                            components: ["card", "dialog", "ripple"],
                            symbols: {
                                SheetCard: {
                                    always: { components: ["card", "ripple"] },
                                    when: [
                                        {
                                            when: {
                                                kind: "truthy",
                                                prop: "confirm",
                                            },
                                            use: { components: ["dialog"] },
                                        },
                                    ],
                                    full: {
                                        components: [
                                            "card",
                                            "dialog",
                                            "ripple",
                                        ],
                                    },
                                },
                            },
                        },
                    },
                }),
            "src/ui.tsx": `
                import { Table } from "@pureform/react-native/table";
                import { SheetCard } from "@example/rn-ui";
                export const Screen = () => (
                    <>
                        <Table columns={[]} data={[]} />
                        <SheetCard />
                    </>
                );
            `,
        });
        await withPureform(
            { projectRoot: root },
            { target: fakeAdapter("native"), watch: false, prune: true },
        );
        const index = outputFile(root, "fake/pruned/index.ts");
        expect(index).toContain('"dataTable"');
        expect(index).toContain('"card"');
        expect(index).not.toContain('"checkbox"');
        expect(index).not.toContain('"dialog"');
    });
});
