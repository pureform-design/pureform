import type { SplitterPanelData, SplitterSize } from "@pureform/binding-core";
import type { Machine, Service as FsmService } from "@pureform/fsm-core";

export type Orientation = "horizontal" | "vertical";
export type Direction = "ltr" | "rtl";

export interface ElementIds {
    readonly root?: string | undefined;
    readonly panel?: ((id: string) => string) | undefined;
    readonly resizeTrigger?: ((id: string) => string) | undefined;
}

export interface ResizeDetails {
    readonly size: number[];
    readonly resizeTriggerId: string | null;
}

export interface ResizeTriggerProps {
    readonly id: `${string}:${string}`;
    readonly disabled?: boolean | undefined;
}

export interface ResizeTriggerState {
    readonly dragging: boolean;
    readonly focused: boolean;
    readonly disabled: boolean;
}

export type SplitterProps = {
    readonly id: string;
    readonly ids?: ElementIds | undefined;
    readonly dir?: Direction | undefined;
    readonly orientation?: Orientation | undefined;
    readonly panels: readonly SplitterPanelData[];
    readonly size?: readonly SplitterSize[] | undefined;
    readonly defaultSize?: readonly SplitterSize[] | undefined;
    readonly keyboardResizeBy?: number | undefined;
    readonly onResize?: ((details: ResizeDetails) => void) | undefined;
    readonly onResizeStart?: (() => void) | undefined;
    readonly onResizeEnd?: ((details: ResizeDetails) => void) | undefined;
};

export type SplitterResolvedProps = {
    readonly id: string;
    readonly ids: ElementIds | undefined;
    readonly dir: Direction;
    readonly orientation: Orientation;
    readonly panels: readonly SplitterPanelData[];
    readonly size: readonly SplitterSize[] | undefined;
    readonly defaultSize: readonly SplitterSize[] | undefined;
    readonly keyboardResizeBy: number;
    readonly onResize: ((details: ResizeDetails) => void) | undefined;
    readonly onResizeStart: (() => void) | undefined;
    readonly onResizeEnd: ((details: ResizeDetails) => void) | undefined;
};

export type SplitterContext = {
    size: number[];
    activeResizeId: string | null;
    focusedId: string | null;
    room: number;
    userResized: boolean;
    dragStartSizes: number[];
};

export type SplitterState = "idle" | "focused" | "dragging";

export type SplitterEvent =
    | {
          readonly type: "POINTER.DOWN";
          readonly id: string;
          readonly room?: number | undefined;
      }
    | {
          readonly type: "POINTER.MOVE";
          readonly deltaPercent: number;
          readonly room?: number | undefined;
      }
    | { readonly type: "POINTER.UP" }
    | { readonly type: "FOCUS"; readonly id: string }
    | { readonly type: "BLUR" }
    | {
          readonly type: "KEYBOARD.MOVE";
          readonly id: string;
          readonly deltaPercent: number;
          readonly room?: number | undefined;
      }
    | { readonly type: "SIZE.SET"; readonly size: readonly number[] }
    | { readonly type: "ROOM.SET"; readonly room: number };

export type SplitterAction =
    | "startDrag"
    | "moveDrag"
    | "endDrag"
    | "focusTrigger"
    | "blurTrigger"
    | "keyboardMove"
    | "setSize"
    | "setRoom";

export type SplitterComputed = {
    isHorizontal: boolean;
    isRtl: boolean;
};

export type SplitterSchema = {
    props: SplitterResolvedProps;
    context: SplitterContext;
    computed: SplitterComputed;
    refs: { panelIds: string[] };
    part: never;
    state: SplitterState;
    event: SplitterEvent;
    action: SplitterAction;
    guard: never;
    effect: never;
    host: Record<string, never>;
};

export type SplitterMachine = Machine<SplitterSchema>;
export type SplitterService = FsmService<SplitterSchema>;

export interface SplitterApi {
    readonly size: readonly number[];
    readonly dragging: boolean;
    readonly activeResizeId: string | null;
    readonly focusedId: string | null;
    readonly room: number;
    readonly setSize: (size: readonly number[]) => void;
    readonly setRoom: (room: number) => void;
    readonly getPanelSize: (id: string) => number;
    readonly getPanelBounds: (index: number) => { min: number; max: number };
    readonly getResizeTriggerState: (
        props: ResizeTriggerProps,
    ) => ResizeTriggerState;
    readonly startDrag: (id: string, room?: number) => void;
    readonly moveDrag: (deltaPercent: number, room?: number) => void;
    readonly endDrag: () => void;
    readonly resizeBy: (
        id: string,
        deltaPercent: number,
        room?: number,
    ) => void;
    readonly focusTrigger: (id: string) => void;
    readonly blurTrigger: () => void;
}
