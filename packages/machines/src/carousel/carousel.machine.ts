import { createMachine } from "@pureform/fsm-core";

import type {
    CarouselAutoplay,
    CarouselResolvedProps,
    CarouselSchema,
} from "./carousel.types";

const DEFAULT_AUTOPLAY_DELAY = 4000;

const computeMaxPage = (slideCount: number, slidesPerPage: number): number => {
    if (slideCount <= 0) return 0;
    const perPage = Math.max(1, Math.floor(slidesPerPage));
    return Math.max(0, slideCount - perPage);
};

const clampPage = (
    page: number,
    slideCount: number,
    slidesPerPage = 1,
): number => {
    const max = computeMaxPage(slideCount, slidesPerPage);
    return Math.min(Math.max(Math.round(page), 0), max);
};

const resolveStep = (
    slidesPerMove: number | "auto",
    slidesPerPage: number,
): number =>
    slidesPerMove === "auto"
        ? Math.max(1, Math.floor(slidesPerPage))
        : Math.max(1, Math.floor(slidesPerMove));

const resolveAutoplayDelay = (
    autoplay: CarouselAutoplay | undefined,
): number => {
    if (typeof autoplay === "object" && autoplay !== null) {
        return Math.max(1, autoplay.delay);
    }
    return DEFAULT_AUTOPLAY_DELAY;
};

const isAutoplayEnabled = (
    autoplay: CarouselAutoplay | undefined,
    reducedMotion: boolean,
): boolean => Boolean(autoplay) && !reducedMotion;

const initialSlidesInView = (
    page: number,
    slideCount: number,
    slidesPerPage: number,
): number[] => {
    if (slideCount <= 0) return [];
    const perPage = Math.max(1, Math.floor(slidesPerPage));
    const end = Math.min(slideCount, page + perPage);
    const result: number[] = [];
    for (let i = page; i < end; i++) {
        result.push(i);
    }
    return result;
};

const snapPointAt = (points: readonly number[], page: number): number =>
    points[page] ?? 0;

const arrayEqual = (a: readonly number[], b: readonly number[]): boolean =>
    a.length === b.length && a.every((v, i) => v === b[i]);

