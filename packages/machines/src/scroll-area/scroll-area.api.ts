import type {
    Orientation,
    ScrollAreaApi,
    ScrollAreaService,
    ScrollbarProps,
    ScrollbarState,
} from "./scroll-area.types";

export function createScrollAreaApi(service: ScrollAreaService): ScrollAreaApi {
    const id = service.prop("id");
    const customIds = service.prop("ids");
    const state = service.state.get();
    const scrolling = state === "scrolling";
    const dragging = state === "dragging";
    const hovering = service.context.get("hovering");
    const dragOrientation = service.context.get("dragOrientation");
    const hasOverflowX = service.computed("hasOverflowX");
    const hasOverflowY = service.computed("hasOverflowY");

    return {
        hasOverflowX,
        hasOverflowY,
        isAtTop: service.computed("isAtTop"),
        isAtBottom: service.computed("isAtBottom"),
        isAtLeft: service.computed("isAtLeft"),
        isAtRight: service.computed("isAtRight"),
        scrolling,
        dragging,
        hovering,
        metrics: service.context.get("metrics"),
        thumbHeightPercent: service.computed("thumbHeightPercent"),
        thumbWidthPercent: service.computed("thumbWidthPercent"),
        thumbOffsetYPercent: service.computed("thumbOffsetYPercent"),
        thumbOffsetXPercent: service.computed("thumbOffsetXPercent"),
        dir: service.prop("dir"),
        ids: {
            root: customIds.root ?? `scroll-area:${id}`,
            viewport: customIds.viewport ?? `scroll-area:${id}:viewport`,
            content: customIds.content ?? `scroll-area:${id}:content`,
            corner: customIds.corner ?? `scroll-area:${id}:corner`,
            scrollbar: (orientation: Orientation) =>
                customIds.scrollbar?.(orientation) ??
                `scroll-area:${id}:scrollbar:${orientation}`,
            thumb: (orientation: Orientation) =>
                customIds.thumb?.(orientation) ??
                `scroll-area:${id}:thumb:${orientation}`,
        },
        scrollTo(options) {
            service.send({ type: "SCROLL.TO", options });
        },
        scrollToEdge(details) {
            service.send({ type: "SCROLL.TO_EDGE", details });
        },
        getScrollbarState(props?: ScrollbarProps): ScrollbarState {
            const orientation = props?.orientation ?? "vertical";
            const hasOverflow =
                orientation === "vertical" ? hasOverflowY : hasOverflowX;
            const isDraggingThis = dragging && dragOrientation === orientation;
            return {
                orientation,
                visible: hasOverflow && (hovering || scrolling || dragging),
                hovering,
                scrolling,
                dragging: isDraggingThis,
            };
        },
    };
}
