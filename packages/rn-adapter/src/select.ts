// Pick a component's styles for its variants and state.
//
// Layers order the entries as the CSS adapter's cascade layers do (base, variants, compound
// variants), and within a layer a rule's specificity and then its order decide, as selectors
// do. Inherited properties then pass from each slot to its children, which CSS does and React
// Native doesn't outside nested text.

import { dropShadows } from "./geometry";
import type { ComponentStyles } from "./lower";
import { compositeOver, formatColor, parseColor } from "./rgba";
import { composeIndividualTransforms } from "./transform";
import {
    ANIMATION,
    DROP_SHADOW,
    ICON_FILL,
    PROVIDED,
    ROTATE,
    SCALE,
    SHAPE,
    TINT,
    TOKEN,
    TRANSITION,
    TRANSLATE,
    isPercentOffset,
} from "./values";
import type {
    Animation,
    Concrete,
    GradientValue,
    ShapeValue,
    ThemeValues,
    Transition,
    Value,
} from "./values";

/** A component's state. Pressable reports the interaction states, props the rest. */
export interface State {
    hover?: boolean;
    focus?: boolean;
    focusVisible?: boolean;
    pressed?: boolean;
    active?: boolean;
    dragged?: boolean;
    disabled?: boolean;
    selected?: boolean;
    checked?: boolean;
    indeterminate?: boolean;
    invalid?: boolean;
    readOnly?: boolean;
    filled?: boolean;
    expanded?: boolean;
    /** A column header sorted descending. */
    descending?: boolean;
    /** An icon that points, which flips under `rtl`. */
    mirrored?: boolean;
    /** A part that doesn't fit where it usually sits (a slider's inset icon on a short track). */
    overflowing?: boolean;
    reducedMotion?: boolean;
    rtl?: boolean;
    /** The color scheme, for styles that switch on it rather than through tokens. */
    scheme?: "light" | "dark";
    /** The window's width, for viewport conditions. Without it, none of them hold. */
    width?: number;
    /** The widths of the containers around the component, for container conditions: the
     *  nearest under `""`, and named ones by name. A condition on a container without a width
     *  doesn't hold. */
    containers?: Record<string, number>;
    /** Whether the app draws with SVG, for shapes and gradients. Without it, components take
     *  their rounded fallback and gradients drop. */
    svg?: boolean;
}

/** What a slot draws with SVG, under its content: its fill color clipped to its shape, where
 *  it has one, and a gradient over it. */
export interface Drawing {
    shape?: ShapeValue;
    /** The fill under the gradient, moved off the view's background to follow the shape. */
    fill?: string;
    gradient?: GradientValue;
    /** How a change of shape morphs, and a change of fill blends, where they transition. */
    transitions?: { shape?: Transition; fill?: Transition };
    /** A keyframe animation's shapes, which the drawing morphs through as the slot's other
     *  keyframes run (the loading indicator's): its timing, each frame's shape at its offset. */
    keyframes?: ShapeKeyframes;
}

/** The shapes of a slot's keyframe animation, with its timing. */
export interface ShapeKeyframes extends Omit<
    Animation,
    "frames" | "name" | "spring"
> {
    readonly frames: readonly {
        readonly offset: number;
        readonly shape: ShapeValue;
    }[];
}

export type Style = Record<string, Value>;

/** Properties CSS passes from an element to its children. */
const INHERITED = [
    "color",
    "fontFamily",
    "fontSize",
    "fontStyle",
    "fontWeight",
    "letterSpacing",
    "lineHeight",
    "textAlign",
    "textTransform",
];

const activeStates = (state: State): Set<string> => {
    const active = new Set<string>();
    for (const [name, on] of Object.entries(state)) {
        if (on === true) active.add(name);
    }
    if (state.scheme) active.add(state.scheme);
    if (state.rtl !== undefined) active.add(state.rtl ? "rtl" : "ltr");
    return active;
};

/** A condition on the window's width or a container's. */
export const BOUND = /^(width|container(?:@(.+?))?)(>=|<=|<)(-?[\d.]+)$/;

/** Whether a condition holds: one of the component's states, or a bound on the window's
 *  width or a container's (`width>=600`, `container@sidebar<400`). */
