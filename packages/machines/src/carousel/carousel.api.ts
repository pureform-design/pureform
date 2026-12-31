import type { CarouselApi, CarouselService } from "./carousel.types";

export function createApi(service: CarouselService): CarouselApi {
    const id = service.prop("id");
    const ids = service.prop("ids");
    const rootId = ids?.root ?? `carousel:${id}:root`;
    const itemGroupId = ids?.itemGroup ?? `carousel:${id}:item-group`;
    const controlId = ids?.control ?? `carousel:${id}:control`;
    const prevTriggerId = ids?.prevTrigger ?? `carousel:${id}:prev-trigger`;
    const nextTriggerId = ids?.nextTrigger ?? `carousel:${id}:next-trigger`;
    const indicatorGroupId =
        ids?.indicatorGroup ?? `carousel:${id}:indicator-group`;
    const autoplayTriggerId =
        ids?.autoplayTrigger ?? `carousel:${id}:autoplay-trigger`;
    const itemId = (index: number) =>
        ids?.item?.(index) ?? `carousel:${id}:item:${index}`;
    const indicatorId = (index: number) =>
        ids?.indicator?.(index) ?? `carousel:${id}:indicator:${index}`;

    const page = service.context.get("page");
    const slidesInView = service.context.get("slidesInView");
    const maxPage = service.computed("maxPage");
    const totalPages = service.computed("totalPages");
    const translations = service.prop("translations");

    return {
        page,
        pageSnapPoints: service.context.get("pageSnapPoints"),
        isDragging: service.context.get("isDragging"),
        isPlaying: service.context.get("isPlaying"),
        autoplayDelay: service.computed("autoplayDelay"),
        slidesInView,
        isInView(index) {
            return slidesInView.includes(index);
        },
        canScrollNext: service.computed("canScrollNext"),
        canScrollPrev: service.computed("canScrollPrev"),
        slideCount: service.prop("slideCount"),
        slidesPerPage: service.prop("slidesPerPage"),
        slidesPerMove: service.prop("slidesPerMove"),
        autoSize: service.prop("autoSize"),
        spacing: service.prop("spacing"),
        snapType: service.prop("snapType"),
        inViewThreshold: service.prop("inViewThreshold"),
        translations,
        orientation: service.prop("orientation"),
        dir: service.prop("dir"),
        allowMouseDrag: service.prop("allowMouseDrag"),
        reducedMotion: service.prop("reducedMotion"),
        padding: service.prop("padding"),
        rootId,
        itemGroupId,
        controlId,
        prevTriggerId,
        nextTriggerId,
        indicatorGroupId,
        autoplayTriggerId,
        itemId,
        indicatorId,
        getProgress() {
            if (maxPage <= 0) return 0;
            return Math.min(1, Math.max(0, page / maxPage));
        },
        getProgressText() {
            if (totalPages <= 0) {
                return translations?.progressText?.(0, 0) ?? "0 / 0";
            }
            return (
                translations?.progressText?.(page + 1, totalPages) ??
                `${page + 1} / ${totalPages}`
            );
        },
        refresh() {
            service.send({ type: "REFRESH" });
        },
        play() {
            service.send({ type: "AUTOPLAY.START" });
        },
        pause() {
            service.send({ type: "AUTOPLAY.PAUSE" });
        },
        toggleAutoplay() {
            service.send({ type: "AUTOPLAY.TOGGLE" });
        },
        setSlidesInView(slides) {
            service.send({ type: "IN_VIEW.SET", slides });
        },
        scrollTo(nextPage) {
            service.send({ type: "PAGE.SET", page: nextPage });
        },
        scrollToIndex(index) {
            service.send({ type: "PAGE.SET", page: index });
        },
        scrollNext() {
            service.send({ type: "PAGE.NEXT" });
        },
        scrollPrev() {
            service.send({ type: "PAGE.PREV" });
        },
        setSnapPoints(points) {
            service.send({ type: "SNAP_POINTS.SET", points });
        },
        startDrag() {
            service.send({ type: "DRAG.START" });
        },
        endDrag(nextPage) {
            service.send({ type: "DRAG.END", page: nextPage });
        },
    };
}
