// State layers: the Material way of showing interaction on a surface.
//
// Hovering, focusing, or pressing a component tints its container with its own content color
// at a small opacity. Core has no notion of this; it only offers `colorMix` and conditional
// values. `stateLayer()` composes those into a background color.
//
// The opacities, and the focus indicator's thickness, offset, and color, are the component's
// indication tokens. Each defaults to the theme's value, so a theme strengthens or softens every
// component at once, and a component's own tokens (an indication on one component) change only
// that component.
//
// Where the focus indicator sits is a theme-level choice, not a component's: a theme's state
// provider (`materialState(..., { focusRing: "inset" })`) moves the outer offset inside the
// element, and every component's focus part follows through its `focusIndicatorOuterOffset`.

import { colorMix, dynamic, none, slot, solid, when } from "@pureform/core/ast";
import type {
    AliasNode,
    ColorValue,
    Condition,
    ConditionalNode,
    SlotCondition,
    StyleMap,
    ValueNode,
} from "@pureform/core/ast";
import { colorRole, focusIndicator, opacity } from "@pureform/theme";

export type { FocusRing } from "@pureform/material";

/** The indication tokens every interactive component has: the state layer's opacity per state,
 *  and the focus indicator's thickness, outer offset, and color. */
export type IndicationToken =
    | "stateHoverOpacity"
    | "stateFocusOpacity"
    | "statePressedOpacity"
    | "stateDraggedOpacity"
    | "focusIndicatorThickness"
    | "focusIndicatorOuterOffset"
    | "focusIndicatorColor";

/** Each indication token's default: the theme's state opacities and focus indicator lengths,
 *  and the secondary color. Roots reset their instance indication values, falling back to
 *  inherited component overrides and then these defaults, without inheriting parent instances. */
export const INDICATION_TOKENS = {
    stateHoverOpacity: opacity("stateHover"),
    stateFocusOpacity: opacity("stateFocus"),
    statePressedOpacity: opacity("statePressed"),
    stateDraggedOpacity: opacity("stateDragged"),
    focusIndicatorThickness: focusIndicator("focusIndicatorThickness"),
    focusIndicatorOuterOffset: focusIndicator("focusIndicatorOuterOffset"),
    focusIndicatorColor: colorRole("secondary"),
} as const satisfies Record<IndicationToken, ValueNode>;

/** Reads a component's indication tokens: its recipe's `token` helper, or its tokens' `ref`. */
export type IndicationRef = (token: IndicationToken) => AliasNode;

/** The theme's values themselves, for a surface outside any component's tokens. */
export const themeIndication: IndicationRef = (token) =>
    INDICATION_TOKENS[token];

export interface StateLayerOptions {
    /** The container color the layer tints. */
    base: ColorValue;
    /** The color drawn over the container, usually the component's content color. */
    content: ColorValue;
}

/** The opacity token each state's tint reads. */
export const STATE_LAYER_OPACITY = {
    hover: "stateHoverOpacity",
    focus: "stateFocusOpacity",
    pressed: "statePressedOpacity",
    dragged: "stateDraggedOpacity",
} as const satisfies Record<string, IndicationToken>;

/** A background color that tints `base` with `content` on hover, keyboard focus, press, and
 *  drag, at the opacities `token` reads (the component's indication tokens). Panda writes the
 *  later rules after the earlier ones, so a pressed component shows the press tint while the
 *  pointer is over it, and a dragged one shows the drag tint. Drag code marks the element with
 *  `data-pf-dragging`. */
export const stateLayer = (
    token: IndicationRef,
    { base, content }: StateLayerOptions,
): ConditionalNode => {
    const tint = (state: keyof typeof STATE_LAYER_OPACITY) =>
        colorMix(base, content, token(STATE_LAYER_OPACITY[state]));
    return when()
        .on("hover", tint("hover"))
        .on("focusVisible", tint("focus"))
        .on("pressed", tint("pressed"))
        .on("dragged", tint("dragged"))
        .else(base);
};

/** Reset instance indication values without shadowing inherited component/theme overrides.
 *  The ripple reads the surface's pressed opacity, below its own explicit opacity override. */
export const indicationRoot = (ref: IndicationRef): StyleMap => ({
    tokens: Object.fromEntries(
        Object.entries(INDICATION_TOKENS).map(([token, value]) => [
            `indication.${token}`,
            dynamic(ref(token as IndicationToken).path, value),
        ]),
    ),
    providedTokens: {
        "components.ripple.surfaceOpacity": ref("statePressedOpacity"),
    },
});

/** Container and content colors for an interactive surface: the container takes a state layer
 *  of the content color, at the opacities `token` reads, and the content stays as given. */
export const interactiveColors = (
    token: IndicationRef,
    container: ColorValue,
    content: ColorValue,
): StyleMap => ({
    backgroundColor: stateLayer(token, { base: container, content }),
    color: content,
});

/** Material's focus indicator: a ring of the focus indicator's thickness and color, its outer
 *  offset outside the element (by default the theme's 3px, secondary, and 2px), shown while
 *  `focused` holds (keyboard focus by default). `token` reads the component's indication
 *  tokens. It replaces the browser's own outline, and is drawn with `outline`, so it never
 *  moves anything. */
export const focusRing = (
    token: IndicationRef,
    focused: Condition | Condition[] = "focusVisible",
): StyleMap => ({
    outlineStyle: when(focused, solid, none),
    outlineWidth: token("focusIndicatorThickness"),
    outlineColor: token("focusIndicatorColor"),
    outlineOffset: token("focusIndicatorOuterOffset"),
});

/** A state layer that follows another slot: `base` tinted with `content` while `slotName` is
 *  hovered, focused, or pressed, at the opacities `token` reads (the component's indication
 *  tokens). `selected` gives the colors once a state such as `checked` or `selected` holds: its
 *  tint color, its container if it fills, and its container while disabled if that differs. A
 *  disabled slot shows no tint. */
export const slotStateLayer = <S extends string = string>(
    token: IndicationRef,
    slotName: S,
    rest: { base: ColorValue; content: ColorValue; disabled?: ColorValue },
    selected?: {
        state: SlotCondition;
        base?: ColorValue;
        content: ColorValue;
        disabled?: ColorValue;
    },
) => {
    const layer = when();
    for (const [state, level] of [
        ["hover", STATE_LAYER_OPACITY.hover],
        ["focusVisibleWithin", STATE_LAYER_OPACITY.focus],
        ["pressed", STATE_LAYER_OPACITY.pressed],
    ] as const) {
        const condition = slot(slotName, state);
        layer.on(condition, colorMix(rest.base, rest.content, token(level)));
        if (selected) {
            layer.on(
                [selected.state, condition],
                colorMix(
                    selected.base ?? rest.base,
                    selected.content,
                    token(level),
                ),
            );
        }
    }
    if (selected?.base) layer.on(selected.state, selected.base);
    layer.on(slot(slotName, "disabled"), rest.disabled ?? rest.base);
    if (selected) {
        layer.on(
            [selected.state, slot(slotName, "disabled")],
            selected.disabled ?? selected.base ?? rest.disabled ?? rest.base,
        );
    }
    return layer.else(rest.base);
};