export const holds = (name: string, active: Set<string>, state: State) => {
    const bound = BOUND.exec(name);
    if (!bound) return active.has(name);
    const width =
        bound[1] === "width" ? state.width : state.containers?.[bound[2] ?? ""];
    if (width === undefined) return false;
    const n = Number(bound[4]);
    return bound[3] === ">="
        ? width >= n
        : bound[3] === "<="
          ? width <= n
          : width < n;
};

const INSET_MARGIN: Record<string, string> = {
    top: "marginTop",
    bottom: "marginBottom",
    left: "marginLeft",
    right: "marginRight",
    start: "marginStart",
    end: "marginEnd",
};

// Turn what CSS reads differently into React Native's terms: `none` line styles (no line),
// a tint layered over the background, a line height relative to the font size, no shadow,
// a flex box's direction, and an outline over its neighbors.
const settle = (style: Style, svg: boolean): Style => {
    // A drop shadow follows what's drawn. With SVG drawing the shapes, that's a filter, which
    // React Native draws on Android and the web; without, the box is what's drawn.
    const drop = style[DROP_SHADOW];
    delete style[DROP_SHADOW];
    if (typeof drop === "string" && drop !== "none") {
        if (svg) style.filter = dropShadows(drop);
        else {
            const own = style.boxShadow;
            style.boxShadow =
                typeof own === "string" && own !== "none"
                    ? `${own}, ${drop}`
                    : drop;
        }
    }
    const tint = style[TINT];
    if (typeof tint === "string") {
        const below = style.backgroundColor;
        style.backgroundColor = formatColor(
            compositeOver(
                parseColor(tint),
                parseColor(typeof below === "string" ? below : "transparent"),
            ),
        );
    }
    delete style[TINT];
    const { lineHeight, fontSize } = style;
    if (typeof lineHeight === "string" && lineHeight.endsWith("x")) {
        if (typeof fontSize === "number") {
            style.lineHeight = Number.parseFloat(lineHeight) * fontSize;
        } else {
            delete style.lineHeight;
        }
    }
    if (style.boxShadow === "none") delete style.boxShadow;
    // A percentage plus pixels: on an inset, the pixels go to its margin, which Yoga adds to an
    // absolute position. Elsewhere React Native has no sum for it, and the percentage stays.
    for (const [property, value] of Object.entries(style)) {
        if (!isPercentOffset(value)) continue;
        style[property] = `${value.percent}%`;
        const margin = INSET_MARGIN[property];
        if (margin) {
            const own = style[margin];
            style[margin] = (typeof own === "number" ? own : 0) + value.offset;
        }
    }
    // A CSS flex box runs in a row unless told otherwise, and React Native's in a column.
    // Only a slot that asks for flex gets the row: CSS stacks a block's children, as React
    // Native's column does.
    if (style.display === "flex" && style.flexDirection === undefined) {
        style.flexDirection = "row";
    }
    for (const [line, width] of [
        ["outlineStyle", "outlineWidth"],
        ["borderStyle", "borderWidth"],
    ] as const) {
        if (style[line] === "none") {
            delete style[line];
            style[width] = 0;
        }
    }
    // A solid outline of no width, not none: React Native has no none, and an outline left
    // unset lets a browser draw its own focus ring, which ignores the width.
    if (style.outlineWidth === 0 && style.outlineStyle === undefined) {
        style.outlineStyle = "solid";
    }
    // CSS paints outlines over everything beside them, and React Native Web layers each view
    // over the ones before it, which would cover a focus ring's far side.
    if (
        style.outlineStyle !== undefined &&
        typeof style.outlineWidth === "number" &&
        style.outlineWidth > 0 &&
        style.zIndex === undefined
    ) {
        style.zIndex = 1;
    }
    // Compose individual CSS transform properties (`translate`, `rotate`, `scale`) into
    // React Native's `transform` array in CSS spec order before `transform`.
    composeIndividualTransforms(style);
    return style;
};

/** A component's styles per slot for variants and state, and each slot's transitions. */
export interface Selected {
    styles: Record<string, Style>;
    transitions: Record<string, Transition[]>;
    /** Each slot's keyframe animation, where it has one. */
    animations: Record<string, Animation>;
    /** Each slot's parent slot, where it has one. */
    parents: Record<string, string>;
    /** What each slot draws with SVG, where it draws anything. Only with the `svg` state. */
    drawings: Record<string, Drawing>;
    /** The tokens the selected styles set, by key. Styles reading them follow only once the
     *  component is resolved again with them, as `useComponentState` does. */
    tokens: ThemeValues;
    /** The tokens each slot provides to the components inside it, by slot, then key
     *  (`components.iconButton.accent`), resolved here (component-architecture.md §5.5), where
     *  a slot provides any. */
    providedTokens: Record<string, ThemeValues>;
    /** Each icon slot's fill, Material Symbols' `FILL` axis (1 draws the icon filled), where it
     *  sets one. */
    iconFills: Record<string, number>;
}

