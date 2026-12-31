// Browser-facing animation APIs, wrapping animate-core with drivers that run on CSS first.
// Applications import this adapter, not core.
export { STAGGER_DELAY_VAR, stagger } from "./stagger";
export type { Stagger, StaggerOptions } from "./stagger";
export { measureRect, runContainerTransform, runFlip } from "./flip";
export type {
    ContainerTransformOptions,
    FlipHandle,
    FlipRunOptions,
} from "./flip";
export {
    IDENTITY_FLIP,
    computeFlip,
    counterScale,
    flipTransformAt,
} from "@pureform/animate-core";
export type {
    CounterScale,
    FlipAnchor,
    FlipDelta,
    FlipOptions,
    FlipTransformState,
    Rect,
} from "@pureform/animate-core";
