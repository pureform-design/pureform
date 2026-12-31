import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import type { Service } from "@pureform/fsm-core";

export type CarouselDirection = "ltr" | "rtl";
export type CarouselOrientation = "horizontal" | "vertical";
export type CarouselSnapType = "mandatory" | "proximity";
export type CarouselSnapAlign = "start" | "center" | "end";

export type PageChangeDetails = {
    readonly page: number;
    readonly pageSnapPoint: number;
};

export type DragStatusDetails = {
    readonly page: number;
    readonly isDragging: boolean;
};

export type AutoplayStatusDetails = {
    readonly isPlaying: boolean;
};

export type CarouselAutoplay = boolean | { readonly delay: number };

export interface CarouselTranslations {
    readonly root?: string | undefined;
    readonly nextTrigger?: string | undefined;
    readonly prevTrigger?: string | undefined;
    readonly indicator?: ((index: number) => string) | undefined;
    readonly item?: ((index: number, count: number) => string) | undefined;
    readonly autoplayStart?: string | undefined;
    readonly autoplayStop?: string | undefined;
    readonly progressText?:
        | ((page: number, totalPages: number) => string)
        | undefined;
}

export type CarouselIds = {
    readonly root?: string | undefined;
    readonly itemGroup?: string | undefined;
    readonly item?: ((index: number) => string) | undefined;
    readonly control?: string | undefined;
    readonly prevTrigger?: string | undefined;
    readonly nextTrigger?: string | undefined;
    readonly indicatorGroup?: string | undefined;
    readonly indicator?: ((index: number) => string) | undefined;
    readonly autoplayTrigger?: string | undefined;
};

export type CarouselProps = {
    readonly id?: string | undefined;
    readonly ids?: CarouselIds | undefined;
    readonly dir?: CarouselDirection | undefined;
    readonly orientation?: CarouselOrientation | undefined;
    readonly slideCount?: number | undefined;
    readonly slidesPerPage?: number | undefined;
    readonly slidesPerMove?: number | "auto" | undefined;
    readonly autoSize?: boolean | undefined;
    readonly spacing?: string | undefined;
    readonly snapType?: CarouselSnapType | undefined;
    readonly translations?: CarouselTranslations | undefined;
    readonly autoplay?: CarouselAutoplay | undefined;
    readonly onAutoplayStatusChange?:
        | ((details: AutoplayStatusDetails) => void)
        | undefined;
    readonly inViewThreshold?: number | number[] | undefined;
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
    readonly slidesPerPage: number;
    readonly slidesPerMove: number | "auto";
    readonly autoSize: boolean;
    readonly spacing: string | undefined;
    readonly snapType: CarouselSnapType;
    readonly translations: CarouselTranslations | undefined;
    readonly autoplay: CarouselAutoplay | undefined;
    readonly onAutoplayStatusChange:
        | ((details: AutoplayStatusDetails) => void)
        | undefined;
    readonly inViewThreshold: number | number[];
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
    isPlaying: boolean;
    slidesInView: readonly number[];
};

export type CarouselComputed = {
    readonly isHorizontal: boolean;
    readonly isRtl: boolean;
    readonly maxPage: number;
    readonly totalPages: number;
    readonly moveStep: number;
    readonly autoplayDelay: number;
    readonly canScrollNext: boolean;
    readonly canScrollPrev: boolean;
};

export type CarouselPart =
    | "root"
    | "itemGroup"
    | "item"
    | "mask"
    | "content"
    | "control"
    | "prevTrigger"
    | "nextTrigger"
    | "indicatorGroup"
    | "indicator"
    | "autoplayTrigger";

export type CarouselState = "idle" | "dragging";

export type CarouselEvent =
    | { readonly type: "PAGE.SET"; readonly page: number }
    | { readonly type: "PAGE.NEXT" }
    | { readonly type: "PAGE.PREV" }
    | { readonly type: "SNAP_POINTS.SET"; readonly points: readonly number[] }
    | { readonly type: "DRAG.START" }
    | { readonly type: "DRAG.END"; readonly page?: number | undefined }
    | { readonly type: "AUTOPLAY.START" }
    | { readonly type: "AUTOPLAY.PAUSE" }
    | { readonly type: "AUTOPLAY.TOGGLE" }
    | { readonly type: "AUTOPLAY.TICK" }
    | { readonly type: "IN_VIEW.SET"; readonly slides: readonly number[] }
    | { readonly type: "REFRESH" };

export type CarouselSchema = {
    props: CarouselResolvedProps;
    context: CarouselContext;
    computed: CarouselComputed;
    refs: {
        onDispose: (() => void) | null;
    };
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
    readonly snapAlign?: CarouselSnapAlign | undefined;
}

export interface IndicatorProps {
    readonly index: number;
    readonly readOnly?: boolean | undefined;
}

export interface CarouselApi {
    readonly page: number;
    readonly pageSnapPoints: readonly number[];
    readonly isDragging: boolean;
    readonly isPlaying: boolean;
    readonly autoplayDelay: number;
    readonly slidesInView: readonly number[];
    readonly isInView: (index: number) => boolean;
    readonly canScrollNext: boolean;
    readonly canScrollPrev: boolean;
    readonly slideCount: number;
    readonly slidesPerPage: number;
    readonly slidesPerMove: number | "auto";
    readonly autoSize: boolean;
    readonly spacing: string | undefined;
    readonly snapType: CarouselSnapType;
    readonly inViewThreshold: number | number[];
    readonly translations: CarouselTranslations | undefined;
    readonly orientation: CarouselOrientation;
    readonly dir: CarouselDirection;
    readonly allowMouseDrag: boolean;
    readonly reducedMotion: boolean;
    readonly padding: string | undefined;
    readonly rootId: string;
    readonly itemGroupId: string;
    readonly controlId: string;
    readonly prevTriggerId: string;
    readonly nextTriggerId: string;
    readonly indicatorGroupId: string;
    readonly autoplayTriggerId: string;
    readonly itemId: (index: number) => string;
    readonly indicatorId: (index: number) => string;
    readonly getProgress: () => number;
    readonly getProgressText: () => string;
    readonly refresh: () => void;
    readonly play: () => void;
    readonly pause: () => void;
    readonly toggleAutoplay: () => void;
    readonly setSlidesInView: (slides: readonly number[]) => void;
    readonly scrollTo: (page: number) => void;
    readonly scrollToIndex: (index: number) => void;
    readonly scrollNext: () => void;
    readonly scrollPrev: () => void;
    readonly setSnapPoints: (points: readonly number[]) => void;
    readonly startDrag: () => void;
    readonly endDrag: (page?: number) => void;
}
