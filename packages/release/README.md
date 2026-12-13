# @pureform/release

Release verification tooling for this repository. [Hatsu](https://github.com/cs-clarence/hatsu)
(`hatsu.config.ts` → `hatsu.config.lock.json`) + `git-cliff` (`cliff.toml`) decide which groups
bump, update versions and `src/package-version.ts`, generate changelogs, tag, and publish. This
package checks that `hatsu.config.lock.json` and the workspace agree. It's internal tooling:
private, never published, with no dependencies on other pureform packages. Only
`@pureform/generate`'s tests use it, to keep its embedded list of core packages in step with
`hatsu.config.lock.json`.

## Release groups

Every package under `packages/` is in exactly one Hatsu versioning group ([design doc, versioning](../../docs/design/component-architecture.md#11-versioning)):

| Group    | Packages                                                                                                                                                                                                                                                                                                                                                              | Versioned as                                              |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Core     | `anatomy`, `animate-core`, `animate-react-native`, `animate-web`, `binding-core`, `binding-web`, `bundler`, `cli`, `component-cases`, `core`, `css-adapter`, `css-lowering`, `generate`, `js-effects`, `machines`, `material`, `panda-adapter`, `preset`, `rn-adapter`, `styling`, `styling-web`, `tailwind-adapter`, `theme`, `type-utils`, `utils`, `web-contracts` | one Hatsu driver `core`: one version, tag `v{{version}}`  |
| Bindings | `solid`, `react`, `react-native`                                                                                                                                                                                                                                                                                                                                      | a Hatsu driver each: tag `{{groupBaseName}}-v{{version}}` |
| Tooling  | `tsconfig`, `vite-config`, `vitest-config`, `oxlint-config`, `oxfmt-config`, `release`                                                                                                                                                                                                                                                                                | a Hatsu driver each: tag `{{groupBaseName}}-v{{version}}` |

Apps (`apps/*`) and tests (`tests/*`) aren't released and aren't in `hatsu.config.ts`.

## Usage

```sh
# Check that hatsu.config.lock.json and the workspace agree (the unit tests run it too):
bun packages/release/src/cli.ts check

# Install Hatsu commit-msg git hook:
bun run hooks:install
```

### Cutting a release

1. Dispatch `.github/workflows/release-pr.yaml` (defaults to the `rc` channel; choose `stable` for a
   stable release, or `explicit` to pick a version).
2. Review and merge the release PR.
3. `.github/workflows/release-tag.yaml` waits for `CI Passed`, creates the tag, and dispatches
   `.github/workflows/release.yaml` to publish to npm (OIDC Trusted Publishing / provenance) and
   create a GitHub Release.

### Adding a package

The `ts-package` Omni generator asks for the release group and edits `hatsu.config.ts` via anchors:
a core package goes into `core`'s trigger/manifest lists (and `npm` publisher if published), a
binding or tooling package gets its own driver group, and an unreleased one gets nothing. After
generating, run `hatsu config resolve`, `hatsu config sync`, and `hatsu ci generate --write`.

### Versions read at runtime

A package that needs its own version at runtime keeps it in `src/package-version.ts`, as
`export const VERSION = "…";` (`@pureform/styling`, `@pureform/cli`, `@pureform/generate`).
`hatsu.config.ts` declares `kind: "pattern"` entries for each file so Hatsu keeps them in sync with
`package.json`, and `check` fails when the two differ.

## Build and test

- `omni run -p @pureform/release test:unit`: unit tests, including a check of this repository's
  `hatsu.config.lock.json` against its workspace.
- `omni run -p @pureform/release build`: builds `dist` (only needed to import the package).
