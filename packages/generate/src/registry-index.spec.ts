import { describe, expect, it } from "vitest";

import { registryDeclarations, registryIndex } from "./registry-index";

describe("registryDeclarations", () => {
    it("declares a component's spring tokens and the theme's spring roles", () => {
        const text = registryDeclarations(
            [
                {
                    name: "tabs",
                    path: "web/tabs.ts",
                    exportName: "tabs",
                    lazy: false,
                    shape: {
                        variants: {},
                        defaults: {},
                        slots: ["root"],
                        tokens: ["accent", "indicatorSpring"],
                        springs: ["indicatorSpring"],
                    },
                },
            ],
            ["spatialFast", "spatialSlow"],
        );
        expect(text).toContain(
            '            tokens: "accent" | "indicatorSpring";\n            springs: "indicatorSpring";\n',
        );
        expect(text).toContain(
            "    interface SpringRoleRegistry {\n        spatialFast: true;\n        spatialSlow: true;\n    }\n",
        );
    });

    it("declares the overridable tokens, and nothing without any", () => {
        const text = registryDeclarations(
            [],
            [],
            [
                { ref: "colors.primary", category: "colors" },
                { ref: "components.button.container", category: "components" },
            ],
        );
        expect(text).toContain(
            '    interface TokenRegistry {\n        "colors.primary": "colors";\n        "components.button.container": "components";\n    }\n',
        );
        expect(registryDeclarations([], [])).not.toContain("TokenRegistry");
    });
});

describe("registryIndex", () => {
    it("chooses a collision-free native icon-table binding even when components are named 'icons' or '_pfIcons'", () => {
        const emptyShape = {
            variants: {},
            defaults: {},
            slots: [],
            tokens: [],
        };
        const text = registryIndex(
            [
                {
                    name: "icons",
                    path: "native/icons.ts",
                    exportName: "icons",
                    lazy: false,
                    shape: emptyShape,
                },
                {
                    name: "_pfIcons",
                    path: "native/_pfIcons.ts",
                    exportName: "_pfIcons",
                    lazy: false,
                    shape: emptyShape,
                },
            ],
            [],
            "0.0.1",
            "native",
            undefined,
            undefined,
            undefined,
            "native/icon-tables.ts",
        );
        expect(text).toContain('import { icons } from "./native/icons";');
        expect(text).toContain('import { _pfIcons } from "./native/_pfIcons";');
        expect(text).toContain(
            'import { icons as _pfIcons_1 } from "./native/icon-tables";',
        );
        expect(text).toContain("{ version, icons: _pfIcons_1 }");
    });

    it("serializes a CssIconManifest in web registry options", () => {
        const text = registryIndex(
            [],
            [],
            "0.0.1",
            "web",
            "data-theme",
            undefined,
            {
                semantic: ["close"],
                components: { snackbar: ["close"] },
            },
        );
        expect(text).toContain(
            'cssIcons: {"semantic":["close"],"components":{"snackbar":["close"]}}',
        );

        const protoText = registryIndex(
            [],
            [],
            "0.1.0",
            "web",
            "data-theme",
            undefined,
            {
                components: Object.fromEntries([
                    ["__proto__", ["close"]],
                    ["snackbar", ["close"]],
                ]),
            },
        );
        expect(protoText).toContain(
            'cssIcons: {"components":{["__proto__"]:["close"],"snackbar":["close"]}}',
        );
    });
});
