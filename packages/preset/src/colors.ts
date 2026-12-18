// Color group, fill, and disabled-color helpers for Material component specs.

import { colorMix, solid, transparent } from "@pureform/core/ast";
import type { AliasNode, ColorValue, StyleMap } from "@pureform/core/ast";
import { colorRole, opacity } from "@pureform/theme";
import type { BaseColorGroup, ColorRole } from "@pureform/theme";

import type { OutlineTokens } from "./component-tokens";
import { interactiveColors } from "./state-layer";
import type { IndicationToken } from "./state-layer";
import { capitalize } from "./utils";

/** The Material color groups a component can be tinted with through its `color` variant. */
export const COLOR_GROUPS = [
    "primary",
    "secondary",
    "tertiary",
    "success",
    "warning",
    "error",
    "info",
] as const;

export type ColorGroup = (typeof COLOR_GROUPS)[number];

/** The color groups a component offers through its `color` variant. The built-in groups by
 *  default; `pureform()` passes the palette's groups, including custom ones. */
export type ColorGroups<G extends string = string> = readonly G[];

/** The built-in groups, as a factory's default for the group names it's typed by. */
export const defaultGroups = <G extends string>() =>
    COLOR_GROUPS as ColorGroups as ColorGroups<G>;

/** The default color group. A component's base draws it through its tokens, so its `color`
 *  variant entry stays empty and the tokens keep working. */
export const DEFAULT_GROUP = "primary";

/** A Material system color from the palette, for example `sys("onPrimary")`. It reads the
 *  semantic token, so it follows the light or dark scheme. */
export const sys = <G extends string = BaseColorGroup>(
    name: ColorRole<G> | (string & {}),
): AliasNode => colorRole(name);

/** The content color drawn on a group's main color, for example `onPrimary`. */
export const on = <G extends string = BaseColorGroup>(
    name: G | `${G}Container` | (string & {}),
): AliasNode => sys(`on${capitalize(name)}`);

/** The on-surface color at one of the disabled opacities. */
export const disabledColor = (
    level: "disabledContainer" | "disabledContent",
): ColorValue => colorMix(transparent, sys("onSurface"), opacity(level));

/** A color group's four roles, for example `primary`, `onPrimary`, `primaryContainer`, and
 *  `onPrimaryContainer`. */
export const groupRoles = <G extends string = BaseColorGroup>(group: G) => ({
    main: sys<G>(group),
    on: on<G>(group),
    container: sys<G>(`${group}Container`),
    onContainer: on<G>(`${group}Container`),
});

/** A `color` variant group: an entry per group, built from that group's roles, except the
 *  default group, which the base already draws. */
export const colorVariant = <T, G extends string = BaseColorGroup>(
    groups: ColorGroups<G>,
    build: (roles: ReturnType<typeof groupRoles<G>>) => T,
): Record<G, T | Record<string, never>> =>
    Object.fromEntries(
        groups.map((group) => [
            group,
            group === DEFAULT_GROUP ? {} : build(groupRoles(group)),
        ]),
    ) as Record<G, T | Record<string, never>>;

/** How a component variant fills its container, following the Material button family. */
export type Fill = "filled" | "tonal" | "outlined" | "text" | "elevated";

/** The roles a component's group tokens point at for a color group: its main and container
 *  colors, and the content drawn on each. */
export const groupTokens = <G extends string = BaseColorGroup>(group: G) => ({
    accent: sys<G>(group),
    onAccent: on<G>(group),
    accentContainer: sys<G>(`${group}Container`),
    onAccentContainer: on<G>(`${group}Container`),
});

/** A component token naming one of a group's roles. */
export type GroupToken = keyof ReturnType<typeof groupTokens>;

/** The `color` variant group for a component with group tokens: each group points them at its
 *  roles, except the default group, which the tokens' defaults already name. `tokens` picks the
 *  group tokens a component declares (all four by default; the rating has only `accent`). */
export const colorTokenVariants = <G extends string>(
    groups: ColorGroups<G>,
    tokens: (group: G) => NonNullable<StyleMap["tokens"]> = groupTokens,
): Record<G, { root: StyleMap }> =>
    Object.fromEntries(
        groups.map((group): [G, { root: StyleMap }] => [
            group,
            {
                root: group === DEFAULT_GROUP ? {} : { tokens: tokens(group) },
            },
        ]),
    ) as Record<G, { root: StyleMap }>;

/** Container and content colors for one fill, read through the group tokens, which the
 *  `color` variant points at a group. One rule per fill then draws every group, where colors
 *  set outright would need one per fill and group. */
export const tokenFillColors = (
    fill: Fill,
    token: (name: GroupToken) => AliasNode,
): { container: ColorValue; content: ColorValue } => {
    switch (fill) {
        case "filled":
            return { container: token("accent"), content: token("onAccent") };
        case "tonal":
            return {
                container: token("accentContainer"),
                content: token("onAccentContainer"),
            };
        case "elevated":
            return {
                container: sys("surfaceContainerLow"),
                content: token("accent"),
            };
        case "outlined":
        case "text":
            return { container: transparent, content: token("accent") };
    }
};

/** Disabled colors for a fill: Material draws a disabled control in the on-surface color, with
 *  a faint container for filled styles and a faint outline for the outlined style. */
export const disabledColors = (fill: Fill): StyleMap => {
    const content = disabledColor("disabledContent");
    switch (fill) {
        case "outlined":
            return {
                backgroundColor: transparent,
                color: content,
                borderColor: disabledColor("disabledContainer"),
            };
        case "text":
            return { backgroundColor: transparent, color: content };
        default:
            return {
                backgroundColor: disabledColor("disabledContainer"),
                color: content,
            };
    }
};

/** A fill's root colors read through the group tokens: its state-layered container, its
 *  content color, and its disabled colors. */
export const fillTokenColors = (
    fill: Fill,
    token: (name: GroupToken | IndicationToken) => AliasNode,
): StyleMap => {
    const { container, content } = tokenFillColors(fill, token);
    return {
        ...interactiveColors(token, container, content),
        states: { disabled: disabledColors(fill) },
    };
};

/** Resting and hovered elevation per fill, as Material specifies for buttons. */
export const fillElevation = (fill: Fill): StyleMap => {
    switch (fill) {
        case "elevated":
            return {
                apply: { shadowElevation: "level1" },
                states: { hover: { apply: { shadowElevation: "level2" } } },
            };
        case "filled":
        case "tonal":
            return {
                apply: { shadowElevation: "level0" },
                states: { hover: { apply: { shadowElevation: "level1" } } },
            };
        default:
            return {};
    }
};

/** The variant-level root style for a fill: its outline and elevation. Its colors come from
 *  `fillTokenColors`. */
export const fillVariant = (
    fill: Fill,
    ref: (token: OutlineTokens) => AliasNode,
): { root: StyleMap } => {
    const elevation = fillElevation(fill);
    const outline: StyleMap =
        fill === "outlined"
            ? {
                  borderWidth: ref("outlineWidth"),
                  borderStyle: solid,
                  borderColor: ref("outlineColor"),
              }
            : {};
    return {
        root: {
            ...outline,
            ...elevation,
            states: {
                ...elevation.states,
                disabled: elevation.apply
                    ? { apply: { shadowElevation: "level0" } }
                    : {},
            },
        },
    };
};
