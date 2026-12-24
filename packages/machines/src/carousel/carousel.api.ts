import type { CarouselApi, CarouselService } from "./carousel.types";

export function createApi(service: CarouselService): CarouselApi {
    const id = service.prop("id");
    const ids = service.prop("ids");
    const rootId = ids?.root ?? `carousel:${id}:root`;
    const itemGroupId = ids?.itemGroup ?? `carousel:${id}:item-group`;
    const itemId = (index: number) =>
        ids?.item?.(index) ?? `carousel:${id}:item:${index}`;

    return {
        page: service.context.get("page"),
        pageSnapPoints: service.context.get("pageSnapPoints"),
        isDragging: service.context.get("isDragging"),
        canScrollNext: service.computed("canScrollNext"),
        canScrollPrev: service.computed("canScrollPrev"),
        slideCount: service.prop("slideCount"),
        orientation: service.prop("orientation"),
        dir: service.prop("dir"),
        allowMouseDrag: service.prop("allowMouseDrag"),
        reducedMotion: service.prop("reducedMotion"),
        padding: service.prop("padding"),
        rootId,
        itemGroupId,
        itemId,
        scrollTo(page) {
            service.send({ type: "PAGE.SET", page });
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
        endDrag(page) {
            service.send({ type: "DRAG.END", page });
        },
    };
}
