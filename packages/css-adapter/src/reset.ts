// Component-scoped reset: serializes `@pureform/css-lowering`'s `componentResetStyles` into
// `@layer pureform.reset` (or `@layer reset` when `layer: false`), scoped strictly to pureform's
// generated component and slot classes via `:is(...)`.

import type { CoreConfig } from "@pureform/core/types";
import {
    componentResetSelectors,
    componentResetStyles,
} from "@pureform/css-lowering";

import type { CssOptions } from "./options";
import { addStyle, block, printRule } from "./serialize";

/** Every base component and slot class selector in `config.components`, in config order. */
export const componentSelectors = (
    config: Pick<CoreConfig, "components">,
    options: Pick<CssOptions, "classPrefix"> = {},
): string[] =>
    componentResetSelectors(config, {
        ...(options.classPrefix ? { classPrefix: options.classPrefix } : {}),
    });

/** The targeted reset rules (without an enclosing `@layer`) for `config.components`. */
export const componentResetRules = (
    config: Pick<CoreConfig, "components">,
    options: Pick<CssOptions, "classPrefix"> = {},
): string[] => {
    const styles = componentResetStyles(config, {
        ...(options.classPrefix ? { classPrefix: options.classPrefix } : {}),
    });
    return Object.entries(styles).flatMap(([selector, style]) =>
        printRule(selector, addStyle(block(), style)),
    );
};

/** Compile a standalone component-scoped reset stylesheet for `config.components`.
 *  When `layer: false`, load this stylesheet before `compileCss`'s output (or predeclare
 *  `@layer reset, base, variants, compounds;`) so `reset` stays below component rules. */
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