// Each slot's rules that apply, merged in cascade order: by layer, then specificity, then
// source order.
const cascade = (
    component: ComponentStyles<Value>,
    variants: Record<string, string | boolean | undefined>,
    state: State,
): Record<string, Style> => {
    const chosen: Record<string, string> = { ...component.defaultVariants };
    for (const [group, value] of Object.entries(variants)) {
        if (value !== undefined) chosen[group] = String(value);
    }
    const active = activeStates(state);
    const styles: Record<string, Style> = {};
    for (const layer of [0, 1, 2] as const) {
        const bySlot = new Map<
            string,
            { specificity: number; style: Style }[]
        >();
        for (const entry of component.entries) {
            if (entry.layer !== layer) continue;
            if (!Object.entries(entry.match).every(([g, v]) => chosen[g] === v))
                continue;
            const list = bySlot.get(entry.slot) ?? [];
            for (const rule of entry.rules) {
                if (rule.when.every((s) => holds(s, active, state)))
                    list.push(rule);
            }
            bySlot.set(entry.slot, list);
        }
        for (const [slot, list] of bySlot) {
            // A stable sort keeps the order among rules of equal specificity.
            list.sort((a, b) => a.specificity - b.specificity);
            styles[slot] = Object.assign(
                styles[slot] ?? {},
                ...list.map((r) => r.style),
            );
        }
    }
    return styles;
};

/** The tokens a selection's styles set, by key, as their templates give them: unevaluated, for
 *  evaluating together (`withSetTokens`), since one may read another. */
export const setTokens = (
    component: ComponentStyles<Value>,
    variants: Record<string, string | boolean | undefined> = {},
    state: State = {},
): Record<string, Value> => {
    const tokens: Record<string, Value> = {};
    for (const style of Object.values(cascade(component, variants, state))) {
        for (const property of Object.keys(style)) {
            if (property.startsWith(TOKEN))
                tokens[property.slice(TOKEN.length)] = style[property] as Value;
        }
    }
    return tokens;
};

/** A component's style per slot (or its one style under `""`, without slots) for variants and
 *  state. */
export const select = (
    component: ComponentStyles<Value>,
    variants: Record<string, string | boolean | undefined> = {},
    state: State = {},
): Record<string, Style> =>
    selectWithTransitions(component, variants, state).styles;

