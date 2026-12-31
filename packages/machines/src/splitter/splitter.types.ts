import type { SplitterPanelData, SplitterSize } from "@pureform/binding-core";
import type { Machine, Service as FsmService } from "@pureform/fsm-core";

import type { SplitterRegistry } from "./splitter.registry";

export type Orientation = "horizontal" | "vertical";
export type Direction = "ltr" | "rtl";
export type ResizeBehavior = "preserve-relative-size" | "preserve-pixel-size";

export interface PanelData extends SplitterPanelData {
    readonly collapsible?: boolean | undefined;
    readonly collapsedSize?: SplitterSize | undefined;
    readonly order?: number | undefined;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly panel?: ((id: string) => string) | undefined;
    readonly resizeTrigger?: ((id: string) => string) | undefined;
    readonly label?: ((id: string) => string) | undefined;
}

export interface ResizeDetails {
    readonly size: number[];
    readonly resizeTriggerId: string | null;
}

export interface ExpandCollapseDetails {
    readonly size: number;
    readonly index: number;
    readonly id: string;
}

export type SplitterItem =
    | {
          readonly type: "panel";
          readonly id: string;
          readonly panel: PanelData;
          readonly index: number;
      }
    | {
          readonly type: "handle";
          readonly id: `${string}:${string}`;
          readonly beforeId: string;
          readonly afterId: string;
          readonly index: number;
      };

export interface ResizeTriggerProps {
    readonly id: `${string}:${string}`;
    readonly disabled?: boolean | undefined;
}

export interface ResizeTriggerState {
    readonly dragging: boolean;
    readonly focused: boolean;
    readonly hovered: boolean;
    readonly hoverTemp: boolean;
    readonly disabled: boolean;
}

export type SplitterProps = {
    readonly id: string;
    readonly ids?: ElementIds | undefined;
    readonly dir?: Direction | undefined;
    readonly orientation?: Orientation | undefined;
    readonly panels: readonly PanelData[];
    readonly size?: readonly SplitterSize[] | undefined;
    readonly defaultSize?: readonly SplitterSize[] | undefined;
    readonly keyboardResizeBy?: number | undefined;
    readonly resizeBehavior?: ResizeBehavior | undefined;
    readonly nonce?: string | undefined;
    readonly registry?: SplitterRegistry | undefined;
    readonly onResize?: ((details: ResizeDetails) => void) | undefined;
    readonly onResizeStart?: (() => void) | undefined;
    readonly onResizeEnd?: ((details: ResizeDetails) => void) | undefined;
    readonly onCollapse?:
        | ((details: ExpandCollapseDetails) => void)
        | undefined;
    readonly onExpand?: ((details: ExpandCollapseDetails) => void) | undefined;
};

export type SplitterResolvedProps = {
    readonly id: string;
    readonly ids: ElementIds | undefined;
    readonly dir: Direction;
    readonly orientation: Orientation;
    readonly panels: readonly PanelData[];
    readonly size: readonly SplitterSize[] | undefined;
    readonly defaultSize: readonly SplitterSize[] | undefined;
    readonly keyboardResizeBy: number;
    readonly resizeBehavior: ResizeBehavior;
    readonly nonce: string | undefined;
    readonly registry: SplitterRegistry | undefined;
    readonly onResize: ((details: ResizeDetails) => void) | undefined;
    readonly onResizeStart: (() => void) | undefined;
    readonly onResizeEnd: ((details: ResizeDetails) => void) | undefined;
    readonly onCollapse: ((details: ExpandCollapseDetails) => void) | undefined;
    readonly onExpand: ((details: ExpandCollapseDetails) => void) | undefined;
};

export type SplitterContext = {
    size: number[];
    activeResizeId: string | null;
    focusedId: string | null;
    hoveredId: string | null;
    hoverTempId: string | null;
    collapsedPanels: Record<string, number>;
    room: number;
    userResized: boolean;
    dragStartSizes: number[];
};

export type SplitterState =
    | "idle"
    | "hover"
    | "hover:temp"
    | "focused"
    | "dragging";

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
    | {
          readonly type: "POINTER.OVER";
          readonly id: string;
          readonly temp?: boolean | undefined;
      }
    | {
          readonly type: "POINTER.LEAVE";
          readonly id?: string | undefined;
      }
    | { readonly type: "FOCUS"; readonly id: string }
    | { readonly type: "BLUR" }
    | {
          readonly type: "KEYBOARD.MOVE";
          readonly id: string;
          readonly deltaPercent: number;
          readonly room?: number | undefined;
      }
    | { readonly type: "SIZE.SET"; readonly size: readonly number[] }
    | { readonly type: "ROOM.SET"; readonly room: number }
    | { readonly type: "PANEL.COLLAPSE"; readonly id: string }
    | {
          readonly type: "PANEL.EXPAND";
          readonly id: string;
          readonly minSize?: number | undefined;
      }
    | {
          readonly type: "PANEL.RESIZE";
          readonly id: string;
          readonly size: number;
      }
    | { readonly type: "SIZES.RESET" };

export type SplitterAction =
    | "startDrag"
    | "moveDrag"
    | "endDrag"
    | "hoverTrigger"
    | "unhoverTrigger"
    | "focusTrigger"
    | "blurTrigger"
    | "keyboardMove"
    | "setSize"
    | "setRoom"
    | "collapsePanel"
    | "expandPanel"
    | "resizePanel"
    | "resetSizes"
    | "dispose";

export type SplitterGuard =
    | "isHoverTemp"
    | "isNotHoverTemp"
    | "hasHovered"
    | "hasHoverTemp";

export type SplitterComputed = {
    isHorizontal: boolean;
    isRtl: boolean;
    orderedPanels: readonly PanelData[];
};

export type SplitterSchema = {
    props: SplitterResolvedProps;
    context: SplitterContext;
    computed: SplitterComputed;
    refs: {
        panelIds: string[];
        lastAcceptedPanelIds: string[];
        lastAcceptedSizes: number[];
        onDispose: (() => void) | null;
    };
    part: never;
    state: SplitterState;
    event: SplitterEvent;
    action: SplitterAction;
    guard: SplitterGuard;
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
    readonly hoveredId: string | null;
    readonly hoverTempId: string | null;
    readonly room: number;
    readonly setSize: (size: readonly number[]) => void;
    readonly setRoom: (room: number) => void;
    readonly getPanelSize: (id: string) => number;
    readonly getPanelBounds: (index: number) => { min: number; max: number };
    readonly getResizeTriggerState: (
        props: ResizeTriggerProps,
    ) => ResizeTriggerState;
    readonly isPanelCollapsed: (id: string) => boolean;
    readonly collapsePanel: (id: string) => void;
    readonly expandPanel: (id: string, minSize?: number) => void;
    readonly resetSizes: () => void;
    readonly resizePanel: (id: string, size: number) => void;
    readonly getItems: () => SplitterItem[];
    readonly getPanels: () => readonly PanelData[];
    readonly getPanelById: (id: string) => PanelData | undefined;
    readonly getLayout: () => string;
    readonly startDrag: (id: string, room?: number) => void;
    readonly moveDrag: (deltaPercent: number, room?: number) => void;
    readonly endDrag: () => void;
    readonly resizeBy: (
        id: string,
        deltaPercent: number,
        room?: number,
    ) => void;
    readonly hoverTrigger: (id: string, temp?: boolean) => void;
    readonly unhoverTrigger: (id?: string) => void;
    readonly focusTrigger: (id: string) => void;
    readonly blurTrigger: () => void;
}
