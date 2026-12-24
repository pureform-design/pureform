// Reusable style primitives shared by built-in and custom component specs.

import {
    absolute,
    center,
    fontVariations,
    inlineFlex,
    isolate,
    literal,
    none,
    pct,
    platform,
    pointer,
    px,
    relative,
    row,
    scaleX,
    transform,
    translate,
    transparent,
    unitless,
    when,
} from "@pureform/core/ast";
import type {
    AliasNode,
    ColorValue,
    Condition,
    NumericValue,
    StyleMap,
    TransformOp,
} from "@pureform/core/ast";
import { radius, size, spacing, textStyle } from "@pureform/theme";
import type { ElevationLevel } from "@pureform/theme";

import { disabledColor } from "./colors";
import { stateTransition } from "./motion";
import { focusRing, interactiveColors, stateLayer } from "./state-layer";
import type { IndicationRef, StateLayerOptions } from "./state-layer";

/** A transparent slot centered on its parent that grows the hit area to the Material minimum
 *  without changing the visible size. */
export const touchTargetStyle: StyleMap = {
    position: absolute,
    top: pct(50),
    left: pct(50),
    transform: transform(translate(pct(-50), pct(-50))),
    minWidth: size("touchTarget"),
    minHeight: size("touchTarget"),
    width: pct(100),
    height: pct(100),
};

/** A stacking context of its own: a part inside that `stackAbove()`s its siblings stacks only
 *  against them, never against the page. Spread it on the container. */
export const isolated: StyleMap = { isolation: isolate };

/** Draws over its siblings in an `isolated` container (the list item's row over its action,
 *  the tabs' indicator over the tabs, the switch's input over its track). */
export const stackAbove = (): StyleMap => ({ zIndex: unitless(1) });

/** Material Symbols' fill axis for an icon slot: `rest` (0 or 1, a component's `iconFill`
 *  token), or `filled.fill` while `filled.on` holds, such as the current destination. Icon
 *  fonts read it; an svg icon ignores it. */
export const iconFill = (
    rest: NumericValue,
    filled?: { on: Condition | Condition[]; fill: NumericValue },
): NonNullable<StyleMap["fontVariationSettings"]> =>
    filled
        ? when(
              filled.on,
              fontVariations({ FILL: filled.fill }),
              fontVariations({ FILL: rest }),
          )
        : fontVariations({ FILL: rest });

/** An icon slot of the given size: a box that centers its content, and sets the font size so
 *  a glyph or icon-font icon fills it like an svg would. `fill` sets Material Symbols' fill
 *  axis (see `iconFill`). An icon marked `mirrored` (`data-pf-mirror` on the web) flips under
 *  `rtl`, after the slot's own `transform`, if it has one. */
export const iconBox = (
    size: NonNullable<StyleMap["width"]>,
    {
        fill,
        transform: moved = [],
    }: {
        fill?: StyleMap["fontVariationSettings"];
        transform?: TransformOp[];
    } = {},
): StyleMap => ({
    display: inlineFlex,
    alignItems: center,
    justifyContent: center,
    minWidth: size,
    width: size,
    height: size,
    fontSize: size,
    lineHeight: unitless(1),
    ...(fill ? { fontVariationSettings: fill } : {}),
    ...(moved.length > 0 ? { transform: transform(...moved) } : {}),
    states: {
        rtl: {
            states: {
                mirrored: {
                    transform: transform(...moved, scaleX(unitless(-1))),
                },
            },
        },
    },
});

/** A button inside a component with no chrome of its own: no border or padding, fully round,
 *  a pointer, and the focus ring reading `token`. `roundIconButton` adds the icon box and state
 *  layer; the secure field's visibility toggle draws only this. */
export const bareRoundButton = (token: IndicationRef): StyleMap => ({
    ...focusRing(token),
    cursor: pointer,
    borderWidth: px(0),
    paddingInlineStart: px(0),
    paddingInlineEnd: px(0),
    paddingBlockStart: px(0),
    paddingBlockEnd: px(0),
    borderRadius: radius("full"),
});

/** A round button as large as its icon box: no border or padding, the focus ring, and a state
 *  layer of `content` over nothing. The number field's steppers and the input chip's remove
 *  button; a part adds its own color, margins and disabled rule. */
