// Web DOM connector for the pure @pureform/machines/carousel state machine.

import { dataAttr } from "@pureform/fsm-web";
import * as carousel from "@pureform/machines/carousel";
import { rovingIndex } from "@pureform/machines/interaction";

import type { WebNormalizeProps } from "./button";
import { itemInteractionHandlers } from "./item-interaction";

const identityNormalize: WebNormalizeProps = (props) => props;

const ITEM_SELECTOR = '[data-part="item"]';
const MASK_SELECTOR = '[data-part="mask"]';

export interface CarouselWebApi extends Omit<
    carousel.Api,
    "scrollTo" | "scrollToIndex" | "scrollNext" | "scrollPrev"
> {
    readonly scrollTo: (page: number, instant?: boolean) => void;
    readonly scrollToIndex: (index: number, instant?: boolean) => void;
    readonly scrollNext: (instant?: boolean) => void;
    readonly scrollPrev: (instant?: boolean) => void;
    readonly syncScroll: (instant?: boolean) => void;
    readonly getRootProps: () => Record<string, unknown>;
    readonly getItemGroupProps: () => Record<string, unknown>;
    readonly getItemProps: (
        props: carousel.ItemProps,
    ) => Record<string, unknown>;
    readonly getMaskProps: (
        props: carousel.MaskProps,
    ) => Record<string, unknown>;
    readonly getContentProps: (
        props: carousel.ItemProps,
    ) => Record<string, unknown>;
    readonly getControlProps: () => Record<string, unknown>;
    readonly getPrevTriggerProps: () => Record<string, unknown>;
    readonly getNextTriggerProps: () => Record<string, unknown>;
    readonly getIndicatorGroupProps: () => Record<string, unknown>;
    readonly getIndicatorProps: (
        props: carousel.IndicatorProps,
    ) => Record<string, unknown>;
    readonly getAutoplayTriggerProps: () => Record<string, unknown>;
}

interface CarouselDomState {
    start: number;
    scrollStart: number;
    pointerId: number | null;
    lastSyncedPage: number | null;
    programmatic: boolean;
    programmaticTimer: ReturnType<typeof setTimeout> | null;
    autoplayTimer: ReturnType<typeof setInterval> | null;
    autoplayDelay: number | null;
    autoplayTick: (() => void) | null;
    hovered: boolean;
    focused: boolean;
    intersectionObserver: IntersectionObserver | null;
    observedGroup: HTMLElement | null;
    observedThreshold: number | readonly number[] | null;
    observedItems: Set<HTMLElement>;
    visibleSet: Set<number>;
    observeGroupFn: ((group: HTMLElement | null) => void) | null;
    itemGroupRef: (el: HTMLElement | null) => void;
}

function thresholdsEqual(
    a: number | readonly number[] | null,
    b: number | readonly number[] | null,
): boolean {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) {
        return a.length === b.length && a.every((v, i) => v === b[i]);
    }
    return false;
}

const domStateByService = new WeakMap<object, CarouselDomState>();

function carouselServiceKey(service: object): object {
    return (service as { readonly refs?: object }).refs ?? service;
}

function getDomState(service: object): CarouselDomState {
    const owner = carouselServiceKey(service);
    let state = domStateByService.get(owner);
    if (!state) {
        const entry: CarouselDomState = {
            start: 0,
            scrollStart: 0,
            pointerId: null,
            lastSyncedPage: null,
            programmatic: false,
            programmaticTimer: null,
            autoplayTimer: null,
            autoplayDelay: null,
            autoplayTick: null,
            hovered: false,
            focused: false,
            intersectionObserver: null,
            observedGroup: null,
            observedThreshold: null,
            observedItems: new Set<HTMLElement>(),
            visibleSet: new Set<number>(),
            observeGroupFn: null,
            itemGroupRef(el: HTMLElement | null) {
                entry.observeGroupFn?.(el);
            },
        };
        state = entry;
        domStateByService.set(owner, state);
    }
    return state;
}

