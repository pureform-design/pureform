// Web-specific icon rendering helpers: CSS custom property style for CSS-native mask icons.

import type { IconRenderProps } from "@pureform/binding-core";
import {
    componentFilledIconVarName,
    componentIconVarName,
    filledIconVarName,
    iconVarName,
} from "@pureform/css-lowering";

/** Inline CSS variables for a `<span data-pf-icon>` element referencing a generated component
 *  icon custom property (`--pf-icon-c-<component>--<role>`), with an optional semantic icon
 *  fallback (`--pf-icon-s-<semantic>`) for composite components not declared in
 *  `CoreConfig.components`. */
export const cssIconStyle = (
    component: string,
    role: string,
    options?: IconRenderProps & { readonly semantic?: string | undefined },
    tokenPrefix?: string,
): Record<string, string | number> => {
    const varName = componentIconVarName(component, role, tokenPrefix);
    const filledVar = componentFilledIconVarName(component, role, tokenPrefix);
    const semVar = options?.semantic
        ? iconVarName(options.semantic, tokenPrefix)
        : undefined;
    const semFilledVar = options?.semantic
        ? filledIconVarName(options.semantic, tokenPrefix)
        : undefined;
    const style: Record<string, string | number> = {
        "--pf-icon": semVar
            ? `var(${varName}, var(${semVar}))`
            : `var(${varName})`,
    };
    if (options?.filled) {
        style["--pf-icon-filled"] =
            semVar && semFilledVar
                ? `var(${filledVar}, var(${varName}, var(${semFilledVar}, var(${semVar}))))`
                : `var(${filledVar}, var(${varName}))`;
    }
    if (options?.color !== undefined) {
        style.color = options.color;
    }
    return style;
};
