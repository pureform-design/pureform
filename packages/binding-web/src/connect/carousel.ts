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
}

interface CarouselDragState {
    start: number;
    scrollStart: number;
    pointerId: number | null;
    lastSyncedPage: number | null;
    programmatic: boolean;
    programmaticTimer: ReturnType<typeof setTimeout> | null;
}

const dragStateByService = new WeakMap<object, CarouselDragState>();

function getDragState(service: object): CarouselDragState {
    const owner = (service as { readonly refs?: object }).refs ?? service;
    let state = dragStateByService.get(owner);
    if (!state) {
        state = {
            start: 0,
            scrollStart: 0,
            pointerId: null,
            lastSyncedPage: null,
            programmatic: false,
            programmaticTimer: null,
        };
        dragStateByService.set(owner, state);
    }
    return state;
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
    const drag = getDragState(service);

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
        const clamped = Math.min(
            Math.max(Math.round(page), 0),
            Math.max(0, api.slideCount - 1),
        );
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
        const count = api.slideCount;
        if (count <= 1) return;
        const max = count - 1;
        const next =
            api.page < max ? api.page + 1 : service.prop("loop") ? 0 : max;
        api.scrollNext();
        if (!isControlled()) {
            programmaticScroll(getGroup(), next, instant ?? api.reducedMotion);
        }
    };

    const scrollPrev = (instant?: boolean) => {
        const count = api.slideCount;
        if (count <= 1) return;
        const max = count - 1;
        const next =
            api.page > 0 ? api.page - 1 : service.prop("loop") ? max : 0;
        api.scrollPrev();
        if (!isControlled()) {
            programmaticScroll(getGroup(), next, instant ?? api.reducedMotion);
        }
    };

    return {
        ...api,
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
                dir: api.dir,
                "data-orientation": api.orientation,
            });
        },

        getItemGroupProps() {
            const style: Record<string, unknown> = {
                display: "flex",
                flexDirection: isHorizontal ? "row" : "column",
                scrollbarWidth: "none",
                ...(isHorizontal
                    ? {
                          overflowX: "auto",
                          scrollSnapType: "x mandatory",
                          ...(api.padding !== undefined
                              ? {
                                    paddingInline: api.padding,
                                    scrollPaddingInline: api.padding,
                                }
                              : {}),
                      }
                    : {
                          overflowY: "auto",
                          scrollSnapType: "y mandatory",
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
                        { rtl: api.dir === "rtl" },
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
                    group?.releasePointerCapture?.(event.pointerId);
                    const landed = nearestGroupIndex(
                        group,
                        api.orientation,
                        api.dir,
                    );
                    if (landed !== undefined) drag.lastSyncedPage = landed;
                    api.endDrag(landed);
                    if (landed !== undefined) restoreIfRejected(group, landed);
                },
                onPointerCancel(event: PointerEvent) {
                    if (drag.pointerId !== event.pointerId) return;
                    const group = event.currentTarget as HTMLElement | null;
                    drag.pointerId = null;
                    group?.releasePointerCapture?.(event.pointerId);
                    const landed = nearestGroupIndex(
                        group,
                        api.orientation,
                        api.dir,
                    );
                    if (landed !== undefined) drag.lastSyncedPage = landed;
                    api.endDrag(landed);
                    if (landed !== undefined) restoreIfRejected(group, landed);
                },
            });
        },

        getItemProps({ index }: carousel.ItemProps) {
            return normalize({
                ...carousel.parts.item.attrs,
                id: api.itemId(index),
                role: "group",
                "aria-roledescription": "slide",
                "aria-label": `${index + 1} of ${api.slideCount}`,
                "data-index": index,
                "data-orientation": api.orientation,
                style: {
                    flexShrink: 0,
                    scrollSnapAlign: "start",
                },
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
    };
}
