import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export type Direction = "ltr" | "rtl";
export type Orientation = "horizontal" | "vertical";
export type ScrollAreaEdge = "top" | "bottom" | "left" | "right";

export interface ScrollAreaElementIds {
    readonly root?: string | undefined;
    readonly viewport?: string | undefined;
    readonly content?: string | undefined;
    readonly corner?: string | undefined;
    readonly scrollbar?: ((orientation: Orientation) => string) | undefined;
    readonly thumb?: ((orientation: Orientation) => string) | undefined;
}

export interface ScrollAreaMetrics {
    readonly scrollTop: number;
    readonly scrollLeft: number;
    readonly scrollHeight: number;
    readonly scrollWidth: number;
    readonly clientHeight: number;
    readonly clientWidth: number;
}

export interface ScrollToOptions {
    readonly top?: number | undefined;
    readonly left?: number | undefined;
    readonly behavior?: "auto" | "smooth" | undefined;
}

export interface ScrollToEdgeDetails {
    readonly edge: ScrollAreaEdge;
    readonly behavior?: "auto" | "smooth" | undefined;
}

export interface ScrollbarProps {
    readonly orientation?: Orientation | undefined;
}

export interface ScrollbarState {
    readonly orientation: Orientation;
    readonly visible: boolean;
    readonly hovering: boolean;
    readonly scrolling: boolean;
    readonly dragging: boolean;
}

export type ScrollAreaProps = {
    readonly id: string;
    readonly dir?: Direction | undefined;
    readonly ids?: ScrollAreaElementIds | undefined;
    readonly scrollHideDelay?: number | undefined;
    readonly onScroll?: ((details: ScrollAreaMetrics) => void) | undefined;
};

export type ResolvedScrollAreaProps = {
    readonly id: string;
    readonly dir: Direction;
    readonly ids: ScrollAreaElementIds;
    readonly scrollHideDelay: number;
    readonly onScroll: ((details: ScrollAreaMetrics) => void) | undefined;
};

export type ScrollAreaContext = {
    metrics: ScrollAreaMetrics;
    hovering: boolean;
    dragOrientation: Orientation | null;
    scrollSeq: number;
};

export type ScrollAreaComputed = {
    readonly hasOverflowX: boolean;
    readonly hasOverflowY: boolean;
    readonly isAtTop: boolean;
    readonly isAtBottom: boolean;
    readonly isAtLeft: boolean;
    readonly isAtRight: boolean;
    readonly thumbHeightPercent: number;
    readonly thumbWidthPercent: number;
    readonly thumbOffsetYPercent: number;
    readonly thumbOffsetXPercent: number;
};

export type ScrollAreaState = "idle" | "scrolling" | "dragging";

export type ScrollAreaEvent =
    | {
          readonly type: "METRICS.UPDATE";
          readonly metrics: Partial<ScrollAreaMetrics>;
      }
    | {
          readonly type: "SCROLL";
          readonly metrics: Partial<ScrollAreaMetrics>;
      }
    | { readonly type: "SCROLL.END" }
    | { readonly type: "SCROLL.TO"; readonly options: ScrollToOptions }
    | { readonly type: "SCROLL.TO_EDGE"; readonly details: ScrollToEdgeDetails }
    | { readonly type: "POINTER_ENTER" }
    | { readonly type: "POINTER_LEAVE" }
    | {
          readonly type: "THUMB.POINTER_DOWN";
          readonly orientation: Orientation;
      }
    | {
          readonly type: "THUMB.POINTER_MOVE";
          readonly orientation: Orientation;
          readonly deltaRatio: number;
      }
    | { readonly type: "THUMB.POINTER_UP" };

export interface ScrollAreaSchema extends MachineSchema {
    readonly props: ResolvedScrollAreaProps;
    readonly state: ScrollAreaState;
    readonly context: ScrollAreaContext;
    readonly computed: ScrollAreaComputed;
    readonly event: ScrollAreaEvent;
    readonly action: string;
    readonly guard: never;
    readonly effect: string;
}

export type ScrollAreaMachine = Machine<ScrollAreaSchema>;
export type ScrollAreaService = Service<ScrollAreaSchema>;

export interface ScrollAreaApi {
    readonly hasOverflowX: boolean;
    readonly hasOverflowY: boolean;
    readonly isAtTop: boolean;
    readonly isAtBottom: boolean;
    readonly isAtLeft: boolean;
    readonly isAtRight: boolean;
    readonly scrolling: boolean;
    readonly dragging: boolean;
    readonly hovering: boolean;
    readonly metrics: ScrollAreaMetrics;
    readonly thumbHeightPercent: number;
    readonly thumbWidthPercent: number;
    readonly thumbOffsetYPercent: number;
    readonly thumbOffsetXPercent: number;
    readonly dir: Direction;
    readonly ids: {
        readonly root: string;
        readonly viewport: string;
        readonly content: string;
        readonly corner: string;
        scrollbar(orientation: Orientation): string;
        thumb(orientation: Orientation): string;
    };
    scrollTo(options: ScrollToOptions): void;
    scrollToEdge(details: ScrollToEdgeDetails): void;
    getScrollbarState(props?: ScrollbarProps): ScrollbarState;
}
