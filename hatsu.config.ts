import { defineConfig } from "@hatsu-js/config";
import { githubActions } from "@hatsu-js/presets";

const SOURCE_VERSION_PATTERN = '^export const VERSION = "(?<version>[^"]+)";$';
const SOURCE_VERSION_REPLACE = 'export const VERSION = "{{version}}";';

const INDEPENDENT_NPM_GROUPS = [
    { id: "npm-solid", group: "@pureform/solid", dir: "packages/solid" },
    { id: "npm-react", group: "@pureform/react", dir: "packages/react" },
    {
        id: "npm-react-native",
        group: "@pureform/react-native",
        dir: "packages/react-native",
    },
    {
        id: "npm-oxfmt-config",
        group: "@pureform/oxfmt-config",
        dir: "packages/oxfmt-config",
    },
    {
        id: "npm-oxlint-config",
        group: "@pureform/oxlint-config",
        dir: "packages/oxlint-config",
    },
    {
        id: "npm-tsconfig",
        group: "@pureform/tsconfig",
        dir: "packages/tsconfig",
    },
    {
        id: "npm-vite-config",
        group: "@pureform/vite-config",
        dir: "packages/vite-config",
    },
    {
        id: "npm-vitest-config",
        group: "@pureform/vitest-config",
        dir: "packages/vitest-config",
    },
    // @anchor:new-independent-npm-package
] as const;

const npmTargets = (tag: string) => ({
    npm: { tag },
    ...Object.fromEntries(
        INDEPENDENT_NPM_GROUPS.map((entry) => [entry.id, { tag }]),
    ),
});

