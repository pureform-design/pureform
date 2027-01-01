import { createMachine } from "@pureform/fsm-core";

import type {
    Orientation,
    ScrollAreaMachine,
    ScrollAreaMetrics,
    ScrollAreaSchema,
} from "./scroll-area.types";

const INITIAL_METRICS: ScrollAreaMetrics = {
    scrollTop: 0,
    scrollLeft: 0,
    scrollHeight: 0,
    scrollWidth: 0,
    clientHeight: 0,
    clientWidth: 0,
};

function clampScroll(
    value: number,
    scrollSize: number,
    clientSize: number,
): number {
    const maxScroll = Math.max(0, scrollSize - clientSize);
    if (!Number.isFinite(value)) return 0;
    return Math.min(Math.max(0, value), maxScroll);
}

function mergeMetrics(
    prev: ScrollAreaMetrics,
    patch: Partial<ScrollAreaMetrics>,
): ScrollAreaMetrics {
    const scrollHeight = Math.max(0, patch.scrollHeight ?? prev.scrollHeight);
    const scrollWidth = Math.max(0, patch.scrollWidth ?? prev.scrollWidth);
    const clientHeight = Math.max(0, patch.clientHeight ?? prev.clientHeight);
    const clientWidth = Math.max(0, patch.clientWidth ?? prev.clientWidth);
    const scrollTop = clampScroll(
        patch.scrollTop ?? prev.scrollTop,
        scrollHeight,
        clientHeight,
    );
    const scrollLeft = clampScroll(
        patch.scrollLeft ?? prev.scrollLeft,
        scrollWidth,
        clientWidth,
    );
    return {
        scrollTop,
        scrollLeft,
        scrollHeight,
        scrollWidth,
        clientHeight,
        clientWidth,
    };
}

function metricsEqual(a: ScrollAreaMetrics, b: ScrollAreaMetrics): boolean {
    return (
        a.scrollTop === b.scrollTop &&
        a.scrollLeft === b.scrollLeft &&
        a.scrollHeight === b.scrollHeight &&
        a.scrollWidth === b.scrollWidth &&
        a.clientHeight === b.clientHeight &&
        a.clientWidth === b.clientWidth
    );
}

