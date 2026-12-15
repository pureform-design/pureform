import { createConfig } from "@pureform/vite-config/library";

import packageJson from "./package.json" with { type: "json" };

export default createConfig({
    package: packageJson,
    overrides: {
        // Keep JSX preserved for the Solid entry; react.ts and react-native.ts use createElement.
        oxc: false,
        build: {
            rolldownOptions: {
                transform: { jsx: "preserve" },
                output: {
                    chunkFileNames: "[name]-[hash].js",
                },
                onLog(level, log, handler) {
                    if (log.code === "MODULE_LEVEL_DIRECTIVE") return;
                    handler(level, log);
                },
            },
            minify: false,
            lib: {
                entry: {
                    react: "src/react.ts",
                    solid: "src/solid.tsx",
                    "react-native": "src/react-native.ts",
                },
                formats: ["es"],
                fileName: (_format, entryName) =>
                    entryName === "solid" ? "solid.jsx" : `${entryName}.js`,
            },
        },
    },
});
