import { createConfig } from "@pureform/vite-config/library";

import packageJson from "./package.json" with { type: "json" };

export default createConfig({
    package: packageJson,

    overrides: {
        build: {
            lib: {
                entry: {
                    index: "src/index.ts",
                    testing: "src/testing.ts",
                },
                formats: ["es"],
                fileName: (format, entryName) =>
                    `${entryName || "fsm-host"}.${format === "cjs" ? "cjs" : "mjs"}`,
                name: "FsmHost",
            },
        },
    },
});