function prefersReducedMotion(): boolean {
    if (
        typeof window === "undefined" ||
        typeof window.matchMedia !== "function"
    ) {
        return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Cleans up autoplay timers, IntersectionObserver, and programmatic scroll timers for a carousel service. */
export function endCarouselInteractions(owner: object): void {
    const key = carouselServiceKey(owner);
    const state = domStateByService.get(key);
    if (!state) return;
    if (state.programmaticTimer !== null) {
        clearTimeout(state.programmaticTimer);
        state.programmaticTimer = null;
    }
    state.programmatic = false;
    if (state.autoplayTimer !== null) {
        clearInterval(state.autoplayTimer);
        state.autoplayTimer = null;
        state.autoplayDelay = null;
    }
    state.autoplayTick = null;
    if (state.intersectionObserver) {
        state.intersectionObserver.disconnect();
        state.intersectionObserver = null;
        state.observedGroup = null;
    }
    state.visibleSet.clear();
}

function nearestGroupIndex(
    group: HTMLElement | null,
    orientation: carousel.CarouselOrientation,
    dir: carousel.CarouselDirection,
): number | undefined {
    if (!group) return undefined;
    const items = [...group.querySelectorAll<HTMLElement>(ITEM_SELECTOR)];
    if (items.length === 0) return undefined;
    if (orientation === "horizontal") {
        const maxScroll = Math.max(0, group.scrollWidth - group.clientWidth);
        if (maxScroll > 0) {
            const scrolled = Math.abs(group.scrollLeft);
            if (scrolled >= maxScroll - 1) return items.length - 1;
        }
    } else {
        const maxScroll = Math.max(0, group.scrollHeight - group.clientHeight);
        if (maxScroll > 0 && group.scrollTop >= maxScroll - 1) {
            return items.length - 1;
        }
    }
    const groupRect = group.getBoundingClientRect();
    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < items.length; i++) {
        const rect = items[i]!.getBoundingClientRect();
        const dist =
            orientation === "horizontal"
                ? dir === "rtl"
                    ? Math.abs(groupRect.right - rect.right)
                    : Math.abs(rect.left - groupRect.left)
                : Math.abs(rect.top - groupRect.top);
        if (dist < bestDistance) {
            bestDistance = dist;
            bestIndex = i;
        }
    }
    return bestIndex;
}

function scrollGroupToIndex(
    group: HTMLElement | null,
    index: number,
    orientation: carousel.CarouselOrientation,
    dir: carousel.CarouselDirection,
    instant: boolean,
): boolean {
    if (!group) return false;
    const items = [...group.querySelectorAll<HTMLElement>(ITEM_SELECTOR)];
    if (index < 0 || index >= items.length) return false;
    const first = items[0]!;
    const target = items[index]!;
    const behavior: ScrollBehavior = instant ? "instant" : "smooth";
    if (orientation === "horizontal") {
        const left =
            dir === "rtl"
                ? target.getBoundingClientRect().right -
                  first.getBoundingClientRect().right
                : target.getBoundingClientRect().left -
                  first.getBoundingClientRect().left;
        group.scrollTo({ left, behavior });
    } else {
        const top =
            target.getBoundingClientRect().top -
            first.getBoundingClientRect().top;
        group.scrollTo({ top, behavior });
    }
    return true;
}

export function connectCarouselWeb(
    service: carousel.Service,
    normalize: WebNormalizeProps = identityNormalize,
): CarouselWebApi {
    const api = carousel.createApi(service);
    const itemInteractionSource = service.prop("itemInteractionSource");
    const isHorizontal = api.orientation === "horizontal";
    const drag = getDomState(service);
    const translations = api.translations;

    service.refs.set("onDispose", () => {
        endCarouselInteractions(service);
    });

    const getGroup = (): HTMLElement | null =>
        typeof document === "undefined"
            ? null
            : document.getElementById(api.itemGroupId);

    const clearProgrammatic = () => {
        if (drag.programmaticTimer !== null) {
            clearTimeout(drag.programmaticTimer);
            drag.programmaticTimer = null;
        }
        drag.programmatic = false;
    };

    const programmaticScroll = (
        group: HTMLElement | null,
        page: number,
        instant: boolean,
    ): boolean => {
        if (!group) return false;
        clearProgrammatic();
        drag.programmatic = true;
        const scrolled = scrollGroupToIndex(
            group,
            page,
            api.orientation,
            api.dir,
            instant,
        );
        if (!scrolled) {
            drag.programmatic = false;
            return false;
        }
        drag.lastSyncedPage = page;
        drag.programmaticTimer = setTimeout(
            () => {
                drag.programmatic = false;
                drag.programmaticTimer = null;
            },
            instant ? 50 : 450,
        );
        return true;
    };

    const isControlled = () => service.prop("page") !== undefined;

    const stopAutoplayTimer = () => {
        if (drag.autoplayTimer !== null) {
            clearInterval(drag.autoplayTimer);
            drag.autoplayTimer = null;
            drag.autoplayDelay = null;
        }
    };

    const runAutoplayTick = () => {
        if (
            !service.context.get("isPlaying") ||
            drag.hovered ||
            drag.focused ||
            service.prop("reducedMotion") ||
            prefersReducedMotion()
        ) {
            stopAutoplayTimer();
            return;
        }
        service.send({ type: "AUTOPLAY.TICK" });
        const nextPage = service.context.get("page");
        if (!isControlled()) {
            programmaticScroll(
                getGroup(),
                nextPage,
                service.prop("reducedMotion"),
            );
        }
        if (!service.context.get("isPlaying")) {
            stopAutoplayTimer();
        }
    };

    const syncAutoplay = () => {
        if (typeof window === "undefined" || typeof document === "undefined") {
            stopAutoplayTimer();
            return;
        }
        const shouldRun =
            service.context.get("isPlaying") &&
            !drag.hovered &&
            !drag.focused &&
            !service.prop("reducedMotion") &&
            !prefersReducedMotion();

        if (!shouldRun) {
            stopAutoplayTimer();
            return;
        }

        drag.autoplayTick = runAutoplayTick;
        const delay = service.computed("autoplayDelay");
        if (drag.autoplayTimer !== null && drag.autoplayDelay === delay) {
            return;
        }
        stopAutoplayTimer();
        drag.autoplayDelay = delay;
        drag.autoplayTimer = setInterval(() => {
            drag.autoplayTick?.();
        }, delay);
    };

    const disconnectObserver = () => {
        if (drag.intersectionObserver) {
            drag.intersectionObserver.disconnect();
            drag.intersectionObserver = null;
            drag.observedGroup = null;
            drag.observedThreshold = null;
            drag.observedItems.clear();
        }
    };

    const observeGroup = (group: HTMLElement | null, force = false) => {
        if (!group) {
            disconnectObserver();
            return;
        }
        if (typeof IntersectionObserver === "undefined") return;
        const threshold = service.prop("inViewThreshold");
        if (
            !force &&
            drag.observedGroup === group &&
            drag.intersectionObserver &&
            thresholdsEqual(drag.observedThreshold, threshold)
        ) {
            const currentItems = new Set(
                group.querySelectorAll<HTMLElement>(ITEM_SELECTOR),
            );
            let visibleChanged = false;
            for (const item of [...drag.observedItems]) {
                if (!currentItems.has(item)) {
                    drag.intersectionObserver.unobserve(item);
                    drag.observedItems.delete(item);
                    const idxAttr = item.dataset.index;
                    if (idxAttr !== undefined) {
                        const idx = Number.parseInt(idxAttr, 10);
                        if (!Number.isNaN(idx) && drag.visibleSet.delete(idx)) {
                            visibleChanged = true;
                        }
                    }
                }
            }
            for (const item of currentItems) {
                if (!drag.observedItems.has(item)) {
                    drag.intersectionObserver.observe(item);
                    drag.observedItems.add(item);
                }
            }
            if (visibleChanged) {
                service.send({
                    type: "IN_VIEW.SET",
                    slides: [...drag.visibleSet],
                });
            }
            return;
        }
        disconnectObserver();
        drag.visibleSet.clear();
        const observer = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    const idxAttr = (entry.target as HTMLElement).dataset.index;
                    if (idxAttr === undefined) continue;
                    const idx = Number.parseInt(idxAttr, 10);
                    if (Number.isNaN(idx)) continue;
                    if (entry.isIntersecting) {
                        drag.visibleSet.add(idx);
                    } else {
                        drag.visibleSet.delete(idx);
                    }
                }
                service.send({
                    type: "IN_VIEW.SET",
                    slides: [...drag.visibleSet],
                });
            },
            {
                root: group,
                threshold,
            },
        );
        const items = group.querySelectorAll<HTMLElement>(ITEM_SELECTOR);
        for (const item of items) {
            observer.observe(item);
            drag.observedItems.add(item);
        }
        drag.intersectionObserver = observer;
        drag.observedGroup = group;
        drag.observedThreshold = Array.isArray(threshold)
            ? [...threshold]
            : threshold;
    };
    drag.observeGroupFn = (el) => {
        observeGroup(el);
    };
    if (drag.observedGroup) {
        observeGroup(drag.observedGroup);
    }

    syncAutoplay();

    const restoreIfRejected = (group: HTMLElement | null, landed: number) => {
        if (!isControlled()) return;
        queueMicrotask(() => {
            if (drag.pointerId !== null) return;
            const currentPage = carousel.createApi(service).page;
            if (currentPage === landed) return;
            programmaticScroll(group, currentPage, true);
        });
    };

    const syncScroll = (instant?: boolean) => {
        const page = api.page;
        if (drag.lastSyncedPage === page) return;
        const initial = drag.lastSyncedPage === null;
        if (initial && page === 0) {
            drag.lastSyncedPage = 0;
            return;
        }
        programmaticScroll(
            getGroup(),
            page,
            initial ? true : (instant ?? api.reducedMotion),
        );
    };

    const scrollTo = (page: number, instant?: boolean) => {
        const max = service.computed("maxPage");
        const clamped = Math.min(Math.max(Math.round(page), 0), max);
        api.scrollTo(clamped);
        if (!isControlled()) {
            programmaticScroll(
                getGroup(),
                clamped,
                instant ?? api.reducedMotion,
            );
        }
    };

    const scrollNext = (instant?: boolean) => {
        const max = service.computed("maxPage");
        if (max <= 0) return;
        const step = service.computed("moveStep");
        const next =
            api.page < max
                ? Math.min(max, api.page + step)
                : service.prop("loop")
                  ? 0
                  : max;
        api.scrollNext();
        if (!isControlled()) {
            programmaticScroll(getGroup(), next, instant ?? api.reducedMotion);
        }
    };

    const scrollPrev = (instant?: boolean) => {
        const max = service.computed("maxPage");
        if (max <= 0) return;
        const step = service.computed("moveStep");
        const next =
            api.page > 0
                ? Math.max(0, api.page - step)
                : service.prop("loop")
                  ? max
                  : 0;
        api.scrollPrev();
        if (!isControlled()) {
            programmaticScroll(getGroup(), next, instant ?? api.reducedMotion);
        }
    };

    const play = () => {
        api.play();
        syncAutoplay();
    };

    const pause = () => {
        api.pause();
        syncAutoplay();
    };

    const toggleAutoplay = () => {
        api.toggleAutoplay();
        syncAutoplay();
    };

    const refresh = () => {
        api.refresh();
        observeGroup(getGroup(), true);
        syncAutoplay();
    };

    return {
        ...api,
        play,
        pause,
        toggleAutoplay,
        refresh,
        scrollTo,
        scrollToIndex: scrollTo,
        scrollNext,
        scrollPrev,
        syncScroll,

        getRootProps() {
            return normalize({
                ...carousel.parts.root.attrs,
                id: api.rootId,
                role: "region",
                "aria-roledescription": "carousel",
                "aria-label": translations?.root,
                dir: api.dir,
                "data-orientation": api.orientation,
                onPointerEnter() {
                    drag.hovered = true;
                    syncAutoplay();
                },
                onPointerLeave() {
                    drag.hovered = false;
                    syncAutoplay();
                },
                onFocus() {
                    drag.focused = true;
                    syncAutoplay();
                },
                onBlur(event: FocusEvent) {
                    const root = event.currentTarget as HTMLElement | null;
                    const related = event.relatedTarget as Node | null;
                    if (root && related && root.contains(related)) return;
                    drag.focused = false;
                    syncAutoplay();
                },
            });
        },

        getItemGroupProps() {
            const snapType = api.snapType;
            const style: Record<string, unknown> = {
                display: "flex",
                flexDirection: isHorizontal ? "row" : "column",
                scrollbarWidth: "none",
                ...(api.allowMouseDrag
                    ? {
                          cursor: api.isDragging ? "grabbing" : "grab",
                          userSelect: api.isDragging ? "none" : undefined,
                      }
                    : {}),
                ...(api.spacing !== undefined ? { gap: api.spacing } : {}),
                ...(isHorizontal
                    ? {
                          overflowX: "auto",
                          scrollSnapType: api.isDragging
                              ? "none"
                              : `x ${snapType}`,
                          ...(api.padding !== undefined
                              ? {
                                    paddingInline: api.padding,
                                    scrollPaddingInline: api.padding,
                                }
                              : {}),
                      }
                    : {
                          overflowY: "auto",
                          scrollSnapType: api.isDragging
                              ? "none"
                              : `y ${snapType}`,
                          ...(api.padding !== undefined
                              ? {
                                    paddingBlock: api.padding,
                                    scrollPaddingBlock: api.padding,
                                }
                              : {}),
                      }),
            };

            return normalize({
                ...carousel.parts.itemGroup.attrs,
                id: api.itemGroupId,
                "data-orientation": api.orientation,
                "data-dragging": dataAttr(api.isDragging),
                tabIndex: api.slideCount > 0 ? -1 : 0,
                style,
                ref: drag.itemGroupRef,
                onKeyDown(event: KeyboardEvent) {
                    if (event.defaultPrevented) return;
                    const group = event.currentTarget as HTMLElement | null;
                    if (!group) return;
                    const item = (event.target as Element | null)?.closest(
                        ITEM_SELECTOR,
                    );
                    if (!item || !group.contains(item)) return;
                    const items = [
                        ...group.querySelectorAll<HTMLElement>(ITEM_SELECTOR),
                    ];
                    if (
                        event.key === "Tab" &&
                        !event.altKey &&
                        !event.ctrlKey &&
                        !event.metaKey
                    ) {
                        const targetMask = (
                            event.target as Element | null
                        )?.closest<HTMLElement>(MASK_SELECTOR);
                        if (!targetMask) return;
                        const masks = items
                            .map((el) =>
                                el.querySelector<HTMLElement>(MASK_SELECTOR),
                            )
                            .filter(
                                (m): m is HTMLElement =>
                                    m !== null &&
                                    !m.hasAttribute("disabled") &&
                                    m.getAttribute("aria-disabled") !==
                                        "true" &&
                                    m.tabIndex >= 0,
                            );
                        const at = masks.indexOf(targetMask);
                        if (at === -1) return;
                        const nextMask = masks[at + (event.shiftKey ? -1 : 1)];
                        if (!nextMask) return;
                        const nextItem =
                            nextMask.closest<HTMLElement>(ITEM_SELECTOR);
                        const nextIndex = nextItem
                            ? items.indexOf(nextItem)
                            : -1;
                        if (nextIndex === -1 || !nextItem) return;
                        event.preventDefault();
                        nextMask.focus({ preventScroll: true });
                        const groupRect = group.getBoundingClientRect();
                        const itemRect = nextItem.getBoundingClientRect();
                        const outside = isHorizontal
                            ? itemRect.left < groupRect.left + 1 ||
                              itemRect.right > groupRect.right - 1
                            : itemRect.top < groupRect.top + 1 ||
                              itemRect.bottom > groupRect.bottom - 1;
                        if (outside) {
                            api.scrollToIndex(nextIndex);
                            if (!isControlled()) {
                                programmaticScroll(
                                    group,
                                    nextIndex,
                                    api.reducedMotion,
                                );
                            }
                        }
                        return;
                    }
                    const next = rovingIndex(
                        event.key,
                        items.indexOf(item as HTMLElement),
                        items.length,
                        {
                            vertical: !isHorizontal,
                            rtl: api.dir === "rtl",
                            loop: service.prop("loop"),
                        },
                    );
                    if (next === undefined) return;
                    event.preventDefault();
                    items[next]
                        ?.querySelector<HTMLElement>(MASK_SELECTOR)
                        ?.focus({ preventScroll: true });
                    api.scrollToIndex(next);
                    if (!isControlled()) {
                        programmaticScroll(group, next, api.reducedMotion);
                    }
                },
                onScroll(event: Event) {
                    if (drag.programmatic || drag.pointerId !== null) return;
                    const group = event.currentTarget as HTMLElement | null;
                    const landed = nearestGroupIndex(
                        group,
                        api.orientation,
                        api.dir,
                    );
                    if (landed === undefined || landed === api.page) return;
                    drag.lastSyncedPage = landed;
                    service.send({ type: "PAGE.SET", page: landed });
                    restoreIfRejected(group, landed);
                },
                onScrollEnd() {
                    clearProgrammatic();
                },
                onPointerDown(event: PointerEvent) {
                    if (!api.allowMouseDrag) return;
                    if (event.pointerType !== "mouse" || event.button !== 0) {
                        return;
                    }
                    const group = event.currentTarget as HTMLElement | null;
                    if (!group) return;
                    drag.pointerId = event.pointerId;
                    drag.start = isHorizontal ? event.clientX : event.clientY;
                    drag.scrollStart = isHorizontal
                        ? group.scrollLeft
                        : group.scrollTop;
                    group.style.scrollSnapType = "none";
                    group.style.userSelect = "none";
                    group.setPointerCapture?.(event.pointerId);
                    api.startDrag();
                },
                onPointerMove(event: PointerEvent) {
                    if (drag.pointerId !== event.pointerId) return;
                    const group = event.currentTarget as HTMLElement | null;
                    if (!group) return;
                    const delta =
                        (isHorizontal ? event.clientX : event.clientY) -
                        drag.start;
                    if (isHorizontal) {
                        group.scrollLeft = drag.scrollStart - delta;
                    } else {
                        group.scrollTop = drag.scrollStart - delta;
                    }
                },
                onPointerUp(event: PointerEvent) {
                    if (drag.pointerId !== event.pointerId) return;
                    const group = event.currentTarget as HTMLElement | null;
                    drag.pointerId = null;
                    if (group) {
                        group.style.scrollSnapType = "";
                        group.style.userSelect = "";
                    }
                    group?.releasePointerCapture?.(event.pointerId);
                    const landed = nearestGroupIndex(
                        group,
                        api.orientation,
                        api.dir,
                    );
                    if (landed !== undefined) {
                        drag.lastSyncedPage = landed;
                        programmaticScroll(group, landed, api.reducedMotion);
                    }
                    api.endDrag(landed);
                    if (landed !== undefined) restoreIfRejected(group, landed);
                },
                onPointerCancel(event: PointerEvent) {
                    if (drag.pointerId !== event.pointerId) return;
                    const group = event.currentTarget as HTMLElement | null;
                    drag.pointerId = null;
                    if (group) {
                        group.style.scrollSnapType = "";
                        group.style.userSelect = "";
                    }
                    group?.releasePointerCapture?.(event.pointerId);
                    const landed = nearestGroupIndex(
                        group,
                        api.orientation,
                        api.dir,
                    );
                    if (landed !== undefined) {
                        drag.lastSyncedPage = landed;
                        programmaticScroll(group, landed, api.reducedMotion);
                    }
                    api.endDrag(landed);
                    if (landed !== undefined) restoreIfRejected(group, landed);
                },
            });
        },

        getItemProps({ index, snapAlign = "start" }: carousel.ItemProps) {
            const inView = api.isInView(index);
            const style: Record<string, unknown> = {
                flexShrink: 0,
                scrollSnapAlign: snapAlign,
            };
            if (!api.autoSize && api.slidesPerPage > 1) {
                style.flex =
                    api.spacing !== undefined
                        ? `0 0 calc((100% - ${api.spacing} * ${api.slidesPerPage - 1}) / ${api.slidesPerPage})`
                        : `0 0 ${100 / api.slidesPerPage}%`;
            }
            return normalize({
                ...carousel.parts.item.attrs,
                id: api.itemId(index),
                role: "group",
                "aria-roledescription": "slide",
                "aria-label":
                    translations?.item?.(index, api.slideCount) ??
                    `${index + 1} of ${api.slideCount}`,
                "data-index": index,
                "data-inview": dataAttr(inView),
                "data-orientation": api.orientation,
                style,
            });
        },

        getMaskProps({ index, disabled = false }: carousel.MaskProps) {
            const isCurrent = index === api.page;
            const handlers = itemInteractionHandlers({
                service,
                key: String(index),
                disabled,
                getSource: () => itemInteractionSource?.(String(index)),
            });
            return normalize({
                ...carousel.parts.mask.attrs,
                "data-index": index,
                "data-disabled": dataAttr(disabled),
                "aria-disabled": disabled || undefined,
                "data-current": dataAttr(isCurrent),
                "aria-current": isCurrent ? "true" : undefined,
                tabIndex: disabled ? -1 : 0,
                ...handlers,
            });
        },

        getContentProps({ index }: carousel.ItemProps) {
            return normalize({
                ...carousel.parts.content.attrs,
                "data-index": index,
            });
        },

        getControlProps() {
            return normalize({
                ...carousel.parts.control.attrs,
                id: api.controlId,
                "data-orientation": api.orientation,
            });
        },

        getPrevTriggerProps() {
            const disabled = !api.canScrollPrev;
            return normalize({
                ...carousel.parts.prevTrigger.attrs,
                id: api.prevTriggerId,
                type: "button",
                disabled,
                "aria-label": translations?.prevTrigger ?? "Previous slide",
                "aria-controls": api.itemGroupId,
                "data-orientation": api.orientation,
                "data-disabled": dataAttr(disabled),
                onClick() {
                    if (disabled) return;
                    scrollPrev();
                },
            });
        },

        getNextTriggerProps() {
            const disabled = !api.canScrollNext;
            return normalize({
                ...carousel.parts.nextTrigger.attrs,
                id: api.nextTriggerId,
                type: "button",
                disabled,
                "aria-label": translations?.nextTrigger ?? "Next slide",
                "aria-controls": api.itemGroupId,
                "data-orientation": api.orientation,
                "data-disabled": dataAttr(disabled),
                onClick() {
                    if (disabled) return;
                    scrollNext();
                },
            });
        },

        getIndicatorGroupProps() {
            return normalize({
                ...carousel.parts.indicatorGroup.attrs,
                id: api.indicatorGroupId,
                role: "tablist",
                "aria-orientation": api.orientation,
                "data-orientation": api.orientation,
            });
        },

        getIndicatorProps({
            index,
            readOnly = false,
        }: carousel.IndicatorProps) {
            const current = index === api.page;
            return normalize({
                ...carousel.parts.indicator.attrs,
                id: api.indicatorId(index),
                type: "button",
                role: "tab",
                tabIndex: current ? 0 : -1,
                "aria-label":
                    translations?.indicator?.(index) ??
                    `Go to slide ${index + 1}`,
                "aria-selected": current,
                "aria-current": current ? "true" : undefined,
                "data-index": index,
                "data-current": dataAttr(current),
                "data-readonly": dataAttr(readOnly),
                "data-orientation": api.orientation,
                onClick() {
                    if (readOnly) return;
                    scrollTo(index);
                },
                onKeyDown(event: KeyboardEvent) {
                    if (event.defaultPrevented) return;
                    const target = event.currentTarget as HTMLElement | null;
                    const group = target?.closest<HTMLElement>(
                        '[data-part="indicator-group"]',
                    );
                    const tabs = group
                        ? [
                              ...group.querySelectorAll<HTMLElement>(
                                  '[data-part="indicator"]',
                              ),
                          ]
                        : [];
                    const count =
                        tabs.length > 0
                            ? tabs.length
                            : service.computed("totalPages");
                    const currentPos = target ? tabs.indexOf(target) : -1;
                    const from = currentPos >= 0 ? currentPos : index;
                    const next = rovingIndex(event.key, from, count, {
                        vertical: !isHorizontal,
                        rtl: api.dir === "rtl",
                        loop: true,
                    });
                    if (next === undefined || next === from) return;
                    event.preventDefault();
                    const nextTab = tabs[next];
                    nextTab?.focus();
                    const nextReadOnly =
                        nextTab !== undefined
                            ? nextTab.hasAttribute("data-readonly")
                            : readOnly;
                    if (!nextReadOnly) {
                        const rawIdx = nextTab?.dataset.index;
                        const parsed =
                            rawIdx !== undefined
                                ? Number.parseInt(rawIdx, 10)
                                : next;
                        scrollTo(Number.isNaN(parsed) ? next : parsed);
                    }
                },
            });
        },

        getAutoplayTriggerProps() {
            const pressed = api.isPlaying;
            return normalize({
                ...carousel.parts.autoplayTrigger.attrs,
                id: api.autoplayTriggerId,
                type: "button",
                "aria-pressed": pressed,
                "aria-label": pressed
                    ? (translations?.autoplayStop ?? "Stop slide rotation")
                    : (translations?.autoplayStart ?? "Start slide rotation"),
                "data-orientation": api.orientation,
                "data-pressed": dataAttr(pressed),
                onClick() {
                    toggleAutoplay();
                },
            });
        },
    };
}
