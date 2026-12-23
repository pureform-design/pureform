import { createConfig } from "@pureform/vite-config/library";

import packageJson from "./package.json" with { type: "json" };

export default createConfig({
    package: packageJson,

    overrides: {
        build: {
            lib: {
                entry: {
                    index: "src/index.ts",
                },
                formats: ["es"],
                fileName: (format, entryName) =>
                    `${entryName || "fsm-react-native"}.${format === "cjs" ? "cjs" : "mjs"}`,
                name: "FsmReactNative",
            },
        },
    },
});
