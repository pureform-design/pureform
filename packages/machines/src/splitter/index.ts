// Pure, zero-DOM splitter state machine: sizes panes in percent of the root, resized by dragging
// a divider between two panes or by the arrow keys on it (Shift for 10%, Home and End to the
// limits). Snapping a drag to anchors is owned by the bindings.

export { anatomy, parts } from "./splitter.anatomy";
export { createApi } from "./splitter.api";
export { machine } from "./splitter.machine";
export { createSplitterRegistry } from "./splitter.registry";
export type {
    HitAreaMargins,
    RegisteredTrigger,
    SplitterPoint,
    SplitterRect,
    SplitterRegistry,
    SplitterRegistryOptions,
} from "./splitter.registry";
export type {
    Direction,
    ElementIds,
    ExpandCollapseDetails,
    Orientation,
    PanelData,
    ResizeBehavior,
    ResizeDetails,
    ResizeTriggerProps,
    ResizeTriggerState,
    SplitterAction as Action,
    SplitterApi as Api,
    SplitterComputed as Computed,
    SplitterContext as Context,
    SplitterEvent as Event,
    SplitterItem,
    SplitterMachine as Machine,
    SplitterProps as Props,
    SplitterResolvedProps as ResolvedProps,
    SplitterSchema as Schema,
    SplitterService as Service,
    SplitterState as State,
} from "./splitter.types";