/** As `select`, with each slot's transitions beside its style. */
export const selectWithTransitions = (
    component: ComponentStyles<Value>,
    variants: Record<string, string | boolean | undefined> = {},
    state: State = {},
): Selected => {
    const styles = cascade(component, variants, state);
    for (const slot of component.slots ?? [""]) styles[slot] ??= {};
    // Parents before children: walk the structure from the slots no one contains.
    const structure = component.structure ?? {};
    const children = new Set(Object.values(structure).flat());
    const visit = (slot: string) => {
        for (const child of structure[slot] ?? []) {
            const own = styles[child]!;
            // A CSS flex item shrinks to fit unless told otherwise, and React Native's doesn't.
            if (
                styles[slot]!.display === "flex" &&
                own.flexShrink === undefined &&
                own.flex === undefined
            ) {
                own.flexShrink = 1;
            }
            for (const property of INHERITED) {
                if (
                    own[property] === undefined &&
                    styles[slot]![property] !== undefined
                ) {
                    own[property] = styles[slot]![property]!;
                }
            }
            visit(child);
        }
    };
    for (const slot of Object.keys(styles))
        if (!children.has(slot)) visit(slot);
    const transitions: Record<string, Transition[]> = {};
    const animations: Record<string, Animation> = {};
    const drawings: Record<string, Drawing> = {};
    const tokens: ThemeValues = {};
    const providedTokens: Record<string, ThemeValues> = {};
    const iconFills: Record<string, number> = {};
    for (const [slot, style] of Object.entries(styles)) {
        const fill = style[ICON_FILL];
        delete style[ICON_FILL];
        if (typeof fill === "number") iconFills[slot] = fill;
        for (const property of Object.keys(style)) {
            if (property.startsWith(PROVIDED)) {
                (providedTokens[slot] ??= {})[property.slice(PROVIDED.length)] =
                    style[property] as Concrete;
                delete style[property];
                continue;
            }
            if (!property.startsWith(TOKEN)) continue;
            tokens[property.slice(TOKEN.length)] = style[property] as Concrete;
            delete style[property];
        }
        const own = style[TRANSITION];
        delete style[TRANSITION];
        const animation = style[ANIMATION];
        delete style[ANIMATION];
        if (
            typeof animation === "object" &&
            animation !== null &&
            !Array.isArray(animation)
        ) {
            const anim = animation as unknown as Animation;
            const hasFrameTransform = anim.frames.some(
                (frame) =>
                    frame.style[TRANSLATE] !== undefined ||
                    frame.style[ROTATE] !== undefined ||
                    frame.style[SCALE] !== undefined ||
                    frame.style.transform !== undefined,
            );
            const isTwoAxisScale = (value: unknown): boolean =>
                typeof value === "string" &&
                value !== "none" &&
                /\s/.test(value.trim());
            const expandTwoAxisScale = (value: Value): Value => {
                if (typeof value === "number") return `${value} ${value}`;
                if (typeof value === "string") {
                    const trimmed = value.trim();
                    if (trimmed && trimmed !== "none" && !/\s/.test(trimmed))
                        return `${trimmed} ${trimmed}`;
                }
                return value;
            };
            const rotateAxisOf = (value: unknown): string | undefined => {
                if (typeof value !== "string" || value === "none")
                    return undefined;
                const parts = value.trim().split(/\s+/).filter(Boolean);
                if (parts.length === 2) {
                    const axis = parts[0]!.toLowerCase();
                    if (axis === "x" || axis === "y" || axis === "z")
                        return axis;
                }
                return "";
            };
            const normalizeZAxis = (
                value: Value,
                targetAxis: string,
            ): Value => {
                if (typeof value !== "string" || value === "none") return value;
                const parts = value.trim().split(/\s+/).filter(Boolean);
                if (
                    targetAxis === "" &&
                    parts.length === 2 &&
                    parts[0]!.toLowerCase() === "z"
                ) {
                    return parts[1]!;
                }
                if (targetAxis === "z" && parts.length === 1) {
                    return `z ${parts[0]!}`;
                }
                return value;
            };
            const isActiveIndividual = (value: unknown): boolean =>
                value !== undefined && value !== "none";
            const twoAxisScale =
                isTwoAxisScale(style[SCALE]) ||
                anim.frames.some((f) => isTwoAxisScale(f.style[SCALE]));
            const identityScale: Value = twoAxisScale ? "1 1" : "1";
            // Keep base and keyframe transform arrays aligned at every index whenever frames
            // contain transforms (even when the base has none), replacing `none` with identity
            // ops of the same shape so `channels` and `useKeyframes` never drop or misalign ops.
            const needTranslate =
                hasFrameTransform &&
                (isActiveIndividual(style[TRANSLATE]) ||
                    anim.frames.some((f) =>
                        isActiveIndividual(f.style[TRANSLATE]),
                    ));
            const needRotate =
                hasFrameTransform &&
                (isActiveIndividual(style[ROTATE]) ||
                    anim.frames.some((f) =>
                        isActiveIndividual(f.style[ROTATE]),
                    ));
            const needScale =
                hasFrameTransform &&
                (isActiveIndividual(style[SCALE]) ||
                    anim.frames.some((f) =>
                        isActiveIndividual(f.style[SCALE]),
                    ));
            const frameRotateAxis = anim.frames
                .map((f) => rotateAxisOf(f.style[ROTATE]))
                .find((axis) => axis !== undefined);
            const rawBaseRotateAxis = rotateAxisOf(style[ROTATE]);
            // Treat 2D `rotate: <angle>` and 3D `rotate: z <angle>` as the same Z axis.
            const equivalentZAxis =
                (rawBaseRotateAxis === "z" && frameRotateAxis === "") ||
                (rawBaseRotateAxis === "" && frameRotateAxis === "z");
            if (equivalentZAxis && style[ROTATE] !== undefined) {
                style[ROTATE] = normalizeZAxis(style[ROTATE], frameRotateAxis!);
            }
            const baseRotateAxis = rotateAxisOf(style[ROTATE]);
            const rotateAxis = frameRotateAxis ?? baseRotateAxis ?? "";
            const rotateAxisMismatch =
                frameRotateAxis !== undefined &&
                baseRotateAxis !== undefined &&
                frameRotateAxis !== baseRotateAxis;
            const identityRotate: Value = rotateAxis
                ? `${rotateAxis} 0deg`
                : "0deg";
            const baseIdentityRotate: Value = baseRotateAxis
                ? `${baseRotateAxis} 0deg`
                : "0deg";
            // When base and frames rotate on different axes AND an endpoint/frame omits `rotate`,
            // represent both axes as two aligned transform ops (`[baseAxis, frameAxis]`) so
            // implicit endpoints preserve the base orientation while animating smoothly to the
            // frame's target axis.
            const hasImplicitRotate =
                rotateAxisMismatch &&
                (anim.frames[0]?.offset !== 0 ||
                    anim.frames.at(-1)?.offset !== 1 ||
                    anim.frames.some((f) => f.style[ROTATE] === undefined));
            const dualRotate = rotateAxisMismatch && hasImplicitRotate;
            const baseRotateValue = style[ROTATE];
            if (hasFrameTransform) {
                if (
                    needTranslate &&
                    (style[TRANSLATE] === undefined ||
                        style[TRANSLATE] === "none")
                ) {
                    style[TRANSLATE] = "0px 0px";
                }
                if (
                    needRotate &&
                    (style[ROTATE] === undefined || style[ROTATE] === "none")
                ) {
                    style[ROTATE] = identityRotate;
                }
                if (needScale) {
                    if (style[SCALE] === undefined || style[SCALE] === "none") {
                        style[SCALE] = identityScale;
                    } else if (twoAxisScale) {
                        style[SCALE] = expandTwoAxisScale(style[SCALE]);
                    }
                }
            }
            const rawFrames = [...anim.frames];
            if (dualRotate) {
                if (rawFrames[0]?.offset !== 0) {
                    rawFrames.unshift({ offset: 0, style: {} });
                }
                if (rawFrames.at(-1)?.offset !== 1) {
                    rawFrames.push({ offset: 1, style: {} });
                }
            }
            const rotateIndexOffset = needTranslate ? 2 : 0;
            const opForRotate = (value: Value): Record<string, Value> => {
                const probe: Record<string, Value> = { [ROTATE]: value };
                composeIndividualTransforms(probe);
                const list = probe.transform as
                    | readonly Record<string, Value>[]
                    | undefined;
                return list?.[0] ?? { rotate: "0deg" };
            };
            const baseRotateOp =
                dualRotate && baseRotateValue !== undefined
                    ? opForRotate(baseRotateValue)
                    : undefined;
            const baseIdentityOp = dualRotate
                ? opForRotate(baseIdentityRotate)
                : undefined;
            const frameIdentityOp = dualRotate
                ? opForRotate(identityRotate)
                : undefined;
            animations[slot] = {
                ...anim,
                frames: rawFrames.map((frame) => {
                    const frameStyle = {
                        ...frame.style,
                    } as Record<string, Value>;
                    const rawFrameRotate = frameStyle[ROTATE];
                    if (hasFrameTransform) {
                        if (needTranslate) {
                            if (frameStyle[TRANSLATE] === "none") {
                                frameStyle[TRANSLATE] = "0px 0px";
                            } else if (
                                frameStyle[TRANSLATE] === undefined &&
                                style[TRANSLATE] !== undefined
                            ) {
                                frameStyle[TRANSLATE] = style[TRANSLATE];
                            }
                        }
                        if (needRotate) {
                            if (dualRotate) {
                                delete frameStyle[ROTATE];
                            } else if (frameStyle[ROTATE] === "none") {
                                frameStyle[ROTATE] = identityRotate;
                            } else if (
                                frameStyle[ROTATE] === undefined &&
                                style[ROTATE] !== undefined
                            ) {
                                frameStyle[ROTATE] = rotateAxisMismatch
                                    ? identityRotate
                                    : style[ROTATE];
                            } else if (
                                equivalentZAxis &&
                                frameStyle[ROTATE] !== undefined
                            ) {
                                frameStyle[ROTATE] = normalizeZAxis(
                                    frameStyle[ROTATE],
                                    frameRotateAxis!,
                                );
                            }
                        }
                        if (needScale) {
                            if (frameStyle[SCALE] === "none") {
                                frameStyle[SCALE] = identityScale;
                            } else if (
                                frameStyle[SCALE] === undefined &&
                                style[SCALE] !== undefined
                            ) {
                                frameStyle[SCALE] = style[SCALE];
                            }
                        }
                        if (
                            frameStyle.transform === undefined &&
                            style.transform !== undefined
                        ) {
                            frameStyle.transform = style.transform;
                        }
                    }
                    if (twoAxisScale && frameStyle[SCALE] !== undefined) {
                        frameStyle[SCALE] = expandTwoAxisScale(
                            frameStyle[SCALE],
                        );
                    }
                    composeIndividualTransforms(frameStyle);
                    if (
                        dualRotate &&
                        baseRotateOp &&
                        baseIdentityOp &&
                        frameIdentityOp
                    ) {
                        const ops = [
                            ...((frameStyle.transform as
                                | readonly Record<string, Value>[]
                                | undefined) ?? []),
                        ];
                        let pair: [
                            Record<string, Value>,
                            Record<string, Value>,
                        ];
                        if (rawFrameRotate === undefined) {
                            pair = [baseRotateOp, frameIdentityOp];
                        } else if (rawFrameRotate === "none") {
                            pair = [baseIdentityOp, frameIdentityOp];
                        } else if (
                            rotateAxisOf(rawFrameRotate) === baseRotateAxis
                        ) {
                            pair = [
                                opForRotate(rawFrameRotate),
                                frameIdentityOp,
                            ];
                        } else {
                            pair = [
                                baseIdentityOp,
                                opForRotate(rawFrameRotate),
                            ];
                        }
                        ops.splice(rotateIndexOffset, 0, ...pair);
                        frameStyle.transform = ops as unknown as Value;
                    }
                    return {
                        ...frame,
                        style: frameStyle as Animation["frames"][number]["style"],
                    };
                }),
            };
            if (dualRotate && baseRotateOp && frameIdentityOp) {
                delete style[ROTATE];
                composeIndividualTransforms(style);
                const baseOps = [
                    ...((style.transform as
                        | readonly Record<string, Value>[]
                        | undefined) ?? []),
                ];
                baseOps.splice(
                    rotateIndexOffset,
                    0,
                    baseRotateOp,
                    frameIdentityOp,
                );
                style.transform = baseOps as unknown as Value;
            }
        }
        transitions[slot] = Array.isArray(own)
            ? (own as unknown as Transition[])
            : [];
        const shape = style[SHAPE] as unknown as ShapeValue | undefined;
        delete style[SHAPE];
        const tint = style[TINT];
        const gradient =
            typeof tint === "object" && tint !== null && "stops" in tint
                ? (tint as unknown as GradientValue)
                : undefined;
        if (gradient) delete style[TINT];
        settle(style, state.svg === true);
        if (state.svg && (shape || gradient)) {
            const drawing: Drawing = {};
            if (shape) {
                drawing.shape = shape;
                const fill = style.backgroundColor;
                if (typeof fill === "string") drawing.fill = fill;
                delete style.backgroundColor;
                // CSS clips a box shadow away with the box.
                delete style.boxShadow;
            }
            if (gradient) drawing.gradient = gradient;
            const keyframed = animations[slot];
            const shapes = keyframed?.frames.filter(
                (frame) => frame.style[SHAPE] !== undefined,
            );
            if (shape && keyframed && shapes && shapes.length > 0) {
                const {
                    frames: _frames,
                    name: _name,
                    spring: _spring,
                    ...timing
                } = keyframed;
                drawing.keyframes = {
                    ...timing,
                    frames: shapes.map((frame) => ({
                        offset: frame.offset,
                        shape: frame.style[SHAPE] as unknown as ShapeValue,
                    })),
                };
            }
            const timed = (property: string) =>
                transitions[slot]!.find((t) => t.property === property);
            const [morph, blend] = [
                timed(SHAPE),
                shape && timed("backgroundColor"),
            ];
            if (morph || blend) {
                drawing.transitions = {
                    ...(morph ? { shape: morph } : {}),
                    ...(blend ? { fill: blend } : {}),
                };
            }
            drawings[slot] = drawing;
        }
    }
    const parents: Record<string, string> = {};
    for (const [parent, children] of Object.entries(
        component.structure ?? {},
    )) {
        for (const child of children) parents[child] = parent;
    }
    return {
        styles,
        transitions,
        animations,
        parents,
        drawings,
        tokens,
        providedTokens,
        iconFills,
    };
};
