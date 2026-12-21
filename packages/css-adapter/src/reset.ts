// Component-scoped reset: the same component-critical rules as `reset.css` (border-box sizing,
// borders drawn by width alone, form controls inheriting font and color, list/link/media resets),
// but scoped strictly to pureform's generated component and slot classes via `:is(...)`.
//
// Because `:is(.cls, ...)` carries class specificity (0, 1, 0) instead of universal/element
// specificity, it overrides lower-specificity rules in the same or earlier cascade layers while
// leaving non-pureform elements untouched. Inside `@layer pureform.reset` (or `@layer reset` when
// `layer: false`), pureform's component rules still win by layer order.

import type { CoreConfig } from "@pureform/core/types";

import { className } from "./options";
import type { CssOptions } from "./options";

/** Every base component and slot class selector in `config.components`, in config order. */
export const componentSelectors = (
    config: Pick<CoreConfig, "components">,
    options: Pick<CssOptions, "classPrefix"> = {},
): string[] => {
    const selectors: string[] = [];
    for (const spec of Object.values(config.components)) {
        const base = className(spec.name, options);
        if (spec.kind === "slotComponent") {
            for (const slot of spec.slots) {
                selectors.push(`.${base}__${slot}`);
            }
        } else {
            selectors.push(`.${base}`);
        }
    }
    return selectors;
};

/** The targeted reset rules (without an enclosing `@layer`) for `config.components`. */
export const componentResetRules = (
    config: Pick<CoreConfig, "components">,
    options: Pick<CssOptions, "classPrefix"> = {},
): string[] => {
    const selectors = componentSelectors(config, options);
    if (selectors.length === 0) return [];
    const target = `:is(${selectors.join(", ")})`;
    return [
        `${target} {`,
        "    box-sizing: border-box;",
        "    margin: 0;",
        "    padding: 0;",
        "    border: 0 solid;",
        "",
        "    &::before,",
        "    &::after,",
        "    &::backdrop,",
        "    &::file-selector-button {",
        "        box-sizing: border-box;",
        "        margin: 0;",
        "        padding: 0;",
        "        border: 0 solid;",
        "    }",
        "",
        "    &:is(h1, h2, h3, h4, h5, h6) {",
        "        font-size: inherit;",
        "        font-weight: inherit;",
        "        text-wrap: balance;",
        "        overflow-wrap: break-word;",
        "    }",
        "",
        "    &:is(ol, ul, menu) {",
        "        list-style: none;",
        "    }",
        "",
        "    &:is(a) {",
        "        color: inherit;",
        "        text-decoration: inherit;",
        "    }",
        "",
        "    &:is(img, picture, svg, video, canvas, audio, iframe, embed, object) {",
        "        display: block;",
        "        vertical-align: middle;",
        "    }",
        "",
        "    &:is(img, picture, video) {",
        "        max-width: 100%;",
        "        height: auto;",
        "    }",
        "",
        "    &:is(button, input, optgroup, select, textarea),",
        "    &::file-selector-button {",
        "        font: inherit;",
        "        letter-spacing: inherit;",
        "        color: inherit;",
        "        background: transparent;",
        "    }",
        "",
        '    &:is(button, input:where([type="button"], [type="reset"], [type="submit"])),',
        "    &::file-selector-button {",
        "        appearance: button;",
        "    }",
        "",
        "    &:is(textarea) {",
        "        resize: vertical;",
        "    }",
        "",
        "    &::placeholder {",
        "        opacity: 1;",
        "        color: color-mix(in oklab, currentcolor 50%, transparent);",
        "    }",
        "",
        "    &:is(table) {",
        "        border-collapse: collapse;",
        "        border-color: inherit;",
        "        text-indent: 0;",
        "    }",
        "",
        "    &:is(hr) {",
        "        height: 0;",
        "        color: inherit;",
        "        border-top-width: 1px;",
        "    }",
        "",
        "    &:is(dialog) {",
        "        padding: 0;",
        "    }",
        "",
        "    &:is(summary) {",
        "        display: list-item;",
        "    }",
        "",
        "    &::-webkit-inner-spin-button,",
        "    &::-webkit-outer-spin-button {",
        "        height: auto;",
        "    }",
        "",
        "    &::-webkit-search-decoration {",
        "        appearance: none;",
        "    }",
        "",
        '    &[hidden]:where(:not([hidden="until-found"])) {',
        "        display: none !important;",
        "    }",
        "}",
    ];
};

/** Compile a standalone component-scoped reset stylesheet for `config.components`. */
export const compileComponentReset = (
    config: Pick<CoreConfig, "components">,
    options: Pick<CssOptions, "classPrefix" | "layer"> = {},
): string => {
    const rules = componentResetRules(config, options);
    if (rules.length === 0) return "";
    const layer = options.layer ?? "pureform";
    const layerName = layer === false ? "reset" : `${layer}.reset`;
    return [
        `@layer ${layerName} {`,
        ...rules.map((line) => (line === "" ? "" : `    ${line}`)),
        "}",
        "",
    ].join("\n");
};
