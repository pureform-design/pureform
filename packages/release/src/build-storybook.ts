#!/usr/bin/env bun
// Builds the Pureform Storybook static site (`apps/storybook-web/storybook-static`)
// for Hatsu's Cloudflare Pages publisher.
import { spawnSync } from "node:child_process";
import { join } from "node:path";

import { findRoot } from "./workspace";

const root = findRoot(process.cwd());
const storybookDir = join(root, "apps", "storybook-web");

console.log("Building @pureform/storybook-web...");

const steps: ReadonlyArray<readonly [string, readonly string[]]> = [
    ["node", ["node_modules/@pureform/cli/dist/pureform.mjs", "generate"]],
    ["bun", ["x", "panda", "codegen"]],
    ["node", ["scripts/generate-stories.ts"]],
    ["bun", ["x", "storybook", "build"]],
];

for (const [cmd, args] of steps) {
    const result = spawnSync(cmd, args, {
        cwd: storybookDir,
        stdio: "inherit",
    });
    if (result.status !== 0) {
        process.exit(result.status ?? 1);
    }
}
