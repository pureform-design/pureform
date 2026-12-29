import { defineConfig } from "@hatsu-js/config";
import { githubActions } from "@hatsu-js/presets";

const SOURCE_VERSION_PATTERN = '^export const VERSION = "(?<version>[^"]+)";$';
const SOURCE_VERSION_REPLACE = 'export const VERSION = "{{version}}";';

const FOLLOWER_NPM_GROUPS = [
    { id: "npm-solid", group: "@pureform/solid", dir: "packages/solid" },
    {
        id: "npm-solid-web",
        group: "@pureform/solid-web",
        dir: "packages/solid-web",
    },
    { id: "npm-react", group: "@pureform/react", dir: "packages/react" },
    {
        id: "npm-react-web",
        group: "@pureform/react-web",
        dir: "packages/react-web",
    },
    {
        id: "npm-react-native",
        group: "@pureform/react-native",
        dir: "packages/react-native",
    },
    {
        id: "npm-icons-material-symbols",
        group: "@pureform/icons-material-symbols",
        dir: "packages/icons-material-symbols",
    },
    {
        id: "npm-icons-lucide",
        group: "@pureform/icons-lucide",
        dir: "packages/icons-lucide",
    },
    {
        id: "npm-icons-phosphor",
        group: "@pureform/icons-phosphor",
        dir: "packages/icons-phosphor",
    },
    {
        id: "npm-icons-iconify",
        group: "@pureform/icons-iconify",
        dir: "packages/icons-iconify",
    },
    // @anchor:new-follower-npm-package
] as const;

const INDEPENDENT_NPM_GROUPS: ReadonlyArray<{
    id: string;
    group: string;
    dir: string;
}> = [
    // @anchor:new-independent-npm-package
];

