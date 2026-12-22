// Density step and offset helpers for Material component specs.

import { add, div, max, mul, px, unitless } from "@pureform/core/ast";
import type { NumericValue, StyleMap } from "@pureform/core/ast";
import {
    MATERIAL_DENSITIES,
    size,
    spacing,
    type MaterialDensity,
} from "@pureform/theme";

import { entriesOf, keysOf } from "./utils";

/** Density steps by name: grid units each adds to a dense component's height. The theme's
 *  layout declares them; Material's `"0"` to `"-3"` by default. */
export type Densities<D extends string = string> = Record<D, number>;

export const DEFAULT_DENSITIES: Densities<MaterialDensity> = MATERIAL_DENSITIES;

/** Material's default density steps. */
export const defaultDensities = (): Densities<MaterialDensity> =>
    DEFAULT_DENSITIES;

const assertNoInherit = (densities: Densities<string>) => {
    if (Object.hasOwn(densities, "inherit")) {
        throw new Error(
            'density step "inherit" is reserved and cannot be declared',
        );
    }
};

/** A `density` variant's values: `inherit`, then each step's name. */
export const densitySteps = <D extends string>(
    densities: Densities<D>,
): ("inherit" | D)[] => {
    assertNoInherit(densities);
    return ["inherit", ...keysOf(densities)];
};

/** The theme's density offset, which `density` on the layout provider sets. */
export const THEME_DENSITY: NumericValue = size("densityOffset");

/** What a density step adds: a grid unit per step, negative to take it off. */
export const densityOffset = (units: number): NumericValue =>
    units === 0 ? px(0) : mul(spacing("1"), unitless(units));

/** A size at the theme's density. */
export const dense = (value: NumericValue): NumericValue =>
    add(value, THEME_DENSITY);

/** Vertical padding that scales down by half the density offset per side (clamped at 0) so dense
 *  single-line steps keep their exact `minHeight` while wrapped labels retain breathing room. */
export const densePadding = (
    value: NumericValue,
    offset: NumericValue = THEME_DENSITY,
): NumericValue => max(px(0), add(value, div(offset, unitless(2))));

type SlotStyles = Record<string, StyleMap>;

/** A component's density token: the offset its sizes add, the theme's unless a `density` step
 *  sets it. */
export const DENSITY_TOKEN = { densityOffset: THEME_DENSITY };

/** The `density` variant for a component with the density token: each step sets it, so one
 *  rule per size reads every step, where sizes set outright would need one per size and
 *  step. `inherit` sets it back to the theme's, so a component inside a denser one still
 *  follows the theme rather than inheriting its parent's token. */
export const densityTokenVariant = <D extends string>(
    densities: Densities<D>,
): Record<"inherit" | D, { root: StyleMap }> => {
    assertNoInherit(densities);
    return Object.fromEntries([
        ["inherit", { root: { tokens: { densityOffset: THEME_DENSITY } } }],
        ...entriesOf(densities).map(([name, units]) => [
            name,
            { root: { tokens: { densityOffset: densityOffset(units) } } },
        ]),
    ]) as Record<"inherit" | D, { root: StyleMap }>;
};

/** A `density` variant: `inherit` follows the theme, and each step restates the sized styles
 *  at its offset. For a component whose sizes depend on no other variant. */
export const densityVariant = <D extends string>(
    densities: Densities<D>,
    sized: (offset: NumericValue) => SlotStyles,
): Record<"inherit" | D, SlotStyles> => {
    assertNoInherit(densities);
    return {
        inherit: {},
        ...Object.fromEntries(
            entriesOf(densities).map(([name, units]) => [
                name,
                sized(densityOffset(units)),
            ]),
        ),
    } as Record<"inherit" | D, SlotStyles>;
};
