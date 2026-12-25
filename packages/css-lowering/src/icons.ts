// CSS-native icon lowering: encodes portable `IconNode` paths to `url("data:image/svg+xml,...")`
// custom properties (`--pf-icon-*`) so web bindings render build-time and theme-overridden icons
// via CSS `mask-image` with zero JS icon payload and zero re-renders on theme switches.

import { iconDeclaration, tokenValue } from "@pureform/core";
import type { IconValue } from "@pureform/core/ast";
import type { CoreConfig, ThemeOverride } from "@pureform/core/types";

import { hyphenate } from "./css";

const DEFAULT_VIEW_BOX = "0 0 24 24";

const toPaths = (path: string | readonly string[]): readonly string[] =>
    typeof path === "string" ? [path] : path;

// Minimal percent-encoding for inline SVG data URIs inside CSS `url("...")`.
const encodeSvg = (svg: string): string =>
    svg
        .replaceAll("%", "%25")
        .replaceAll('"', "%22")
        .replaceAll("'", "%27")
        .replaceAll("#", "%23")
        .replaceAll("<", "%3C")
        .replaceAll(">", "%3E")
        .replaceAll("\r\n", " ")
        .replaceAll("\n", " ")
        .replaceAll("\r", " ");

/** Format SVG path(s) and viewBox as a CSS `url("data:image/svg+xml,...")` value. */
export const svgDataUri = (
    path: string | readonly string[],
    viewBox: string = DEFAULT_VIEW_BOX,
): string => {
    const body = toPaths(path)
        .map((d) => `<path d="${d}"/>`)
        .join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`;
    return `url("data:image/svg+xml,${encodeSvg(svg)}")`;
};

/** CSS custom property name for a semantic icon in `CoreConfig.icons`.
 *  Uses the disjoint `icon-s-` namespace so semantic names never collide with component roles
 *  (`icon-c-`) or filled variants (`icon-sf-` / `icon-cf-`). */
export const iconVarName = (name: string, tokenPrefix?: string): string =>
    `--${tokenPrefix || "pf"}-icon-s-${hyphenate(name)}`;

/** CSS custom property name for the filled variant of a semantic icon. */
export const filledIconVarName = (name: string, tokenPrefix?: string): string =>
    `--${tokenPrefix || "pf"}-icon-sf-${hyphenate(name)}`;

/** CSS custom property name for a component's icon role.
 *  Uses the disjoint `icon-c-` namespace with `--` separating component and role. */
export const componentIconVarName = (
    component: string,
    role: string,
    tokenPrefix?: string,
): string =>
    `--${tokenPrefix || "pf"}-icon-c-${hyphenate(component)}--${hyphenate(role)}`;

/** CSS custom property name for the filled variant of a component's icon role. */
export const componentFilledIconVarName = (
    component: string,
    role: string,
    tokenPrefix?: string,
): string =>
    `--${tokenPrefix || "pf"}-icon-cf-${hyphenate(component)}--${hyphenate(role)}`;

/** Manifest of icon custom properties emitted into CSS, so web bindings only render CSS mask
 *  spans for icons actually declared in the config and fall back to built-in SVGs for others. */
export interface CssIconManifest {
    readonly semantic?: readonly string[] | undefined;
    readonly components?:
        | Readonly<Record<string, readonly string[]>>
        | undefined;
}

/** Collect the semantic icon names and per-component icon roles declared anywhere in `config`
 *  (base or named themes), sorted deterministically. Returns `undefined` when no icons exist. */
export const collectCssIconManifest = (
    config: CoreConfig,
): CssIconManifest | undefined => {
    const semanticSet = new Set<string>(Object.keys(config.icons ?? {}));
    const componentMap = new Map<string, Set<string>>();
    const addComponentRoles = (
        component: string,
        icons: Readonly<Record<string, unknown>> | undefined,
    ) => {
        if (!icons) return;
        const keys = Object.keys(icons);
        if (keys.length === 0) return;
        let set = componentMap.get(component);
        if (!set) {
            set = new Set<string>();
            componentMap.set(component, set);
        }
        for (const role of keys) set.add(role);
    };
    for (const [cmp, spec] of Object.entries(config.components)) {
        addComponentRoles(cmp, spec.icons);
    }
    for (const theme of Object.values(config.themes ?? {})) {
        for (const name of Object.keys(theme.icons ?? {})) {
            semanticSet.add(name);
        }
        for (const [cmp, compOverride] of Object.entries(
            theme.components ?? {},
        )) {
            addComponentRoles(cmp, compOverride.icons);
        }
    }
    if (semanticSet.size === 0 && componentMap.size === 0) return undefined;
    const semantic = semanticSet.size > 0 ? [...semanticSet].sort() : undefined;
    const components: Record<string, readonly string[]> = Object.fromEntries(
        [...componentMap.keys()]
            .sort()
            .map((cmp) => [cmp, [...componentMap.get(cmp)!].sort()]),
    );
    return {
        ...(semantic ? { semantic } : {}),
        ...(componentMap.size > 0 ? { components } : {}),
    };
};

/** Whether a config declares any semantic icons or component icon roles (in base or named themes). */
export const hasConfigIcons = (config: CoreConfig): boolean =>
    (config.icons !== undefined && Object.keys(config.icons).length > 0) ||
    Object.values(config.components).some(
        (spec) =>
            spec.icons !== undefined && Object.keys(spec.icons).length > 0,
    ) ||
    Object.values(config.themes ?? {}).some(
        (theme) =>
            (theme.icons !== undefined &&
                Object.keys(theme.icons).length > 0) ||
            Object.values(theme.components ?? {}).some(
                (compOverride) =>
                    compOverride.icons !== undefined &&
                    Object.keys(compOverride.icons).length > 0,
            ),
    );

const emitIconValue = (
    target: Record<string, string>,
    varName: string,
    filledVarName: string,
    value: IconValue,
    tokenPrefix: string | undefined,
    isThemeOverride: boolean,
): void => {
    if (value.type === "iconRef") {
        const refVar = iconVarName(value.name, tokenPrefix);
        const refFilledVar = filledIconVarName(value.name, tokenPrefix);
        target[varName] = `var(${refVar})`;
        target[filledVarName] = `var(${refFilledVar}, var(${refVar}))`;
        return;
    }
    target[varName] = svgDataUri(value.path, value.viewBox);
    if (value.filledPath !== undefined) {
        target[filledVarName] = svgDataUri(value.filledPath, value.viewBox);
    } else if (isThemeOverride) {
        // Prevent `:root`'s filled custom property from leaking when a theme overrides an icon
        // with a single-path `IconNode`.
        target[filledVarName] = `var(${varName})`;
    }
};

/** Compile base `CoreConfig.icons` and every component's `icons` into CSS custom property
 *  declarations for `:root`. */
export const compileIconVars = (
    config: CoreConfig,
    tokenPrefix?: string,
): Record<string, string> => {
    const vars: Record<string, string> = {};
    for (const [name, entry] of Object.entries(config.icons ?? {})) {
        const value = tokenValue(entry);
        emitIconValue(
            vars,
            iconVarName(name, tokenPrefix),
            filledIconVarName(name, tokenPrefix),
            value,
            tokenPrefix,
            false,
        );
    }
    for (const [cmp, spec] of Object.entries(config.components)) {
        for (const [role, entry] of Object.entries(spec.icons ?? {})) {
            const decl = iconDeclaration(entry);
            emitIconValue(
                vars,
                componentIconVarName(cmp, role, tokenPrefix),
                componentFilledIconVarName(cmp, role, tokenPrefix),
                decl.value,
                tokenPrefix,
                false,
            );
        }
    }
    return vars;
};

/** Compile a named `ThemeOverride`'s `icons` and per-component `icons` into CSS custom property
 *  declarations for `[<themeAttribute>="<name>"]`. Re-declares any semantic aliases or component
 *  `iconRef` entries in `config` whose transitive target is overridden by `override.icons`, because
 *  CSS substitutes `var(...)` at computed-value time on `:root` rather than re-evaluating on
 *  descendants. */
export const compileThemeIconVars = (
    override: ThemeOverride,
    config: CoreConfig,
    tokenPrefix?: string,
): Record<string, string> => {
    const vars: Record<string, string> = {};
    const overrideIcons = override.icons ?? {};
    for (const [name, entry] of Object.entries(overrideIcons)) {
        const value = tokenValue(entry);
        emitIconValue(
            vars,
            iconVarName(name, tokenPrefix),
            filledIconVarName(name, tokenPrefix),
            value,
            tokenPrefix,
            true,
        );
    }

    // Find every semantic icon transitively affected by `override.icons`.
    const affectedSemantic = new Set<string>(Object.keys(overrideIcons));
    if (affectedSemantic.size > 0 && config.icons) {
        let changed = true;
        while (changed) {
            changed = false;
            for (const [name, entry] of Object.entries(config.icons)) {
                if (affectedSemantic.has(name)) continue;
                const value = tokenValue(entry);
                if (
                    value.type === "iconRef" &&
                    affectedSemantic.has(value.name)
                ) {
                    affectedSemantic.add(name);
                    emitIconValue(
                        vars,
                        iconVarName(name, tokenPrefix),
                        filledIconVarName(name, tokenPrefix),
                        value,
                        tokenPrefix,
                        true,
                    );
                    changed = true;
                }
            }
        }
    }

    for (const [cmp, compOverride] of Object.entries(
        override.components ?? {},
    )) {
        for (const [role, entry] of Object.entries(compOverride.icons ?? {})) {
            const decl = iconDeclaration(entry);
            emitIconValue(
                vars,
                componentIconVarName(cmp, role, tokenPrefix),
                componentFilledIconVarName(cmp, role, tokenPrefix),
                decl.value,
                tokenPrefix,
                true,
            );
        }
    }

    if (affectedSemantic.size > 0) {
        for (const [cmp, spec] of Object.entries(config.components)) {
            const compOverrides = override.components?.[cmp]?.icons;
            for (const [role, entry] of Object.entries(spec.icons ?? {})) {
                if (compOverrides && Object.hasOwn(compOverrides, role)) {
                    continue;
                }
                const decl = iconDeclaration(entry);
                if (
                    decl.value.type === "iconRef" &&
                    affectedSemantic.has(decl.value.name)
                ) {
                    emitIconValue(
                        vars,
                        componentIconVarName(cmp, role, tokenPrefix),
                        componentFilledIconVarName(cmp, role, tokenPrefix),
                        decl.value,
                        tokenPrefix,
                        true,
                    );
                }
            }
        }
    }

    return vars;
};

/** Base CSS rules for `[data-pf-icon]` elements: `currentColor` + `1em` + `mask-image`. */
export const ICON_BASE_RULES: Readonly<Record<string, Record<string, string>>> =
    {
        "[data-pf-icon]": {
            display: "inline-block",
            width: "1em",
            height: "1em",
            flexShrink: "0",
            backgroundColor: "currentColor",
            maskImage: "var(--pf-icon)",
            WebkitMaskImage: "var(--pf-icon)",
            maskSize: "contain",
            WebkitMaskSize: "contain",
            maskRepeat: "no-repeat",
            WebkitMaskRepeat: "no-repeat",
            maskPosition: "center",
            WebkitMaskPosition: "center",
        },
        "[data-pf-icon][data-pf-filled]": {
            maskImage: "var(--pf-icon-filled, var(--pf-icon))",
            WebkitMaskImage: "var(--pf-icon-filled, var(--pf-icon))",
        },
        "[data-pf-icon][data-pf-mirror]:dir(rtl)": {
            transform: "scaleX(-1)",
        },
    };