export const roundIconButton = (
    token: IndicationRef,
    size: NonNullable<StyleMap["width"]>,
    {
        fill,
        content,
    }: {
        fill?: StyleMap["fontVariationSettings"];
        content: StateLayerOptions["content"];
    },
): StyleMap => ({
    ...iconBox(size, { fill }),
    ...bareRoundButton(token),
    position: relative,
    backgroundColor: stateLayer(token, { base: transparent, content }),
});

/** A root that keeps its own size where its parent would stretch it. The web's `inline-flex`
 *  root hugs its content and keeps its parent's alignment (a row's `center`); React Native has
 *  no inline flow, and a view in a column stretches across it, so there it is `fit-content`
 *  wide (Yoga's, React Native 0.88), which leaves its parent's `alignItems` to place it. Spread
 *  it before a root's own `width`. A user stretches it with `width: "100%"`, not with
 *  `alignSelf: "stretch"` alone. */
export const OWN_SIZE = {
    width: platform({ css: literal("auto") }, literal("fit-content")),
} satisfies StyleMap;

/** The root every pressable component shares: the focus ring (reading `token`, the
 *  component's indication tokens) and state transition, a positioned inline row that centers
 *  its content (the touch target sits over it), no border, a pointer, and no clicks while
 *  disabled. */
export const pressableRoot = (token: IndicationRef) =>
    ({
        ...focusRing(token),
        transition: stateTransition,
        position: relative,
        display: inlineFlex,
        flexDirection: row,
        alignItems: center,
        justifyContent: center,
        borderWidth: px(0),
        cursor: pointer,
        states: { disabled: { pointerEvents: none } },
    }) satisfies StyleMap;

/** A notification's text action (the snackbar's and the toast's): a full-round text button in
 *  `color`, `actionHeight` tall, with its state layer from the component's indication tokens. */
export const notificationAction = (
    token: IndicationRef & ((name: "actionHeight") => AliasNode),
    color: ColorValue,
) =>
    ({
        ...pressableRoot(token),
        ...interactiveColors(token, transparent, color),
        textStyle: textStyle("labelLarge"),
        height: token("actionHeight"),
        paddingInlineStart: spacing("3"),
        paddingInlineEnd: spacing("3"),
        borderRadius: radius("full"),
    }) satisfies StyleMap;

/** Components whose outlined floating label sits over its ancestor surface and needs its cutout
 *  background to match that surface's container color. */
const SURFACE_LABEL_BACKGROUND_COMPONENTS = [
    "textField",
    "textArea",
    "select",
    "autocomplete",
    "numberField",
    "tagsInput",
    "dockedDatePicker",
] as const;

/** `providedTokens` syncing every field component's `labelBackground` to a surface's container. */
export const surfaceLabelBackgrounds = (
    container: ColorValue,
): Record<string, ColorValue> =>
    Object.fromEntries(
        SURFACE_LABEL_BACKGROUND_COMPONENTS.map((name) => [
            `components.${name}.labelBackground`,
            container,
        ]),
    );

/** A Material surface: a container color, the content color drawn on it, and an elevation
 *  level. Card, menu, and dialog are surfaces. */
export const surface = (
    container: ColorValue,
    content: ColorValue,
    level: ElevationLevel | (string & {}),
    extra?: StyleMap,
): StyleMap => ({
    ...extra,
    backgroundColor: container,
    color: content,
    apply: { shadowElevation: level },
    providedTokens: {
        ...extra?.providedTokens,
        ...surfaceLabelBackgrounds(container),
    },
});

/** Merges additional `providedTokens` into a `StyleMap` without overwriting existing ones. */
export const withProvidedTokens = (
    style: StyleMap,
    tokens: NonNullable<StyleMap["providedTokens"]>,
): StyleMap => ({
    ...style,
    providedTokens: {
        ...style.providedTokens,
        ...tokens,
    },
});

/** A bare text input: the body text in the given color, and nothing else drawn, so the
 *  component around it supplies the container. Text fields, text areas, and the search bar
 *  share it. */
export const inputText = (color: ColorValue): StyleMap => ({
    textStyle: textStyle("bodyLarge"),
    width: pct(100),
    borderWidth: px(0),
    outlineStyle: none,
    backgroundColor: transparent,
    color,
    states: { disabled: { color: disabledColor("disabledContent") } },
});