export const machine: ScrollAreaMachine = createMachine<ScrollAreaSchema>({
    id: "scroll-area",
    props({ props }) {
        return {
            id: props.id ?? "scroll-area",
            dir: props.dir ?? "ltr",
            ids: props.ids ?? {},
            scrollHideDelay: Math.max(0, props.scrollHideDelay ?? 600),
            onScroll: props.onScroll,
        };
    },

    initialState() {
        return "idle";
    },

    context({ bindable }) {
        return {
            metrics: bindable<ScrollAreaMetrics>(() => ({
                defaultValue: INITIAL_METRICS,
                isEqual: metricsEqual,
            })),
            hovering: bindable<boolean>(() => ({
                defaultValue: false,
            })),
            dragOrientation: bindable<Orientation | null>(() => ({
                defaultValue: null,
            })),
            scrollSeq: bindable<number>(() => ({
                defaultValue: 0,
            })),
        };
    },

    computed: {
        hasOverflowX({ context }) {
            const m = context.get("metrics");
            return m.scrollWidth > m.clientWidth;
        },
        hasOverflowY({ context }) {
            const m = context.get("metrics");
            return m.scrollHeight > m.clientHeight;
        },
        isAtTop({ context }) {
            return context.get("metrics").scrollTop <= 0;
        },
        isAtBottom({ context, computed }) {
            if (!computed("hasOverflowY")) return true;
            const m = context.get("metrics");
            return m.scrollTop + m.clientHeight >= m.scrollHeight - 1;
        },
        isAtLeft({ context, computed, prop }) {
            if (!computed("hasOverflowX")) return true;
            const m = context.get("metrics");
            if (prop("dir") === "rtl") {
                return m.scrollLeft + m.clientWidth >= m.scrollWidth - 1;
            }
            return m.scrollLeft <= 0;
        },
        isAtRight({ context, computed, prop }) {
            if (!computed("hasOverflowX")) return true;
            const m = context.get("metrics");
            if (prop("dir") === "rtl") {
                return m.scrollLeft <= 0;
            }
            return m.scrollLeft + m.clientWidth >= m.scrollWidth - 1;
        },
        thumbHeightPercent({ context, computed }) {
            if (!computed("hasOverflowY")) return 100;
            const m = context.get("metrics");
            return Math.min(100, (m.clientHeight / m.scrollHeight) * 100);
        },
        thumbWidthPercent({ context, computed }) {
            if (!computed("hasOverflowX")) return 100;
            const m = context.get("metrics");
            return Math.min(100, (m.clientWidth / m.scrollWidth) * 100);
        },
        thumbOffsetYPercent({ context, computed }) {
            if (!computed("hasOverflowY")) return 0;
            const m = context.get("metrics");
            const maxScroll = m.scrollHeight - m.clientHeight;
            if (maxScroll <= 0) return 0;
            const thumbPct = computed("thumbHeightPercent");
            return (m.scrollTop / maxScroll) * (100 - thumbPct);
        },
        thumbOffsetXPercent({ context, computed }) {
            if (!computed("hasOverflowX")) return 0;
            const m = context.get("metrics");
            const maxScroll = m.scrollWidth - m.clientWidth;
            if (maxScroll <= 0) return 0;
            const thumbPct = computed("thumbWidthPercent");
            return (m.scrollLeft / maxScroll) * (100 - thumbPct);
        },
    },

    on: {
        "METRICS.UPDATE": {
            actions: ["updateMetrics"],
        },
        POINTER_ENTER: {
            actions: ["setHovering"],
        },
        POINTER_LEAVE: {
            actions: ["clearHovering"],
        },
        "SCROLL.TO": {
            target: "scrolling",
            reenter: true,
            actions: ["applyScrollTo", "bumpScrollSeq"],
        },
        "SCROLL.TO_EDGE": {
            target: "scrolling",
            reenter: true,
            actions: ["applyScrollToEdge", "bumpScrollSeq"],
        },
    },

    states: {
        idle: {
            on: {
                SCROLL: {
                    target: "scrolling",
                    actions: ["handleScroll", "bumpScrollSeq"],
                },
                "THUMB.POINTER_DOWN": {
                    target: "dragging",
                    actions: ["startDrag"],
                },
            },
        },

        scrolling: {
            effects: ["scrollHideTimer"],
            on: {
                SCROLL: {
                    target: "scrolling",
                    reenter: true,
                    actions: ["handleScroll", "bumpScrollSeq"],
                },
                "SCROLL.END": {
                    target: "idle",
                },
                "THUMB.POINTER_DOWN": {
                    target: "dragging",
                    actions: ["startDrag"],
                },
            },
        },

        dragging: {
            on: {
                "THUMB.POINTER_MOVE": {
                    actions: ["dragThumb"],
                },
                "THUMB.POINTER_UP": {
                    target: "idle",
                    actions: ["endDrag"],
                },
                SCROLL: {
                    actions: ["handleScroll"],
                },
            },
        },
    },

    implementations: {
        effects: {
            scrollHideTimer({ prop, send }) {
                const delay = prop("scrollHideDelay");
                const timer = setTimeout(() => {
                    send({ type: "SCROLL.END" });
                }, delay);
                return () => clearTimeout(timer);
            },
        },

        actions: {
            updateMetrics({ context, event }) {
                if (event.type !== "METRICS.UPDATE") return;
                const next = mergeMetrics(
                    context.get("metrics"),
                    event.metrics,
                );
                context.set("metrics", next);
            },
            handleScroll({ context, event, prop }) {
                if (event.type !== "SCROLL") return;
                const next = mergeMetrics(
                    context.get("metrics"),
                    event.metrics,
                );
                context.set("metrics", next);
                prop("onScroll")?.(next);
            },
            applyScrollTo({ context, event, prop }) {
                if (event.type !== "SCROLL.TO") return;
                const patch: Partial<ScrollAreaMetrics> = {
                    ...(event.options.top !== undefined
                        ? { scrollTop: event.options.top }
                        : {}),
                    ...(event.options.left !== undefined
                        ? { scrollLeft: event.options.left }
                        : {}),
                };
                const next = mergeMetrics(context.get("metrics"), patch);
                context.set("metrics", next);
                prop("onScroll")?.(next);
            },
            applyScrollToEdge({ context, event, prop }) {
                if (event.type !== "SCROLL.TO_EDGE") return;
                const m = context.get("metrics");
                const edge = event.details.edge;
                const rtl = prop("dir") === "rtl";
                const maxX = Math.max(0, m.scrollWidth - m.clientWidth);
                const patch: Partial<ScrollAreaMetrics> =
                    edge === "top"
                        ? { scrollTop: 0 }
                        : edge === "bottom"
                          ? {
                                scrollTop: Math.max(
                                    0,
                                    m.scrollHeight - m.clientHeight,
                                ),
                            }
                          : edge === "left"
                            ? { scrollLeft: rtl ? maxX : 0 }
                            : { scrollLeft: rtl ? 0 : maxX };
                const next = mergeMetrics(m, patch);
                context.set("metrics", next);
                prop("onScroll")?.(next);
            },
            bumpScrollSeq({ context }) {
                context.set("scrollSeq", context.get("scrollSeq") + 1);
            },
            setHovering({ context }) {
                context.set("hovering", true);
            },
            clearHovering({ context }) {
                context.set("hovering", false);
            },
            startDrag({ context, event }) {
                if (event.type !== "THUMB.POINTER_DOWN") return;
                context.set("dragOrientation", event.orientation);
            },
            dragThumb({ context, event, prop }) {
                if (event.type !== "THUMB.POINTER_MOVE") return;
                const m = context.get("metrics");
                const patch: Partial<ScrollAreaMetrics> =
                    event.orientation === "vertical"
                        ? {
                              scrollTop:
                                  m.scrollTop +
                                  event.deltaRatio *
                                      Math.max(
                                          0,
                                          m.scrollHeight - m.clientHeight,
                                      ),
                          }
                        : {
                              scrollLeft:
                                  m.scrollLeft +
                                  event.deltaRatio *
                                      Math.max(
                                          0,
                                          m.scrollWidth - m.clientWidth,
                                      ),
                          };
                const next = mergeMetrics(m, patch);
                context.set("metrics", next);
                prop("onScroll")?.(next);
            },
            endDrag({ context }) {
                context.set("dragOrientation", null);
            },
        },
    },
});
