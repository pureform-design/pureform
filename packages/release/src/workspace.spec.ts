import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, test } from "vitest";

import { CORE_PACKAGE } from "./cog";
import {
    checkRepository,
    findRoot,
    readHatsuGroups,
    readWorkspace,
    releasePaths,
    setVersion,
} from "./workspace";

const LOCK = JSON.stringify({
    schemaVersion: 1,
    config: {
        versioning: {
            groups: {
                core: {
                    role: "driver",
                    versionSource: "package.json",
                    trigger: {
                        from: "paths",
                        include: ["packages/core/**", "packages/theme/**"],
                    },
                },
                "@scope/solid": {
                    role: "driver",
                    versionSource: "packages/solid/package.json",
                    trigger: {
                        from: "paths",
                        include: ["packages/solid/**"],
                    },
                },
            },
        },
    },
});

function manifest(name: string): string {
    return `{\n    "name": "${name}",\n    "version": "0.1.0"\n}\n`;
}

function lockEntry(path: string, name: string): string {
    return `    "${path}": {\n      "name": "${name}",\n      "version": "0.1.0",\n    },\n`;
}

function fixture(): string {
    const root = mkdtempSync(join(tmpdir(), "pureform-release-"));
    const packages = [
        ["packages/core", "@scope/core"],
        ["packages/theme", "@scope/theme"],
        ["packages/solid", "@scope/solid"],
        ["apps/demo", "@scope/demo"],
    ] as const;
    writeFileSync(join(root, "hatsu.config.lock.json"), LOCK);
    writeFileSync(
        join(root, "package.json"),
        JSON.stringify(
            {
                name: "@scope/root",
                version: "0.1.0",
                workspaces: ["packages/*", "apps/*", "tests/*"],
            },
            null,
            4,
        ) + "\n",
    );
    let lock = '{\n  "workspaces": {\n';
    for (const [path, name] of packages) {
        mkdirSync(join(root, path), { recursive: true });
        writeFileSync(join(root, path, "package.json"), manifest(name));
        lock += lockEntry(path, name);
    }
    writeFileSync(join(root, "bun.lock"), `${lock}  },\n}\n`);
    mkdirSync(join(root, "packages/core/src"));
    writeFileSync(
        join(root, "packages/core/src/package-version.ts"),
        'export const VERSION = "0.1.0";\n',
    );
    return root;
}

const read = (root: string, file: string) =>
    readFileSync(join(root, file), "utf8");
const versionOf = (root: string, path: string) =>
    (JSON.parse(read(root, `${path}/package.json`)) as { version: string })
        .version;

describe("setVersion", () => {
    test("sets every core package and its lockfile entries together", () => {
        const root = fixture();
        expect(setVersion(root, CORE_PACKAGE, "0.2.0")).toEqual([
            "package.json",
            "packages/core/package.json",
            "packages/core/src/package-version.ts",
            "packages/theme/package.json",
            "bun.lock",
        ]);
        expect(
            (JSON.parse(read(root, "package.json")) as { version: string })
                .version,
        ).toBe("0.2.0");
        expect(versionOf(root, "packages/core")).toBe("0.2.0");
        expect(read(root, "packages/core/src/package-version.ts")).toBe(
            'export const VERSION = "0.2.0";\n',
        );
        expect(versionOf(root, "packages/theme")).toBe("0.2.0");
        expect(versionOf(root, "packages/solid")).toBe("0.1.0");
        expect(read(root, "bun.lock")).toContain(
            '"name": "@scope/theme",\n      "version": "0.2.0"',
        );
        expect(read(root, "bun.lock")).toContain(
            '"name": "@scope/solid",\n      "version": "0.1.0"',
        );
    });

    test("sets a binding alone", () => {
        const root = fixture();
        expect(setVersion(root, "@scope/solid", "0.4.0")).toEqual([
            "packages/solid/package.json",
            "bun.lock",
        ]);
        expect(versionOf(root, "packages/solid")).toBe("0.4.0");
        expect(versionOf(root, "packages/core")).toBe("0.1.0");
    });

    test("writes nothing in a dry run", () => {
        const root = fixture();
        expect(
            setVersion(root, CORE_PACKAGE, "0.2.0", { dryRun: true }),
        ).toHaveLength(5);
        expect(
            (JSON.parse(read(root, "package.json")) as { version: string })
                .version,
        ).toBe("0.1.0");
        expect(versionOf(root, "packages/core")).toBe("0.1.0");
        expect(read(root, "bun.lock")).not.toContain("0.2.0");
    });

    test("fails for a group hatsu.config.lock.json doesn't know", () => {
        expect(() => setVersion(fixture(), "@scope/demo", "0.2.0")).toThrow(
            "no group @scope/demo",
        );
    });
});

describe("readWorkspace", () => {
    test("reads each package's src/package-version.ts when it has one", () => {
        const packages = readWorkspace(fixture());
        expect(
            packages.find((entry) => entry.path === "packages/core"),
        ).toEqual({
            path: "packages/core",
            name: "@scope/core",
            version: "0.1.0",
            sourceVersion: "0.1.0",
        });
        expect(
            packages.find((entry) => entry.path === "packages/theme"),
        ).not.toHaveProperty("sourceVersion");
    });
});

describe("findRoot", () => {
    test("walks up to the directory holding hatsu.config.lock.json", () => {
        const root = fixture();
        expect(findRoot(join(root, "packages/core"))).toBe(root);
    });
});

describe("this repository", () => {
    const root = findRoot(fileURLToPath(new URL(".", import.meta.url)));

    test("hatsu.config.lock.json and the workspace agree", () => {
        expect(checkRepository(root)).toEqual([]);
    });

    test("the core holds the packages the design lists", () => {
        const names = new Map(
            readWorkspace(root).map((entry) => [entry.path, entry.name]),
        );
        const core = releasePaths(readHatsuGroups(root), CORE_PACKAGE).map(
            (path) => names.get(path),
        );
        expect(core).toEqual(
            expect.arrayContaining([
                "@pureform/core",
                "@pureform/web-contracts",
                "@pureform/theme",
                "@pureform/material",
                "@pureform/preset",
                "@pureform/css-lowering",
                "@pureform/css-adapter",
                "@pureform/panda-adapter",
                "@pureform/tailwind-adapter",
                "@pureform/rn-adapter",
                "@pureform/js-effects",
                "@pureform/utils",
                "@pureform/type-utils",
                "@pureform/styling",
                "@pureform/styling-web",
                "@pureform/anatomy",
                "@pureform/machines",
                "@pureform/binding-core",
                "@pureform/generate",
            ]),
        );
    });

    test("bindings follow the core train", () => {
        const groups = readHatsuGroups(root);
        const byName = new Map(groups.map((entry) => [entry.name, entry]));
        const core = releasePaths(groups, CORE_PACKAGE);
        for (const [name, path] of [
            ["@pureform/solid", "packages/solid"],
            ["@pureform/solid-web", "packages/solid-web"],
            ["@pureform/react", "packages/react"],
            ["@pureform/react-web", "packages/react-web"],
            ["@pureform/react-native", "packages/react-native"],
        ] as const) {
            expect(byName.get(name)).toMatchObject({
                path,
                role: "follower",
                follows: CORE_PACKAGE,
            });
            expect(core).toContain(path);
        }
    });
});
