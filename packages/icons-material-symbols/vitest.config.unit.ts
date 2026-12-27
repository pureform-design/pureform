import { createRequire } from "node:module";
import { dirname } from "node:path";

import unitTestConfig from "@pureform/vitest-config/unit";
import solid from "@solidjs/vite-plugin";
import { mergeConfig, type UserWorkspaceConfig } from "vitest/config";

import baseConfig from "./vite.config.ts";

const RN_WEB = dirname(
    createRequire(import.meta.url).resolve("react-native-web/package.json"),
);

export default mergeConfig(mergeConfig(baseConfig, unitTestConfig), {
    plugins: [
        solid({
            include: [
                /\/solid(?:\.test)?\.tsx$/,
                /\/packages\/solid-web\/(?:src|dist)\/.*\.[jt]sx$/,
            ],
        }),
    ],
    oxc: {
        jsx: {
            runtime: "automatic",
            importSource: "react",
        },
    },
    resolve: {
        alias: [{ find: /^react-native$/, replacement: RN_WEB }],
    },
    test: {
        environment: "jsdom",
        testTimeout: 10_000,
    },
} satisfies UserWorkspaceConfig);
