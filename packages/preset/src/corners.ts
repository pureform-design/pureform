// The theme's corner shape, applied to components: every style that rounds a corner also says
// how the corner curves, so one setting turns every rounded corner into a squircle or a bevel.
//
// When every theme shares a corner, it is written into the styles. When named themes differ,
// each rounded component gets a `corner` token instead, its styles read it, and each theme
// sets it, so the corner changes with the theme like any token.

import {
    add,
    alias,
    dynamic,
    min,
    mul,
    pct,
    slot,
    sub,
    unitless,
    when,
} from "@pureform/core/ast";
import type {
    CornerShapeKeyword,
    KeywordNode,
    NumericValue,
    RefNode,
    StyleMap,
    ValueNode,
} from "@pureform/core/ast";
import type { CoreConfig } from "@pureform/core/types";
import { radius } from "@pureform/theme";

type AnySpec = CoreConfig["components"][string];

/** The token a rounded component reads its corner shape from, when themes differ. */
export const CORNER_TOKEN = "corner";

const RADIUS_KEYS = [
    "borderRadius",
    "borderTopLeftRadius",
    "borderTopRightRadius",
    "borderBottomLeftRadius",
    "borderBottomRightRadius",
    "borderStartStartRadius",
    "borderStartEndRadius",
    "borderEndStartRadius",
    "borderEndEndRadius",
];

/** A corner shape as a keyword value. */
export const cornerKeyword = (
    value: CornerShapeKeyword,
): KeywordNode<CornerShapeKeyword> => ({
    type: "keyword",
    value,
});

// Set the corner shape wherever a style rounds a corner, and note whether any did.
const shaped = (
    map: StyleMap,
    corner: KeywordNode<CornerShapeKeyword> | RefNode,
    found: { rounds: boolean },
): StyleMap => {
    // A style that sets its own corner shape keeps it: a geometry that must stay round.
    const rounds =
        RADIUS_KEYS.some((key) => key in map) && !("cornerShape" in map);
    if (rounds) found.rounds = true;
    const states = map.states
        ? Object.fromEntries(
              Object.entries(map.states).map(([state, styles]) => [
                  state,
                  shaped(styles as StyleMap, corner, found),
              ]),
          )
        : undefined;
    return {
        ...map,
        ...(rounds ? { cornerShape: corner } : {}),
        ...(states ? { states } : {}),
    };
};

const mapValues = <T, U>(record: Record<string, T>, map: (value: T) => U) =>
    Object.fromEntries(
        Object.entries(record).map(([key, value]) => [key, map(value)]),
    );

const mapStyles = <S extends AnySpec>(
    spec: S,
    apply: (map: StyleMap) => StyleMap,
): S => {
    if (spec.kind === "slotComponent") {
        const slots = (styles: Record<string, StyleMap>) =>
            mapValues(styles, apply);
        const { recipe } = spec;
        return {
            ...spec,
            recipe: {
                ...recipe,
                base: slots(recipe.base),
                ...(recipe.variants
                    ? {
                          variants: mapValues(recipe.variants, (values) =>
                              mapValues(values, slots),
                          ),
                      }
                    : {}),
                ...(recipe.compoundVariants
                    ? {
                          compoundVariants: recipe.compoundVariants.map(
                              (compound) => ({
                                  ...compound,
                                  style: slots(compound.style),
                              }),
                          ),
                      }
                    : {}),
            },
        };
    }
    const { recipe } = spec;
    return {
        ...spec,
        recipe: {
            ...recipe,
            base: apply(recipe.base),
            ...(recipe.variants
                ? {
                      variants: mapValues(recipe.variants, (values) =>
                          mapValues(values, apply),
                      ),
                  }
                : {}),
            ...(recipe.compoundVariants
                ? {
                      compoundVariants: recipe.compoundVariants.map(
                          (compound) => ({
                              ...compound,
                              style: apply(compound.style),
                          }),
                      ),
                  }
                : {}),
        },
    };
};

/** The component with `cornerShape` set wherever it rounds a corner. `round` changes
 *  nothing, since it is how corners curve already. */
export const withCorner = <S extends AnySpec>(
    spec: S,
    corner: CornerShapeKeyword = "round",
): S => {
    if (corner === "round") return spec;
    const value = cornerKeyword(corner);
    return mapStyles(spec, (map) => shaped(map, value, { rounds: false }));
};

const cornerTokens = new WeakMap<AnySpec, string>();

const pickCornerToken = (tokens?: Record<string, unknown>): string => {
    if (!tokens || !(CORNER_TOKEN in tokens)) return CORNER_TOKEN;
    let candidate = "cornerShape";
    let suffix = 2;
    while (candidate in tokens) {
        candidate = `cornerShape${suffix++}`;
    }
    return candidate;
};

/** The token name `withCornerToken` generated for `spec`, if any. */
export const cornerTokenOf = (spec: AnySpec): string | undefined =>
    cornerTokens.get(spec);

/** The component reading its corner shape from a `corner` token (or a collision-free fallback
 *  if the component already declares its own `corner` token), which defaults to `corner`, so a
 *  theme or an app can change it. A component that rounds no corner is returned as is, with no
 *  token. */