export const machine = createMachine<CarouselSchema>({
    id: "carousel",

    props: ({ props: input }): CarouselResolvedProps => ({
        id: input.id ?? "",
        ids: input.ids,
        dir: input.dir ?? "ltr",
        orientation: input.orientation ?? "horizontal",
        slideCount: Math.max(0, input.slideCount ?? 0),
        slidesPerPage: Math.max(1, input.slidesPerPage ?? 1),
        slidesPerMove: input.slidesPerMove ?? 1,
        autoSize: input.autoSize ?? false,
        spacing: input.spacing,
        snapType: input.snapType ?? "mandatory",
        translations: input.translations,
        autoplay: input.autoplay,
        onAutoplayStatusChange: input.onAutoplayStatusChange,
        inViewThreshold: input.inViewThreshold ?? 0.6,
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

    exit: [
        ({ refs }) => {
            refs.get("onDispose")?.();
        },
    ],

    refs: () => ({
        onDispose: null,
    }),

    context: ({ bindable, prop }) => {
        const initPage = clampPage(
            prop("page") ?? prop("defaultPage"),
            prop("slideCount"),
            prop("slidesPerPage"),
        );
        return {
            page: bindable<number>(() => ({
                defaultValue: clampPage(
                    prop("defaultPage"),
                    prop("slideCount"),
                    prop("slidesPerPage"),
                ),
                value:
                    prop("page") === undefined
                        ? undefined
                        : clampPage(
                              prop("page")!,
                              prop("slideCount"),
                              prop("slidesPerPage"),
                          ),
            })),
            pageSnapPoints: bindable<readonly number[]>(() => ({
                defaultValue: [],
            })),
            isDragging: bindable<boolean>(() => ({
                defaultValue: false,
            })),
            isPlaying: bindable<boolean>(() => ({
                defaultValue: isAutoplayEnabled(
                    prop("autoplay"),
                    prop("reducedMotion"),
                ),
            })),
            slidesInView: bindable<readonly number[]>(() => ({
                defaultValue: initialSlidesInView(
                    initPage,
                    prop("slideCount"),
                    prop("slidesPerPage"),
                ),
                isEqual: arrayEqual,
            })),
        };
    },

    computed: {
        isHorizontal: ({ prop }) => prop("orientation") === "horizontal",
        isRtl: ({ prop }) => prop("dir") === "rtl",
        maxPage: ({ prop }) =>
            computeMaxPage(prop("slideCount"), prop("slidesPerPage")),
        totalPages: ({ prop }) => {
            const count = prop("slideCount");
            if (count <= 0) return 0;
            const max = computeMaxPage(count, prop("slidesPerPage"));
            return max + 1;
        },
        moveStep: ({ prop }) =>
            resolveStep(prop("slidesPerMove"), prop("slidesPerPage")),
        autoplayDelay: ({ prop }) => resolveAutoplayDelay(prop("autoplay")),
        canScrollNext: ({ context, prop }) => {
            const max = computeMaxPage(
                prop("slideCount"),
                prop("slidesPerPage"),
            );
            return prop("loop") ? max > 0 : context.get("page") < max;
        },
        canScrollPrev: ({ context, prop }) => {
            const max = computeMaxPage(
                prop("slideCount"),
                prop("slidesPerPage"),
            );
            return prop("loop") ? max > 0 : context.get("page") > 0;
        },
    },

    watch: ({ track, context, prop }) => {
        track(
            () => [prop("slideCount"), prop("slidesPerPage")],
            () => {
                const current = context.get("page");
                const clamped = clampPage(
                    current,
                    prop("slideCount"),
                    prop("slidesPerPage"),
                );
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
        track(
            () => [isAutoplayEnabled(prop("autoplay"), prop("reducedMotion"))],
            () => {
                const enabled = isAutoplayEnabled(
                    prop("autoplay"),
                    prop("reducedMotion"),
                );
                if (enabled !== context.get("isPlaying")) {
                    context.set("isPlaying", enabled);
                    prop("onAutoplayStatusChange")?.({ isPlaying: enabled });
                }
            },
        );
    },

    on: {
        "PAGE.SET": {
            actions: [
                ({ context, event, prop }) => {
                    const next = clampPage(
                        event.page,
                        prop("slideCount"),
                        prop("slidesPerPage"),
                    );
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
                    const max = computeMaxPage(
                        prop("slideCount"),
                        prop("slidesPerPage"),
                    );
                    if (max <= 0) return;
                    const current = context.get("page");
                    const step = resolveStep(
                        prop("slidesPerMove"),
                        prop("slidesPerPage"),
                    );
                    const next =
                        current < max
                            ? Math.min(max, current + step)
                            : prop("loop")
                              ? 0
                              : max;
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
                    const max = computeMaxPage(
                        prop("slideCount"),
                        prop("slidesPerPage"),
                    );
                    if (max <= 0) return;
                    const current = context.get("page");
                    const step = resolveStep(
                        prop("slidesPerMove"),
                        prop("slidesPerPage"),
                    );
                    const next =
                        current > 0
                            ? Math.max(0, current - step)
                            : prop("loop")
                              ? max
                              : 0;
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
        "AUTOPLAY.START": {
            actions: [
                ({ context, prop }) => {
                    if (prop("reducedMotion")) return;
                    if (context.get("isPlaying")) return;
                    context.set("isPlaying", true);
                    prop("onAutoplayStatusChange")?.({ isPlaying: true });
                },
            ],
        },
        "AUTOPLAY.PAUSE": {
            actions: [
                ({ context, prop }) => {
                    if (!context.get("isPlaying")) return;
                    context.set("isPlaying", false);
                    prop("onAutoplayStatusChange")?.({ isPlaying: false });
                },
            ],
        },
        "AUTOPLAY.TOGGLE": {
            actions: [
                ({ context, prop }) => {
                    const playing = context.get("isPlaying");
                    if (!playing && prop("reducedMotion")) return;
                    const next = !playing;
                    context.set("isPlaying", next);
                    prop("onAutoplayStatusChange")?.({ isPlaying: next });
                },
            ],
        },
        "AUTOPLAY.TICK": {
            actions: [
                ({ context, prop }) => {
                    if (!context.get("isPlaying")) return;
                    const max = computeMaxPage(
                        prop("slideCount"),
                        prop("slidesPerPage"),
                    );
                    if (max <= 0) return;
                    const current = context.get("page");
                    const step = resolveStep(
                        prop("slidesPerMove"),
                        prop("slidesPerPage"),
                    );
                    if (current >= max && !prop("loop")) {
                        context.set("isPlaying", false);
                        prop("onAutoplayStatusChange")?.({ isPlaying: false });
                        return;
                    }
                    const next =
                        current < max ? Math.min(max, current + step) : 0;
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
        "IN_VIEW.SET": {
            actions: [
                ({ context, event }) => {
                    const sorted = [...event.slides].sort((a, b) => a - b);
                    if (!arrayEqual(context.get("slidesInView"), sorted)) {
                        context.set("slidesInView", sorted);
                    }
                },
            ],
        },
        REFRESH: {
            actions: [
                ({ context, prop }) => {
                    const current = context.get("page");
                    const clamped = clampPage(
                        current,
                        prop("slideCount"),
                        prop("slidesPerPage"),
                    );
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
                                    prop("slidesPerPage"),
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
