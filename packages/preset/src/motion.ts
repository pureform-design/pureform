// Motion and reduced-motion transition helpers for Material component specs.

import { transitionMoves } from "@pureform/core";
import {
    literal,
    none,
    numeric,
    rotate,
    transform,
    transition,
    tween,
    when,
} from "@pureform/core/ast";
import type {
    Condition,
    StyleMap,
    Timing,
    TransitionPart,
} from "@pureform/core/ast";
import { duration, easing, spring } from "@pureform/theme";
import type { SpringRole } from "@pureform/theme";

/** How a component eases between states: the state layer and colors over `short3`, and
 *  elevation over `medium1`, both on the standard curve. The motion tokens set both, so a
 *  theme's motion provider retimes every component. Nothing here moves, so they run under
 *  reduced motion too. */
export const STATE_TWEENS = [
    tween("backgroundColor", duration("short3"), easing("standard")),
    tween("color", duration("short3"), easing("standard")),
    tween("borderColor", duration("short3"), easing("standard")),
    tween("outlineColor", duration("short3"), easing("standard")),
    tween("boxShadow", duration("medium1"), easing("standard")),
];

export const stateTransition = transition(...STATE_TWEENS);

/** A transition of the given parts that stops movement under reduced motion: the parts that
 *  move, resize, or reshape drop out, and color, opacity, and elevation fades keep running.
 *  Nothing left is `none`. */
export const motionTransition = (
    ...parts: TransitionPart[]
): NonNullable<StyleMap["transition"]> => {
    if (parts.length === 0) return literal("none");
    const fades = parts.filter((part) => !transitionMoves(part.property));
    if (fades.length === parts.length) return transition(...parts);
    return when(
        "reducedMotion",
        fades.length > 0 ? transition(...fades) : none,
        transition(...parts),
    );
};

/** A transition of the given properties over `short3` on the standard curve, or on a timing
 *  given first, which may be a spring (`tweens({ spring: spring("spatialFast") }, "width")`).
 *  Under reduced motion the moving ones change at once and the fades still run. For movement a
 *  component adds to its state colors. */
export function tweens(
    ...properties: TransitionPart["property"][]
): NonNullable<StyleMap["transition"]>;
export function tweens(
    timing: Timing,
    ...properties: TransitionPart["property"][]
): NonNullable<StyleMap["transition"]>;
export function tweens(
    ...args: (Timing | TransitionPart["property"])[]
): NonNullable<StyleMap["transition"]> {
    const [first, ...rest] = args;
    const given =
        first !== undefined && typeof first !== "string" && !("type" in first)
            ? first
            : undefined;
    const timing: Timing = given ?? {
        duration: duration("short3"),
        easing: easing("standard"),
    };
    const properties = (given ? rest : args) as TransitionPart["property"][];
    return motionTransition(
        ...properties.map((property) => tween(property, timing)),
    );
}

/** A transition moving `moving` on the spring `role` and fading `fades` on `tweens`' timing
 *  (`short3`, standard), as Compose splits a component's motion: a spring for what moves
 *  (position, size, shape, rotation) and the colors on their own timing. Under reduced motion
 *  the moving ones change at once and the fades still run. */
export const springTweens = (
    role: SpringRole,
    moving: readonly TransitionPart["property"][],
    fades: readonly TransitionPart["property"][] = [],
): NonNullable<StyleMap["transition"]> =>
    motionTransition(
        ...moving.map((property) => tween(property, { spring: spring(role) })),
        ...fades.map((property) =>
            tween(property, {
                duration: duration("short3"),
                easing: easing("standard"),
            }),
        ),
    );

/** Shape changes that settle on the `role` spring, with the state colors: the corners
 *  (`borderRadius`), or a clip path's morph (`clipPath`). Under reduced motion the shape
 *  changes at once and the colors still fade. */
export const shapeTransition = (
    role: SpringRole,
    property: "borderRadius" | "clipPath" = "borderRadius",
) =>
    motionTransition(
        ...STATE_TWEENS,
        tween(property, { spring: spring(role) }),
    );

/** Corner changes on the `effectsDefault` spring, as Compose's buttons, icon buttons and split
 *  buttons morph their shape (an effects spring on purpose, so the corners never bounce). */
export const cornerTransition = shapeTransition("effectsDefault");

/** Corner changes on the `spatialFast` spring: Compose's chips (`shapeByInteraction` with
 *  `FastSpatial`) and the FAB menu's toggle (`ToggleFloatingActionButton`, `FastSpatial`). */
export const spatialCornerTransition = shapeTransition("spatialFast");

/** How a chevron turns over: on the fast spatial spring, its color on its tween. Every chevron
 *  that turns (the list's, accordion's and tree's expand indicator, the select's arrow) uses it,
 *  so they turn alike. Compose rotates its dropdown arrow at once (`ExposedDropdownMenuDefaults
 *  .TrailingIcon`); a small part's movement takes `FastSpatial` in its motion scheme. */
export const chevronTransition = springTweens(
    "spatialFast",
    ["transform"],
    ["color"],
);

/** How an expanding part (the accordion's content, a tree's group, a list item's region, a
 *  vertical stepper's content) grows open and shrinks shut: its height on the default spatial
 *  spring, which binding-core's `watchCollapse` runs as the part's `hidden` changes. Compose
 *  expands and shrinks with `AnimatedVisibility`'s `expandVertically`/`shrinkVertically`, a
 *  size change, which M3 Expressive's motion scheme moves on `DefaultSpatial`. Under reduced
 *  motion it has no transition, so the part shows and hides at once. */
export const collapseTransition = springTweens("spatialDefault", ["height"]);

/** A turning icon's transform: turned over (180°) while `turned` holds, else upright. The
 *  expand indicators', the split button's chevron and the table's sort arrow; give it
 *  `chevronTransition`, or `springTweens("spatialFast", ["transform"], fades)` for other fades. */
export const turnedOver = (turned: Condition) =>
    when()
        .on(turned, transform(rotate(numeric(180, "deg"))))
        .else(transform(rotate(numeric(0, "deg"))));
