// Pure, zero-DOM slider state machine. Supports single and multi-thumb range sliders, horizontal
// and vertical orientation, RTL, step/largeStep snapping, minStepsBetweenThumbs, focus/drag states,
// and fieldset disabled propagation.

export { anatomy, parts } from "./slider.anatomy";
export { createApi } from "./slider.api";
export {
    closestThumbIndex,
    machine,
    snapSliderValue,
    thumbBounds,
} from "./slider.machine";
export type {
    ElementIds,
    FocusChangeDetails,
    MarkerProps,
    Orientation,
    Origin,
    SliderAction,
    SliderApi as Api,
    SliderComputed,
    SliderContext,
    SliderEvent,
    SliderGuard,
    SliderMachine as Machine,
    SliderProps as Props,
    SliderResolvedProps,
    SliderSchema as Schema,
    SliderService as Service,
    SliderState,
    ThumbAlignment,
    ThumbCollisionBehavior,
    ThumbProps,
    ThumbSize,
    ValueChangeDetails,
    ValueTextDetails,
} from "./slider.types";
