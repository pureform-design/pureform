// `useIconStyle()`: an icon slot's size, color, and fill, for icon components that take them as
// props (`<MyIcon size={size} color={color} />`), since nothing inherits on React Native. Icon
// parts provide them from their selection; React Native has no font axes, so the fill is the
// slot's `FILL` axis that selection returns beside the style. `Glyph` draws a text glyph as an
// icon, moving with the slot's color: an animated text where the slot's style moves, plain text
// elsewhere.

import { DEFAULT_ICON_STYLE, isPresent } from "@pureform/binding-core";
import type { IconStyle } from "@pureform/binding-core";
import type { Selected, Style } from "@pureform/rn-adapter/factory";
import { createContext, useContext, useMemo } from "react";
import type { ComponentType, ReactNode } from "react";
import { Animated, Text } from "react-native";

import { nativeSlots } from "./slot-props";
import type { PartSlots } from "./slot-props";
import type { ComponentSlots } from "./styles";

interface IconPart {
    readonly icon: IconStyle;
    /** The slot's text properties, animated where they move. */
    readonly text: Record<string, unknown>;
    /** Whether any of them is animated. */
    readonly moves: boolean;
}

const IconContext = createContext<IconPart | undefined>(undefined);

// Text properties an icon slot sets on itself for its glyph, since a view passes none down.
const TEXT = [
    "color",
    "fontFamily",
    "fontSize",
    "fontWeight",
    "lineHeight",
    "letterSpacing",
];

// Typography properties a body/content View forwards to wrapped text nodes.
const BODY_TEXT = [
    ...TEXT,
    "fontStyle",
    "textAlign",
    "textDecorationLine",
    "textTransform",
];

/** The text properties of a style: what a view would pass to its text, if it did. */
export const ownText = (
    style: Record<string, unknown> | undefined,
): Record<string, unknown> =>
    Object.fromEntries(
        Object.entries(style ?? {}).filter(([key]) => TEXT.includes(key)),
    );

/** The body typography properties of a style, for text wrapped inside a container View. */
export const bodyText = (
    style: Record<string, unknown> | undefined,
): Record<string, unknown> =>
    Object.fromEntries(
        Object.entries(style ?? {}).filter(([key]) => BODY_TEXT.includes(key)),
    );

/** An icon slot's size, color, and fill from its selection. */
export const iconStyleOf = (
    style: Style | undefined,
    iconFill: number | undefined,
): IconStyle => {
    const size = style?.fontSize ?? style?.width;
    const color = style?.color;
    return {
        size: typeof size === "number" ? size : undefined,
        color: typeof color === "string" ? color : DEFAULT_ICON_STYLE.color,
        filled: iconFill === 1,
    };
};

/** Provides an icon slot's style to the icon inside it: the slot's plain `style` and
 *  `iconFill` from its selection, and its style from the engine as `motion`. A string is drawn
 *  as a `Glyph`. */
export function IconSlot(props: {
    readonly style: Style | undefined;
    readonly iconFill: number | undefined;
    readonly motion: Record<string, unknown> | undefined;
    readonly children?: ReactNode;
}): ReactNode {
    const { style, iconFill, motion } = props;
    const icon = useMemo(() => iconStyleOf(style, iconFill), [style, iconFill]);
    const value = useMemo(() => {
        const text = ownText(motion);
        return {
            icon,
            text,
            // An animated value is an object; a still one a number or a string.
            moves: Object.values(text).some(
                (value) => typeof value === "object" && value !== null,
            ),
        };
    }, [icon, motion]);
    return (
        <IconContext value={value}>
            {typeof props.children === "string" ? (
                <Glyph glyph={props.children} />
            ) : (
                props.children
            )}
        </IconContext>
    );
}

/** An icon slot of a selection, for `IconSlot`. */
export const iconSlot = (selected: Selected, slot: string) => ({
    style: selected.styles[slot],
    iconFill: selected.iconFills[slot],
});

/** Appends `{ scaleX: -1 }` to a slot style's `transform` when `mirrored` is true, so multi-icon
 *  components can flip each icon slot independently under RTL without sharing a component-level
 *  `mirrored` state across sibling icon slots. */
export const withMirror = <S,>(style: S, mirrored: boolean): S => {
    if (!mirrored) return style;
    if (Array.isArray(style)) {
        const existing = style.flatMap((entry) =>
            entry &&
            typeof entry === "object" &&
            Array.isArray((entry as { transform?: unknown }).transform)
                ? (entry as { transform: unknown[] }).transform
                : [],
        );
        return [...style, { transform: [...existing, { scaleX: -1 }] }] as S;
    }
    const base =
        style && typeof style === "object"
            ? (style as Record<string, unknown>)
            : {};
    const existing = Array.isArray(base.transform) ? base.transform : [];
    return { ...base, transform: [...existing, { scaleX: -1 }] } as S;
};

/** A component's icon parts: `(part, node, mirror)` gives the part's view, in its style and test
 *  id, holding `node` in its icon slot, or nothing without a node. A row's leading, trailing and
 *  expand icons. */
export const iconParts =
    <P extends string>(
        slots: ComponentSlots<P>,
        id: (part: P) => string,
        slot: PartSlots = nativeSlots(undefined),
        rtl = false,
    ) =>
    (part: P, node: ReactNode, mirror?: boolean): ReactNode => {
        if (!isPresent(node)) return null;
        const Slot = slots.views[part];
        const style = slots.styles[part];
        return (
            <Slot.View
                {...slot.props(part)}
                style={slot.style(
                    part,
                    withMirror(style, rtl && Boolean(mirror)),
                )}
                testID={id(part)}
            >
                <IconSlot {...iconSlot(slots.selected, part)} motion={style}>
                    {node}
                </IconSlot>
            </Slot.View>
        );
    };

/** The nearest icon slot's size in pixels, color, and whether it asks for a filled icon;
 *  `DEFAULT_ICON_STYLE` outside one. */
export function useIconStyle(): IconStyle {
    return useContext(IconContext)?.icon ?? DEFAULT_ICON_STYLE;
}

/** A text glyph standing in for an icon, in its icon slot's type and color, moving with them. A
 *  glyph holds no state, so it can change between animated and plain text as its slot does. */
export function Glyph(props: { readonly glyph: string }): ReactNode {
    const part = useContext(IconContext);
    const text = part?.text;
    const GlyphText = (part?.moves ? Animated.Text : Text) as ComponentType<
        Record<string, unknown>
    >;
    return (
        <GlyphText selectable={false} style={text}>
            {props.glyph}
        </GlyphText>
    );
}