export default defineConfig(githubActions(), {
    repository: {
        forge: "github",
        owner: "pureform-design",
        name: "pureform",
        baseBranch: "main",
    },
    engine: {
        adapter: "git-cliff",
    },
    channels: [
        {
            name: "rc",
            rank: 1,
            preRelease: "-rc.N",
            supports: ["major", "minor", "patch"],
            targets: {
                ...npmTargets("next"),
                "github-release": { exact: true },
            },
        },
        {
            name: "stable",
            rank: 2,
            supports: ["major", "minor", "patch"],
            targets: {
                ...npmTargets("latest"),
                "github-release": { exact: true },
            },
        },
    ],
    versioning: {
        groups: {
            core: {
                role: "driver",
                versionSource: "package.json",
                trigger: {
                    from: "paths",
                    include: [
                        "packages/anatomy/**",
                        "packages/animate-core/**",
                        "packages/animate-react-native/**",
                        "packages/animate-web/**",
                        "packages/binding-core/**",
                        "packages/binding-web/**",
                        "packages/bundler/**",
                        "packages/cli/**",
                        "packages/component-cases/**",
                        "packages/core/**",
                        "packages/css-adapter/**",
                        "packages/css-lowering/**",
                        "packages/generate/**",
                        "packages/js-effects/**",
                        "packages/machines/**",
                        "packages/material/**",
                        "packages/panda-adapter/**",
                        "packages/preset/**",
                        "packages/rn-adapter/**",
                        "packages/styling/**",
                        "packages/styling-web/**",
                        "packages/tailwind-adapter/**",
                        "packages/theme/**",
                        "packages/type-utils/**",
                        "packages/utils/**",
                        "packages/web-contracts/**",
                        // @anchor:new-core-trigger
                    ],
                },
                tag: "v{{version}}",
                files: [
                    { path: "package.json", kind: "manifest" },
                    { path: "packages/anatomy/package.json", kind: "manifest" },
                    {
                        path: "packages/animate-core/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/animate-react-native/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/animate-web/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/binding-core/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/binding-web/package.json",
                        kind: "manifest",
                    },
                    { path: "packages/bundler/package.json", kind: "manifest" },
                    { path: "packages/cli/package.json", kind: "manifest" },
                    {
                        path: "packages/component-cases/package.json",
                        kind: "manifest",
                    },
                    { path: "packages/core/package.json", kind: "manifest" },
                    {
                        path: "packages/css-adapter/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/css-lowering/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/generate/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/js-effects/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/machines/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/material/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/panda-adapter/package.json",
                        kind: "manifest",
                    },
                    { path: "packages/preset/package.json", kind: "manifest" },
                    {
                        path: "packages/rn-adapter/package.json",
                        kind: "manifest",
                    },
                    { path: "packages/styling/package.json", kind: "manifest" },
                    {
                        path: "packages/styling-web/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/tailwind-adapter/package.json",
                        kind: "manifest",
                    },
                    { path: "packages/theme/package.json", kind: "manifest" },
                    {
                        path: "packages/type-utils/package.json",
                        kind: "manifest",
                    },
                    { path: "packages/utils/package.json", kind: "manifest" },
                    {
                        path: "packages/web-contracts/package.json",
                        kind: "manifest",
                    },
                    // @anchor:new-core-manifest
                    {
                        path: "packages/cli/src/package-version.ts",
                        kind: "pattern",
                        pattern: SOURCE_VERSION_PATTERN,
                        replace: SOURCE_VERSION_REPLACE,
                    },
                    {
                        path: "packages/generate/src/package-version.ts",
                        kind: "pattern",
                        pattern: SOURCE_VERSION_PATTERN,
                        replace: SOURCE_VERSION_REPLACE,
                    },
                    {
                        path: "packages/styling/src/package-version.ts",
                        kind: "pattern",
                        pattern: SOURCE_VERSION_PATTERN,
                        replace: SOURCE_VERSION_REPLACE,
                    },
                    {
                        path: "bun.lock",
                        kind: "lockfile",
                        refresh: ["bun", "install", "--lockfile-only"],
                    },
                ],
                changelog: { path: "CHANGELOG.md", rollup: true },
            },
            "@pureform/solid": {
                role: "driver",
                versionSource: "packages/solid/package.json",
                trigger: { from: "paths", include: ["packages/solid/**"] },
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    { path: "packages/solid/package.json", kind: "manifest" },
                ],
                changelog: {
                    path: "packages/solid/CHANGELOG.md",
                    rollup: true,
                },
            },
            "@pureform/react": {
                role: "driver",
                versionSource: "packages/react/package.json",
                trigger: { from: "paths", include: ["packages/react/**"] },
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    { path: "packages/react/package.json", kind: "manifest" },
                ],
                changelog: {
                    path: "packages/react/CHANGELOG.md",
                    rollup: true,
                },
            },
            "@pureform/react-native": {
                role: "driver",
                versionSource: "packages/react-native/package.json",
                trigger: {
                    from: "paths",
                    include: ["packages/react-native/**"],
                },
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    {
                        path: "packages/react-native/package.json",
                        kind: "manifest",
                    },
                ],
                changelog: {
                    path: "packages/react-native/CHANGELOG.md",
                    rollup: true,
                },
            },
            // @anchor:new-binding-package
            "@pureform/oxfmt-config": {
                role: "driver",
                versionSource: "packages/oxfmt-config/package.json",
                trigger: {
                    from: "paths",
                    include: ["packages/oxfmt-config/**"],
                },
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    {
                        path: "packages/oxfmt-config/package.json",
                        kind: "manifest",
                    },
                ],
                changelog: {
                    path: "packages/oxfmt-config/CHANGELOG.md",
                    rollup: true,
                },
            },
            "@pureform/oxlint-config": {
                role: "driver",
                versionSource: "packages/oxlint-config/package.json",
                trigger: {
                    from: "paths",
                    include: ["packages/oxlint-config/**"],
                },
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    {
                        path: "packages/oxlint-config/package.json",
                        kind: "manifest",
                    },
                ],
                changelog: {
                    path: "packages/oxlint-config/CHANGELOG.md",
                    rollup: true,
                },
            },
            "@pureform/tsconfig": {
                role: "driver",
                versionSource: "packages/tsconfig/package.json",
                trigger: { from: "paths", include: ["packages/tsconfig/**"] },
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    {
                        path: "packages/tsconfig/package.json",
                        kind: "manifest",
                    },
                ],
                changelog: {
                    path: "packages/tsconfig/CHANGELOG.md",
                    rollup: true,
                },
            },
            "@pureform/vite-config": {
                role: "driver",
                versionSource: "packages/vite-config/package.json",
                trigger: {
                    from: "paths",
                    include: ["packages/vite-config/**"],
                },
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    {
                        path: "packages/vite-config/package.json",
                        kind: "manifest",
                    },
                ],
                changelog: {
                    path: "packages/vite-config/CHANGELOG.md",
                    rollup: true,
                },
            },
            "@pureform/vitest-config": {
                role: "driver",
                versionSource: "packages/vitest-config/package.json",
                trigger: {
                    from: "paths",
                    include: ["packages/vitest-config/**"],
                },
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    {
                        path: "packages/vitest-config/package.json",
                        kind: "manifest",
                    },
                ],
                changelog: {
                    path: "packages/vitest-config/CHANGELOG.md",
                    rollup: true,
                },
            },
            "@pureform/release": {
                role: "driver",
                versionSource: "packages/release/package.json",
                trigger: { from: "paths", include: ["packages/release/**"] },
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    { path: "packages/release/package.json", kind: "manifest" },
                ],
                changelog: {
                    path: "packages/release/CHANGELOG.md",
                    rollup: true,
                },
            },
            // @anchor:new-tooling-package
        },
    },
    releasePr: {
        enabled: true,
        defaultChannel: "rc",
        sync: {
            enabled: true,
            autoOpen: false,
        },
    },
    tagging: {
        requiredChecks: [{ name: "CI Passed" }],
    },
    ci: {
        adapter: "github-actions",
        node: "26",
        cli: {
            version: "0.2.6",
            integrity: "sha256-odwZFKAQgRQdUc/3pR5JvCUilPtXyrFw1tEn8M0Wjr0=",
        },
    },
    publish: {
        enabled: true,
        verify: [["bun", "run", "build:packages"]],
        publishers: [
            {
                id: "npm",
                adapter: "npm",
                order: 1,
                groups: ["core"],
                options: {
                    provenance: true,
                    packages: [
                        { name: "@pureform/anatomy", dir: "packages/anatomy" },
                        {
                            name: "@pureform/animate-core",
                            dir: "packages/animate-core",
                        },
                        {
                            name: "@pureform/animate-react-native",
                            dir: "packages/animate-react-native",
                        },
                        {
                            name: "@pureform/animate-web",
                            dir: "packages/animate-web",
                        },
                        {
                            name: "@pureform/binding-core",
                            dir: "packages/binding-core",
                        },
                        {
                            name: "@pureform/binding-web",
                            dir: "packages/binding-web",
                        },
                        { name: "@pureform/bundler", dir: "packages/bundler" },
                        { name: "@pureform/cli", dir: "packages/cli" },
                        { name: "@pureform/core", dir: "packages/core" },
                        {
                            name: "@pureform/css-adapter",
                            dir: "packages/css-adapter",
                        },
                        {
                            name: "@pureform/css-lowering",
                            dir: "packages/css-lowering",
                        },
                        {
                            name: "@pureform/generate",
                            dir: "packages/generate",
                        },
                        {
                            name: "@pureform/js-effects",
                            dir: "packages/js-effects",
                        },
                        {
                            name: "@pureform/machines",
                            dir: "packages/machines",
                        },
                        {
                            name: "@pureform/material",
                            dir: "packages/material",
                        },
                        {
                            name: "@pureform/panda-adapter",
                            dir: "packages/panda-adapter",
                        },
                        { name: "@pureform/preset", dir: "packages/preset" },
                        {
                            name: "@pureform/rn-adapter",
                            dir: "packages/rn-adapter",
                        },
                        { name: "@pureform/styling", dir: "packages/styling" },
                        {
                            name: "@pureform/styling-web",
                            dir: "packages/styling-web",
                        },
                        {
                            name: "@pureform/tailwind-adapter",
                            dir: "packages/tailwind-adapter",
                        },
                        { name: "@pureform/theme", dir: "packages/theme" },
                        {
                            name: "@pureform/type-utils",
                            dir: "packages/type-utils",
                        },
                        { name: "@pureform/utils", dir: "packages/utils" },
                        {
                            name: "@pureform/web-contracts",
                            dir: "packages/web-contracts",
                        },
                        // @anchor:new-core-npm-package
                    ],
                },
            },
            ...INDEPENDENT_NPM_GROUPS.map((entry, index) => ({
                id: entry.id,
                adapter: "npm" as const,
                order: index + 2,
                groups: [entry.group],
                options: {
                    provenance: true,
                    packages: [{ name: entry.group, dir: entry.dir }],
                },
            })),
            {
                id: "github-release",
                adapter: "github-release",
                order: 100,
                options: {
                    generateNotes: true,
                },
            },
        ],
    },
});
