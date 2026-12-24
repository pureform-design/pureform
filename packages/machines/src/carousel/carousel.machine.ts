import { createMachine } from "@pureform/fsm-core";

import type { CarouselResolvedProps, CarouselSchema } from "./carousel.types";

const clampPage = (page: number, slideCount: number): number => {
    const max = Math.max(0, slideCount - 1);
    return Math.min(Math.max(Math.round(page), 0), max);
};

const snapPointAt = (points: readonly number[], page: number): number =>
    points[page] ?? 0;

export const machine = createMachine<CarouselSchema>({
    id: "carousel",

    props: ({ props: input }): CarouselResolvedProps => ({
        id: input.id ?? "",
        ids: input.ids,
        dir: input.dir ?? "ltr",
        orientation: input.orientation ?? "horizontal",
        slideCount: Math.max(0, input.slideCount ?? 0),
        page: input.page,
        defaultPage: input.defaultPage ?? 0,
        onPageChange: input.onPageChange,
        onDragStatusChange: input.onDragStatusChange,
        allowMouseDrag: input.allowMouseDrag ?? false,
        loop: input.loop ?? false,
        padding: input.padding,
        reducedMotion: input.reducedMotion ?? false,
        itemInteractionSource: input.itemInteractionSource,
    }),

    initialState: () => "idle",

    context: ({ bindable, prop }) => ({
        page: bindable<number>(() => ({
            defaultValue: clampPage(prop("defaultPage"), prop("slideCount")),
            value:
                prop("page") === undefined
                    ? undefined
                    : clampPage(prop("page")!, prop("slideCount")),
        })),
        pageSnapPoints: bindable<readonly number[]>(() => ({
            defaultValue: [],
        })),
        isDragging: bindable<boolean>(() => ({
            defaultValue: false,
        })),
    }),

    computed: {
        isHorizontal: ({ prop }) => prop("orientation") === "horizontal",
        isRtl: ({ prop }) => prop("dir") === "rtl",
        maxPage: ({ prop }) => Math.max(0, prop("slideCount") - 1),
        canScrollNext: ({ context, prop }) => {
            const max = Math.max(0, prop("slideCount") - 1);
            return prop("loop")
                ? prop("slideCount") > 1
                : context.get("page") < max;
        },
        canScrollPrev: ({ context, prop }) => {
            return prop("loop")
                ? prop("slideCount") > 1
                : context.get("page") > 0;
        },
    },

    watch: ({ track, context, prop }) => {
        track(
            () => [prop("slideCount")],
            () => {
                const current = context.get("page");
                const clamped = clampPage(current, prop("slideCount"));
                if (clamped !== current) {
                    if (prop("page") === undefined) {
                        context.set("page", clamped);
                    }
                    prop("onPageChange")?.({
                        page: clamped,
                        pageSnapPoint: snapPointAt(
                            context.get("pageSnapPoints"),
                            clamped,
                        ),
                    });
                }
            },
        );
    },

    on: {
        "PAGE.SET": {
            actions: [
                ({ context, event, prop }) => {
                    const next = clampPage(event.page, prop("slideCount"));
                    if (next === context.get("page")) return;
                    const points = context.get("pageSnapPoints");
                    if (prop("page") === undefined) {
                        context.set("page", next);
                    }
                    prop("onPageChange")?.({
                        page: next,
                        pageSnapPoint: snapPointAt(points, next),
                    });
                },
            ],
        },
        "PAGE.NEXT": {
            actions: [
                ({ context, prop }) => {
                    const count = prop("slideCount");
                    if (count <= 1) return;
                    const current = context.get("page");
                    const max = count - 1;
                    const next =
                        current < max ? current + 1 : prop("loop") ? 0 : max;
                    if (next === current) return;
                    const points = context.get("pageSnapPoints");
                    if (prop("page") === undefined) {
                        context.set("page", next);
                    }
                    prop("onPageChange")?.({
                        page: next,
                        pageSnapPoint: snapPointAt(points, next),
                    });
                },
            ],
        },
        "PAGE.PREV": {
            actions: [
                ({ context, prop }) => {
                    const count = prop("slideCount");
                    if (count <= 1) return;
                    const current = context.get("page");
                    const max = count - 1;
                    const next =
                        current > 0 ? current - 1 : prop("loop") ? max : 0;
                    if (next === current) return;
                    const points = context.get("pageSnapPoints");
                    if (prop("page") === undefined) {
                        context.set("page", next);
                    }
                    prop("onPageChange")?.({
                        page: next,
                        pageSnapPoint: snapPointAt(points, next),
                    });
                },
            ],
        },
        "SNAP_POINTS.SET": {
            actions: [
                ({ context, event }) => {
                    context.set("pageSnapPoints", event.points);
                },
            ],
        },
    },

    states: {
        idle: {
            on: {
                "DRAG.START": {
                    target: "dragging",
                    actions: [
                        ({ context, prop }) => {
                            context.set("isDragging", true);
                            prop("onDragStatusChange")?.({
                                page: context.get("page"),
                                isDragging: true,
                            });
                        },
                    ],
                },
            },
        },
        dragging: {
            on: {
                "DRAG.END": {
                    target: "idle",
                    actions: [
                        ({ context, event, prop }) => {
                            context.set("isDragging", false);
                            let page = context.get("page");
                            if (event.page !== undefined) {
                                const next = clampPage(
                                    event.page,
                                    prop("slideCount"),
                                );
                                if (next !== page) {
                                    if (prop("page") === undefined) {
                                        context.set("page", next);
                                        page = next;
                                    }
                                    prop("onPageChange")?.({
                                        page: next,
                                        pageSnapPoint: snapPointAt(
                                            context.get("pageSnapPoints"),
                                            next,
                                        ),
                                    });
                                }
                            }
                            prop("onDragStatusChange")?.({
                                page,
                                isDragging: false,
                            });
                        },
                    ],
                },
            },
        },
    },
});
