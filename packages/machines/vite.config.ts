import { createConfig } from "@pureform/vite-config/library";

import packageJson from "./package.json" with { type: "json" };

export default createConfig({
    package: packageJson,

    overrides: {
        build: {
            lib: {
                entry: {
                    index: "src/index.ts",
                    button: "src/button/index.ts",
                    checkbox: "src/checkbox.ts",
                    switch: "src/switch.ts",
                    "radio-group": "src/radio-group.ts",
                    clipboard: "src/clipboard.ts",
                    "rating-group": "src/rating-group.ts",
                    select: "src/select.ts",
                    menu: "src/menu.ts",
                    dialog: "src/dialog.ts",
                    tooltip: "src/tooltip.ts",
                    "hover-card": "src/hover-card/index.ts",
                    popover: "src/popover.ts",
                    presence: "src/presence.ts",
                    tabs: "src/tabs.ts",
                    "button-group": "src/button-group.ts",
                    "selection-list": "src/selection-list.ts",
                    navigation: "src/navigation/index.ts",
                    skeleton: "src/skeleton/index.ts",
                    snackbar: "src/snackbar/index.ts",
                    stepper: "src/stepper/index.ts",
                    ripple: "src/ripple/index.ts",
                    "text-field": "src/text-field/index.ts",
                    "time-picker": "src/time-picker/index.ts",
                    table: "src/table/index.ts",
                    slider: "src/slider/index.ts",
                    "tags-input": "src/tags-input/index.ts",
                    "number-input": "src/number-input/index.ts",
                    "pin-input": "src/pin-input/index.ts",
                    "file-upload": "src/file-upload/index.ts",
                    toast: "src/toast/index.ts",
                    carousel: "src/carousel/index.ts",
                    accordion: "src/accordion/index.ts",
                    avatar: "src/avatar/index.ts",
                    splitter: "src/splitter/index.ts",
                    "color-picker": "src/color-picker/index.ts",
                    "tree-view": "src/tree-view/index.ts",
                    paginator: "src/paginator/index.ts",
                    combobox: "src/combobox/index.ts",
                    "date-picker": "src/date-picker/index.ts",
                    "date-input": "src/date-input/index.ts",
                    interaction: "src/interaction/index.ts",
                },
                formats: ["es"],
                fileName: (format, entryName) =>
                    `${entryName || "machines"}.${format === "cjs" ? "cjs" : "mjs"}`,
                name: "Machines",
            },
        },
    },
});
