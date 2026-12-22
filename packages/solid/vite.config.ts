import { createConfig } from "@pureform/vite-config/library";
import type { Plugin } from "vite";

import packageJson from "./package.json" with { type: "json" };

// A `dist/<entry>.jsx` beside the `dist/<entry>/` declarations would win the declarations'
// extensionless `../<entry>` imports in a consumer with `allowJs` (Storybook, the component
// suites), which then type-checks the JSX. A `dist/<entry>.d.ts` beside each points back at them.
const declarationsBesideEntries = (): Plugin => ({
    name: "pureform:declarations-beside-entries",
    generateBundle(_, bundle) {
        for (const chunk of Object.values(bundle)) {
            if (chunk.type !== "chunk" || !chunk.isEntry) continue;
            const entry = chunk.fileName.replace(/\.jsx$/, "");
            if (entry === "index" || entry.endsWith("/index")) continue;
            const name = entry.slice(entry.lastIndexOf("/") + 1);
            this.emitFile({
                type: "asset",
                fileName: `${entry}.d.ts`,
                source: `export * from "./${name}/index";\n`,
            });
        }
    },
});

export default createConfig({
    package: packageJson,

    overrides: {
        plugins: [declarationsBesideEntries()],
        // JSX stays as written: an app's Solid plugin compiles it for the DOM or the server.
        oxc: false,
        build: {
            rolldownOptions: {
                transform: { jsx: "preserve" },
                // Shared chunks hold JSX too, so they're `.jsx` like the entries: an app's Solid
                // plugin only reads JSX in files named so.
                output: { chunkFileNames: "[name]-[hash].jsx" },
            },
            // Renaming would turn a component (`<Tag>`) into a lowercase tag the Solid plugin
            // reads as an element.
            minify: false,
            lib: {
                entry: {
                    index: "src/index.ts",
                    button: "src/button/index.ts",
                    checkbox: "src/checkbox/index.ts",
                    chip: "src/chip/index.ts",
                    fab: "src/fab/index.ts",
                    "fab-menu": "src/fab-menu/index.ts",
                    "split-button": "src/split-button/index.ts",
                    "copy-button": "src/copy-button/index.ts",
                    "icon-button": "src/icon-button/index.ts",
                    "button-group": "src/button-group/index.ts",
                    "chip-set": "src/chip-set/index.ts",
                    "selection-list": "src/selection-list/index.ts",
                    paginator: "src/paginator/index.ts",
                    "radio-group": "src/radio-group/index.ts",
                    select: "src/select/index.ts",
                    menu: "src/menu/index.ts",
                    dialog: "src/dialog/index.ts",
                    "fullscreen-dialog": "src/fullscreen-dialog/index.ts",
                    "bottom-sheet": "src/bottom-sheet/index.ts",
                    "side-sheet": "src/side-sheet/index.ts",
                    "drag-handle": "src/drag-handle/index.ts",
                    splitter: "src/splitter/index.ts",
                    "color-picker": "src/color-picker/index.ts",
                    tooltip: "src/tooltip/index.ts",
                    "rich-tooltip": "src/rich-tooltip/index.ts",
                    popover: "src/popover/index.ts",
                    snackbar: "src/snackbar/index.ts",
                    toast: "src/toast/index.ts",
                    toolbar: "src/toolbar/index.ts",
                    tabs: "src/tabs/index.ts",
                    carousel: "src/carousel/index.ts",
                    accordion: "src/accordion/index.ts",
                    tree: "src/tree/index.ts",
                    stepper: "src/stepper/index.ts",
                    "grid-list": "src/grid-list/index.ts",
                    "native-select": "src/native-select/index.ts",
                    rating: "src/rating/index.ts",
                    "tags-input": "src/tags-input/index.ts",
                    "number-field": "src/number-field/index.ts",
                    "code-field": "src/code-field/index.ts",
                    "file-upload": "src/file-upload/index.ts",
                    "navigation-bar": "src/navigation-bar/index.ts",
                    "navigation-rail": "src/navigation-rail/index.ts",
                    list: "src/list/index.ts",
                    "list-item": "src/list-item/index.ts",
                    switch: "src/switch/index.ts",
                    "text-area": "src/text-area/index.ts",
                    "text-field": "src/text-field/index.ts",
                    avatar: "src/avatar/index.ts",
                    badge: "src/badge/index.ts",
                    card: "src/card/index.ts",
                    "circular-progress": "src/circular-progress/index.ts",
                    "loading-indicator": "src/loading-indicator/index.ts",
                    skeleton: "src/skeleton/index.ts",
                    icon: "src/icon/index.ts",
                    "linear-progress": "src/linear-progress/index.ts",
                    media: "src/media/index.ts",
                    ripple: "src/ripple/index.ts",
                    "horizontal-shared-axis":
                        "src/horizontal-shared-axis/index.ts",
                    scrim: "src/scrim/index.ts",
                    "fade-through": "src/fade-through/index.ts",
                    "app-bar": "src/app-bar/index.ts",
                    table: "src/table/index.ts",
                    "time-picker": "src/time-picker/index.ts",
                    "time-input": "src/time-input/index.ts",
                    "search-bar": "src/search-bar/index.ts",
                    "search-view": "src/search-view/index.ts",
                    autocomplete: "src/autocomplete/index.ts",
                    "date-picker": "src/date-picker/index.ts",
                    "docked-date-picker": "src/docked-date-picker/index.ts",
                    "date-input": "src/date-input/index.ts",
                    separator: "src/separator/index.ts",
                    slider: "src/slider/index.ts",
                    field: "src/field/index.ts",
                    label: "src/label/index.ts",
                    input: "src/input/index.ts",
                    textarea: "src/textarea/index.ts",
                    description: "src/description/index.ts",
                    "error-text": "src/error-text/index.ts",
                    "supporting-text": "src/supporting-text/index.ts",
                    text: "src/text/index.ts",
                    "touch-target": "src/touch-target/index.ts",
                    storybook: "src/storybook/index.ts",
                    // `internal/zag/index`, not `internal/zag`: a `dist/internal/zag.jsx` beside the
                    // `dist/internal/zag/` declarations would win the declarations' extensionless
                    // `./internal/zag` imports in a consumer with `allowJs`, type-checking the JS.
                    "internal/zag/index": "src/internal/zag/index.ts",
                },
                formats: ["es"],
                fileName: (format, entryName) =>
                    `${entryName || "solid"}.${format === "cjs" ? "cjs" : "jsx"}`,
                name: "Solid",
            },
        },
    },
});