const npmTargets = (tag: string) => ({
    npm: { tag },
    ...Object.fromEntries(
        [...FOLLOWER_NPM_GROUPS, ...INDEPENDENT_NPM_GROUPS].map((entry) => [
            entry.id,
            { tag },
        ]),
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
                "cloudflare-pages": { exact: false, tag: "next" },
                "github-release": { exact: true },
            },
        },
        {
            name: "stable",
            rank: 2,
            supports: ["major", "minor", "patch"],
            targets: {
                ...npmTargets("latest"),
                "cloudflare-pages": { exact: false, tag: "latest" },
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
                        "packages/solid/**",
                        "packages/solid-web/**",
                        "packages/react/**",
                        "packages/react-web/**",
                        "packages/react-native/**",
                        "packages/icons-material-symbols/**",
                        "packages/icons-lucide/**",
                        "packages/icons-phosphor/**",
                        "packages/icons-iconify/**",
                        "packages/fsm-behaviors/**",
                        "packages/fsm-collections/**",
                        "packages/fsm-core/**",
                        "packages/fsm-host/**",
                        "packages/fsm-react/**",
                        "packages/fsm-react-native/**",
                        "packages/fsm-react-web/**",
                        "packages/fsm-solid/**",
                        "packages/fsm-solid-web/**",
                        "packages/fsm-web/**",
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
                    {
                        path: "packages/fsm-behaviors/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/fsm-collections/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/fsm-core/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/fsm-host/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/fsm-react/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/fsm-react-native/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/fsm-react-web/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/fsm-solid/package.json",
                        kind: "manifest",
                    },
                    {
                        path: "packages/fsm-solid-web/package.json",
                        kind: "manifest",
                    },
                    { path: "packages/fsm-web/package.json", kind: "manifest" },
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
                role: "follower",
                follows: "core",
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    { path: "packages/solid/package.json", kind: "manifest" },
                ],
                changelog: {
                    path: "packages/solid/CHANGELOG.md",
                    scope: ["packages/solid/**"],
                    rollup: true,
                },
            },
            "@pureform/solid-web": {
                role: "follower",
                follows: "core",
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    {
                        path: "packages/solid-web/package.json",
                        kind: "manifest",
                    },
                ],
                changelog: {
                    path: "packages/solid-web/CHANGELOG.md",
                    scope: ["packages/solid-web/**"],
                    rollup: true,
                },
            },
            "@pureform/react": {
                role: "follower",
                follows: "core",
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    { path: "packages/react/package.json", kind: "manifest" },
                ],
                changelog: {
                    path: "packages/react/CHANGELOG.md",
                    scope: ["packages/react/**"],
                    rollup: true,
                },
            },
            "@pureform/react-web": {
                role: "follower",
                follows: "core",
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    {
                        path: "packages/react-web/package.json",
                        kind: "manifest",
                    },
                ],
                changelog: {
                    path: "packages/react-web/CHANGELOG.md",
                    scope: ["packages/react-web/**"],
                    rollup: true,
                },
            },
            "@pureform/react-native": {
                role: "follower",
                follows: "core",
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    {
                        path: "packages/react-native/package.json",
                        kind: "manifest",
                    },
                ],
                changelog: {
                    path: "packages/react-native/CHANGELOG.md",
                    scope: ["packages/react-native/**"],
                    rollup: true,
                },
            },
            "@pureform/icons-material-symbols": {
                role: "follower",
                follows: "core",
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    {
                        path: "packages/icons-material-symbols/package.json",
                        kind: "manifest",
                    },
                ],
                changelog: {
                    path: "packages/icons-material-symbols/CHANGELOG.md",
                    scope: ["packages/icons-material-symbols/**"],
                    rollup: true,
                },
            },
            "@pureform/icons-lucide": {
                role: "follower",
                follows: "core",
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    {
                        path: "packages/icons-lucide/package.json",
                        kind: "manifest",
                    },
                ],
                changelog: {
                    path: "packages/icons-lucide/CHANGELOG.md",
                    scope: ["packages/icons-lucide/**"],
                    rollup: true,
                },
            },
            "@pureform/icons-phosphor": {
                role: "follower",
                follows: "core",
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    {
                        path: "packages/icons-phosphor/package.json",
                        kind: "manifest",
                    },
                ],
                changelog: {
                    path: "packages/icons-phosphor/CHANGELOG.md",
                    scope: ["packages/icons-phosphor/**"],
                    rollup: true,
                },
            },
            "@pureform/icons-iconify": {
                role: "follower",
                follows: "core",
                tag: "{{groupBaseName}}-v{{version}}",
                files: [
                    {
                        path: "packages/icons-iconify/package.json",
                        kind: "manifest",
                    },
                ],
                changelog: {
                    path: "packages/icons-iconify/CHANGELOG.md",
                    scope: ["packages/icons-iconify/**"],
                    rollup: true,
                },
            },
            // @anchor:new-follower-package
            // @anchor:new-binding-package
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
            version: "0.12.0",
            integrity: "sha256-mf/cfQ4e/ITnK2krHX5h81Q3xIj5EOA1puHfOEjmwVM=",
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
                        {
                            name: "@pureform/fsm-behaviors",
                            dir: "packages/fsm-behaviors",
                        },
                        {
                            name: "@pureform/fsm-collections",
                            dir: "packages/fsm-collections",
                        },
                        {
                            name: "@pureform/fsm-core",
                            dir: "packages/fsm-core",
                        },
                        {
                            name: "@pureform/fsm-host",
                            dir: "packages/fsm-host",
                        },
                        {
                            name: "@pureform/fsm-react",
                            dir: "packages/fsm-react",
                        },
                        {
                            name: "@pureform/fsm-react-native",
                            dir: "packages/fsm-react-native",
                        },
                        {
                            name: "@pureform/fsm-react-web",
                            dir: "packages/fsm-react-web",
                        },
                        {
                            name: "@pureform/fsm-solid",
                            dir: "packages/fsm-solid",
                        },
                        {
                            name: "@pureform/fsm-solid-web",
                            dir: "packages/fsm-solid-web",
                        },
                        { name: "@pureform/fsm-web", dir: "packages/fsm-web" },
                        // @anchor:new-core-npm-package
                    ],
                },
            },
            ...FOLLOWER_NPM_GROUPS.map((entry, index) => ({
                id: entry.id,
                adapter: "npm" as const,
                order: index + 2,
                groups: ["core"],
                options: {
                    provenance: true,
                    packages: [{ name: entry.group, dir: entry.dir }],
                },
            })),
            ...INDEPENDENT_NPM_GROUPS.map((entry, index) => ({
                id: entry.id,
                adapter: "npm" as const,
                order: FOLLOWER_NPM_GROUPS.length + index + 2,
                groups: [entry.group],
                options: {
                    provenance: true,
                    packages: [{ name: entry.group, dir: entry.dir }],
                },
            })),
            {
                id: "cloudflare-pages",
                adapter: "cloudflare-pages",
                order: 50,
                groups: ["core"],
                build: ["bun", "run", "build:storybook"],
                options: {
                    projects: [
                        {
                            name: "pureform-storybook",
                            dir: "apps/storybook-web/storybook-static",
                            branchMap: {
                                latest: "main",
                            },
                        },
                    ],
                    credentials: {
                        apiToken: { secret: "CLOUDFLARE_API_TOKEN" },
                        accountId: { var: "CLOUDFLARE_ACCOUNT_ID" },
                    },
                },
            },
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
