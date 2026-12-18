// Building blocks shared by pureform's component specs.
//
// Each domain lives in its own top-level module and is re-exported from `@pureform/preset`, so
// custom components can build with the same helpers as the built-in Material components.

import { COLOR_GROUPS } from "../colors";
import type { ColorGroups } from "../colors";
import { DEFAULT_DENSITIES } from "../density";
import type { Densities } from "../density";

export * from "../colors";
export * from "../component-tokens";
export * from "../corners";
export * from "../density";
export * from "../motion";
export * from "../state-layer";
export * from "../styles";
export { touchTargetStyle as touchTarget } from "../styles";
export { entriesOf, keysOf, lower } from "../utils";

// Private generic adapters for built-in component factories whose default arguments are typed
// by the caller's color-group / density type parameters.
export const defaultGroups = <G extends string>() =>
    COLOR_GROUPS as ColorGroups as ColorGroups<G>;
export const defaultDensities = <D extends string>() =>
    DEFAULT_DENSITIES as Densities as Densities<D>;
