import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import type { Service } from "@pureform/fsm-core";

export type CarouselDirection = "ltr" | "rtl";
export type CarouselOrientation = "horizontal" | "vertical";

export type PageChangeDetails = {
    readonly page: number;
    readonly pageSnapPoint: number;
};

export type DragStatusDetails = {
    readonly page: number;
    readonly isDragging: boolean;
};

export type CarouselIds = {
    readonly root?: string | undefined;
    readonly itemGroup?: string | undefined;
    readonly item?: ((index: number) => string) | undefined;
};

export type CarouselProps = {
    readonly id?: string | undefined;
    readonly ids?: CarouselIds | undefined;
    readonly dir?: CarouselDirection | undefined;
    readonly orientation?: CarouselOrientation | undefined;
    readonly slideCount?: number | undefined;
    readonly page?: number | undefined;
    readonly defaultPage?: number | undefined;
    readonly onPageChange?: ((details: PageChangeDetails) => void) | undefined;
    readonly onDragStatusChange?:
        | ((details: DragStatusDetails) => void)
        | undefined;
    readonly allowMouseDrag?: boolean | undefined;
    readonly loop?: boolean | undefined;
    readonly padding?: string | undefined;
    readonly reducedMotion?: boolean | undefined;
    readonly itemInteractionSource?:
        | ((key: string) => MutableInteractionSource | undefined)
        | undefined;
};

export type CarouselResolvedProps = {
    readonly id: string;
    readonly ids: CarouselIds | undefined;
    readonly dir: CarouselDirection;
    readonly orientation: CarouselOrientation;
    readonly slideCount: number;
    readonly page: number | undefined;
    readonly defaultPage: number;
    readonly onPageChange: ((details: PageChangeDetails) => void) | undefined;
    readonly onDragStatusChange:
        | ((details: DragStatusDetails) => void)
        | undefined;
    readonly allowMouseDrag: boolean;
    readonly loop: boolean;
    readonly padding: string | undefined;
    readonly reducedMotion: boolean;
    readonly itemInteractionSource:
        | ((key: string) => MutableInteractionSource | undefined)
        | undefined;
};

export type CarouselContext = {
    page: number;
    pageSnapPoints: readonly number[];
    isDragging: boolean;
};

export type CarouselComputed = {
    readonly isHorizontal: boolean;
    readonly isRtl: boolean;
    readonly maxPage: number;
    readonly canScrollNext: boolean;
    readonly canScrollPrev: boolean;
};

export type CarouselPart = "root" | "itemGroup" | "item" | "mask" | "content";

export type CarouselState = "idle" | "dragging";

export type CarouselEvent =
    | { readonly type: "PAGE.SET"; readonly page: number }
    | { readonly type: "PAGE.NEXT" }
    | { readonly type: "PAGE.PREV" }
    | { readonly type: "SNAP_POINTS.SET"; readonly points: readonly number[] }
    | { readonly type: "DRAG.START" }
    | { readonly type: "DRAG.END"; readonly page?: number | undefined };

export type CarouselSchema = {
    props: CarouselResolvedProps;
    context: CarouselContext;
    computed: CarouselComputed;
    refs: Record<string, never>;
    part: CarouselPart;
    state: CarouselState;
    event: CarouselEvent;
    action: never;
    guard: never;
    effect: never;
    host: Record<string, never>;
};

export type CarouselService = Service<CarouselSchema>;

export interface MaskProps {
    readonly index: number;
    readonly disabled?: boolean | undefined;
}

export interface ItemProps {
    readonly index: number;
}

export interface CarouselApi {
    readonly page: number;
    readonly pageSnapPoints: readonly number[];
    readonly isDragging: boolean;
    readonly canScrollNext: boolean;
    readonly canScrollPrev: boolean;
    readonly slideCount: number;
    readonly orientation: CarouselOrientation;
    readonly dir: CarouselDirection;
    readonly allowMouseDrag: boolean;
    readonly reducedMotion: boolean;
    readonly padding: string | undefined;
    readonly rootId: string;
    readonly itemGroupId: string;
    readonly itemId: (index: number) => string;
    readonly scrollTo: (page: number) => void;
    readonly scrollToIndex: (index: number) => void;
    readonly scrollNext: () => void;
    readonly scrollPrev: () => void;
    readonly setSnapPoints: (points: readonly number[]) => void;
    readonly startDrag: () => void;
    readonly endDrag: (page?: number) => void;
}
