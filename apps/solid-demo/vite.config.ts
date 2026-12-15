import { pandacss } from "@pandacss/vite";
import pureform from "@pureform/bundler/vite";
import solid from "@solidjs/vite-plugin";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { defineConfig } from "vitest/config";

import { codegen } from "./pureform.codegen.ts";

export default defineConfig({
    plugins: [
        // Writes `.pureform/` (the registry and Panda's `staticCss`) from pureform.config.ts
        // when dev or build starts, before Panda reads its config, and again when the config
        // changes.
        pureform(codegen),
        // Generates src/routeTree.gen.ts from src/routes; must be registered before solid().
        tanstackRouter({ target: "solid", autoCodeSplitting: true }),
        pandacss({ transform: true }),
        solid({
            // Dev-only: capture control at /__solid/diagnostics (see AGENTS.md).
            diagnostics: true,
            // Dev-only, and on by default: Solid's tracks in Chrome's Performance panel.
            performanceTracks: false,
        }),
    ],
    resolve: {
        tsconfigPaths: true,
    },
    server: {
        port: 3000,
    },
    build: {
        target: "esnext",
        assetsInlineLimit: 0,
    },
});
