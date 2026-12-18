// Building blocks shared by pureform's component specs.
//
// Each domain lives in its own top-level module and is re-exported from `@pureform/preset`, so
// custom components can build with the same helpers as the built-in Material components.

export * from "../colors";
export * from "../component-tokens";
export * from "../corners";
export * from "../density";
export * from "../motion";
export * from "../state-layer";
export * from "../styles";
export { touchTargetStyle as touchTarget } from "../styles";
export { entriesOf, keysOf, lower } from "../utils";