export const withCornerToken = <S extends AnySpec>(
    spec: S,
    corner: CornerShapeKeyword = "round",
): S => {
    const found = { rounds: false };
    const tokenName = pickCornerToken(spec.tokens);
    const ref = alias("components", spec.name, tokenName);
    const mapped = mapStyles(spec, (map) => shaped(map, ref, found));
    if (!found.rounds) return spec;
    const result: S = {
        ...mapped,
        tokens: {
            ...spec.tokens,
            [tokenName]: dynamic(
                ["components", spec.name, tokenName],
                cornerKeyword(corner),
            ),
        },
    };
    cornerTokens.set(result, tokenName);
    return result;
};

/** The corners of a shape Material draws as a circle, such as a radio's dot or a handle: a
 *  circle whatever the theme's corners, which a full radius follows. */
export const circle = pct(50);

/** `from` while `flag` is 0, `to` while it's 1: a variant sets the flag, so a value can follow
 *  two variant groups without a compound for each pair of their values. */
export const blend = (
    from: NumericValue,
    to: NumericValue,
    flag: NumericValue,
): NumericValue => add(from, mul(sub(to, from), flag));

/** M3 Expressive's corner morph from a component's tokens: `radius` (round) and `squareRadius`
 *  at rest, swapped while a toggle is on, and `pressedRadius` while pressed (which wins over
 *  selected, as in Compose's `shapeByInteraction`; from the element or a shared interaction
 *  source). `square` is the flag the `corner` variant
 *  sets, so the size sets the radii and the corner picks between them with no compound per
 *  size and corner. `toggles` is the flag the `toggle` variant sets: `selected` also matches
 *  `aria-current` and `aria-selected`, so only a toggle swaps its corners when selected. */
export const cornerRadius = (
    ref: (
        token:
            | "radius"
            | "squareRadius"
            | "pressedRadius"
            | "square"
            | "toggles",
    ) => NumericValue,
) => {
    const rest = blend(ref("radius"), ref("squareRadius"), ref("square"));
    const swapped = blend(ref("squareRadius"), ref("radius"), ref("square"));
    return when()
        .on(slot("root", "pressed"), ref("pressedRadius"))
        .on(slot("root", "selected"), blend(rest, swapped, ref("toggles")))
        .else(rest);
};

/** A full (pill) radius for a part of `component` `height` tall: its `pillRadius` token, which
 *  defaults to half the height, or less where the theme's full radius is smaller. The theme's
 *  full radius is a huge length (9999px) that the browser clamps, so a corner morphing from it
 *  spends nearly all its spring above the clamp and snaps at the end; half the height
 *  interpolates over the visible range, as Compose's `RoundedCornerShape(50)` morphs in pixels
 *  of the shape's size. A theme (or an instance) sets `components.<component>.pillRadius` to
 *  choose how round "fully round" is; the component declares it with `PILL_RADIUS_TOKEN`. */
export const pillRadius = (
    component: string,
    height: NumericValue,
): NumericValue =>
    min(
        radius("full"),
        dynamic(
            ["components", component, "pillRadius"],
            mul(height, unitless(0.5)),
        ),
    );

/** The `pillRadius` token's declaration, for a component that rounds with `pillRadius`. Read
 *  alone, outside a size that knows the height, it is the theme's full radius. */
export const PILL_RADIUS_TOKEN = { pillRadius: radius("full") };

/** The round radius's overrideable input and its size-derived fallback. Recipes set only
 * `defaultRadius`: writing `radius` on the root would mask a theme's inherited override.
 * Keep `pillRadius` as the input to the derived fallback for existing customizations. */
export const roundRadiusTokens = (component: string) => ({
    radius: alias("components", component, "defaultRadius"),
    defaultRadius: radius("full"),
    ...PILL_RADIUS_TOKEN,
});

/** Which corners a corner-morphing component rests in by default. */
export type RestingCorner = "round" | "square";

/** The tokens `cornerRadius` reads: the round `radius` (full), the given square and pressed
 *  radii, the `corner` variant's `square` flag (1 when `rest` is square), and the `toggle`
 *  variant's `toggles` flag. A component spreads them first in its token set. */
export const cornerMorphTokens = (
    component: string,
    rest: RestingCorner,
    squareRadius: ValueNode,
    pressedRadius: ValueNode,
) => ({
    ...roundRadiusTokens(component),
    squareRadius,
    pressedRadius,
    square: unitless(rest === "square" ? 1 : 0),
    toggles: unitless(0),
});

/** The `corner` and `toggle` variant groups that set `cornerMorphTokens`' flags; the resting
 *  corner's entry stays empty, since the tokens' defaults already name it. */
export const cornerMorphVariants = (rest: RestingCorner) => ({
    corner: {
        round:
            rest === "round"
                ? {}
                : { root: { tokens: { square: unitless(0) } } },
        square:
            rest === "square"
                ? {}
                : { root: { tokens: { square: unitless(1) } } },
    },
    toggle: {
        false: {},
        true: { root: { tokens: { toggles: unitless(1) } } },
    },
});
