// Web DOM connector for the pure selection-list (listbox) machine.
// Zero Zag imports.

import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import { pointerKind, tryClaimEvent } from "@pureform/fsm-web";
import { allocatePressId } from "@pureform/machines/interaction";
import { createApi, isGridCollection } from "@pureform/machines/selection-list";
import type {
    SelectionListApi,
    SelectionListItemProps,
    SelectionListService,
} from "@pureform/machines/selection-list";

import type { WebNormalizeProps } from "./button";

export interface SelectionListWebOptions {
    readonly itemInteractionSource?:
        | ((value: string) => MutableInteractionSource | undefined)
        | undefined;
}

export interface SelectionListWebApi<T = unknown> extends SelectionListApi<T> {
    getRootProps(): Record<string, unknown>;
    getLabelProps(): Record<string, unknown>;
    getValueTextProps(): Record<string, unknown>;
    getContentProps(): Record<string, unknown>;
    getItemProps(props: SelectionListItemProps<T>): Record<string, unknown>;
    getItemTextProps(props: SelectionListItemProps<T>): Record<string, unknown>;
    getItemIndicatorProps(
        props: SelectionListItemProps<T>,
    ): Record<string, unknown>;
    getItemGroupProps(props: {
        readonly id: string;
        readonly labelled?: boolean | undefined;
    }): Record<string, unknown>;
    getItemGroupLabelProps(props: {
        readonly htmlFor: string;
    }): Record<string, unknown>;
}

interface HighlightTracker {
    contentEl: HTMLElement | null;
    lastScrolledHighlight: string | null;
    pendingScrollHighlight: {
        readonly value: string;
        readonly itemId: string;
    } | null;
    hoveredValue: string | null;
    hoveredSource: MutableInteractionSource | undefined;
    keyPress:
        | {
              readonly id: number;
              readonly source: MutableInteractionSource | undefined;
          }
        | undefined;
    readonly activePointerPresses: Map<string, () => void>;
    typeaheadQuery: string;
    typeaheadTimer: ReturnType<typeof setTimeout> | undefined;
    readonly contentRef: (el: HTMLElement | null) => void;
}

const trackersByService = new WeakMap<object, HighlightTracker>();

function cancelPointerPress(tracker: HighlightTracker, value: string): void {
    const cancel = tracker.activePointerPresses.get(value);
    if (cancel) {
        cancel();
    }
}

function cancelAllPointerPresses(tracker: HighlightTracker): void {
    for (const cancel of [...tracker.activePointerPresses.values()]) {
        cancel();
    }
}

function scrollSelectionListItemIntoView(
    container: HTMLElement | null,
    itemId: string,
): boolean {
    if (!container) return false;
    const item = container.ownerDocument.getElementById(itemId);
    if (!item || !container.contains(item)) return false;
    const style =
        container.ownerDocument.defaultView?.getComputedStyle(container);
    const isScrollOverflow = (overflow: string | undefined) =>
        overflow === "auto" || overflow === "scroll" || overflow === "overlay";
    const canScrollY =
        container.scrollHeight > container.clientHeight &&
        isScrollOverflow(style?.overflowY);
    const canScrollX =
        container.scrollWidth > container.clientWidth &&
        isScrollOverflow(style?.overflowX);
    if (!canScrollY && !canScrollX) {
        item.scrollIntoView({ block: "nearest", inline: "nearest" });
        return true;
    }
    const containerRect = container.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    const visibleTop = containerRect.top + container.clientTop;
    const visibleBottom = visibleTop + container.clientHeight;
    const visibleLeft = containerRect.left + container.clientLeft;
    const visibleRight = visibleLeft + container.clientWidth;
    if (canScrollY) {
        if (itemRect.top < visibleTop) {
            container.scrollTop -= visibleTop - itemRect.top;
        } else if (itemRect.bottom > visibleBottom) {
            container.scrollTop += itemRect.bottom - visibleBottom;
        }
    }
    if (canScrollX) {
        if (itemRect.left < visibleLeft) {
            container.scrollLeft -= visibleLeft - itemRect.left;
        } else if (itemRect.right > visibleRight) {
            container.scrollLeft += itemRect.right - visibleRight;
        }
    }
    return true;
}

function getTracker(service: object): HighlightTracker {
    const key = (service as { readonly refs?: object }).refs ?? service;
    let tracker = trackersByService.get(key);
    if (!tracker) {
        const entry: HighlightTracker = {
            contentEl: null,
            lastScrolledHighlight: null,
            pendingScrollHighlight: null,
            hoveredValue: null,
            hoveredSource: undefined,
            keyPress: undefined,
            activePointerPresses: new Map(),
            typeaheadQuery: "",
            typeaheadTimer: undefined,
            contentRef(el: HTMLElement | null) {
                entry.contentEl = el;
                if (el === null) {
                    entry.lastScrolledHighlight = null;
                    clearTimeout(entry.typeaheadTimer);
                    entry.typeaheadTimer = undefined;
                    entry.typeaheadQuery = "";
                    endKeyPress(entry, "cancel", undefined);
                    cancelAllPointerPresses(entry);
                    syncHighlightHover(entry, null, undefined);
                } else if (entry.pendingScrollHighlight) {
                    const { value, itemId } = entry.pendingScrollHighlight;
                    if (scrollSelectionListItemIntoView(el, itemId)) {
                        entry.lastScrolledHighlight = value;
                        entry.pendingScrollHighlight = null;
                    }
                }
            },
        };
        tracker = entry;
        trackersByService.set(key, tracker);
    }
    return tracker;
}

function syncHighlightHover(
    tracker: HighlightTracker,
    activeValue: string | null,
    getSource:
        | ((value: string) => MutableInteractionSource | undefined)
        | undefined,
): void {
    if (tracker.hoveredValue === activeValue) return;
    if (tracker.hoveredValue !== null) {
        tracker.hoveredSource?.emit({ type: "hoverExit" }, undefined);
        tracker.hoveredValue = null;
        tracker.hoveredSource = undefined;
    }
    if (activeValue !== null && getSource) {
        const source = getSource(activeValue);
        tracker.hoveredValue = activeValue;
        tracker.hoveredSource = source;
        source?.emit({ type: "hoverEnter" }, undefined);
    }
}

function endKeyPress(
    tracker: HighlightTracker,
    type: "release" | "cancel",
    origin: unknown,
): void {
    const press = tracker.keyPress;
    if (!press) return;
    tracker.keyPress = undefined;
    press.source?.emit({ type, id: press.id }, origin);
}

export function connectSelectionListWeb<T = unknown>(
    service: SelectionListService<T>,
    normalize: WebNormalizeProps = (props) => props,
    options?: SelectionListWebOptions,
): SelectionListWebApi<T> {
    const api = createApi(service);
    const tracker = getTracker(service);
    const getSource = options?.itemInteractionSource;

    if (api.disabled) {
        endKeyPress(tracker, "cancel", undefined);
        cancelAllPointerPresses(tracker);
    }

    const activeHighlight =
        api.focused && !api.disabled ? api.highlightedValue : null;
    syncHighlightHover(tracker, activeHighlight, getSource);

    if (
        tracker.pendingScrollHighlight &&
        tracker.pendingScrollHighlight.value !== api.highlightedValue
    ) {
        tracker.pendingScrollHighlight = null;
    }

    if (api.highlightedValue === null) {
        tracker.lastScrolledHighlight = null;
        tracker.pendingScrollHighlight = null;
    } else if (api.highlightedValue !== tracker.lastScrolledHighlight) {
        if (service.prop("scrollToIndexFn")) {
            tracker.lastScrolledHighlight = api.highlightedValue;
            tracker.pendingScrollHighlight = null;
        } else {
            const itemId = api.ids.item(api.highlightedValue);
            if (scrollSelectionListItemIntoView(tracker.contentEl, itemId)) {
                tracker.lastScrolledHighlight = api.highlightedValue;
                tracker.pendingScrollHighlight = null;
            } else {
                tracker.pendingScrollHighlight = {
                    value: api.highlightedValue,
                    itemId,
                };
            }
        }
    }

    return {
        ...api,

        getRootProps() {
            return normalize({
                id: api.ids.root,
                dir: api.dir,
                "data-scope": "listbox",
                "data-part": "root",
                "data-orientation": api.orientation,
                "data-disabled": api.disabled ? "" : undefined,
            });
        },

        getLabelProps() {
            return normalize({
                id: api.ids.label,
                dir: api.dir,
                "data-scope": "listbox",
                "data-part": "label",
                "data-disabled": api.disabled ? "" : undefined,
            });
        },

        getValueTextProps() {
            return normalize({
                dir: api.dir,
                "data-scope": "listbox",
                "data-part": "value-text",
                "data-disabled": api.disabled ? "" : undefined,
            });
        },

        getContentProps() {
            const isGrid = isGridCollection(api.collection);
            const horizontal = api.orientation === "horizontal";
            const rtl = api.dir === "rtl";
            const nextKey = horizontal
                ? rtl
                    ? "ArrowLeft"
                    : "ArrowRight"
                : "ArrowDown";
            const prevKey = horizontal
                ? rtl
                    ? "ArrowRight"
                    : "ArrowLeft"
                : "ArrowUp";

            return normalize({
                ref: tracker.contentRef,
                id: api.ids.content,
                role: "listbox",
                tabIndex: api.disabled ? -1 : 0,
                "aria-multiselectable": api.multiple ? "true" : undefined,
                "aria-disabled": api.disabled ? "true" : undefined,
                "aria-orientation": api.orientation,
                "aria-activedescendant":
                    api.focused && api.highlightedValue !== null
                        ? api.ids.item(api.highlightedValue)
                        : undefined,
                "data-scope": "listbox",
                "data-part": "content",
                "data-orientation": api.orientation,
                "data-disabled": api.disabled ? "" : undefined,
                "data-empty": api.empty ? "" : undefined,
                onFocus() {
                    service.send({ type: "CONTENT.FOCUS" });
                },
                onBlur(event: FocusEvent) {
                    endKeyPress(tracker, "cancel", event.currentTarget);
                    service.send({ type: "CONTENT.BLUR" });
                },
                onKeyDown(event: KeyboardEvent) {
                    if (api.disabled) return;
                    if (isGrid) {
                        const rightKey = rtl ? "ArrowLeft" : "ArrowRight";
                        const leftKey = rtl ? "ArrowRight" : "ArrowLeft";
                        if (event.key === rightKey) {
                            event.preventDefault();
                            service.send({ type: "HIGHLIGHT.NEXT" });
                            return;
                        }
                        if (event.key === leftKey) {
                            event.preventDefault();
                            service.send({ type: "HIGHLIGHT.PREV" });
                            return;
                        }
                        if (event.key === "ArrowDown") {
                            event.preventDefault();
                            service.send({ type: "HIGHLIGHT.NEXT_ROW" });
                            return;
                        }
                        if (event.key === "ArrowUp") {
                            event.preventDefault();
                            service.send({ type: "HIGHLIGHT.PREV_ROW" });
                            return;
                        }
                    } else {
                        if (event.key === nextKey) {
                            event.preventDefault();
                            service.send({ type: "HIGHLIGHT.NEXT" });
                            return;
                        }
                        if (event.key === prevKey) {
                            event.preventDefault();
                            service.send({ type: "HIGHLIGHT.PREV" });
                            return;
                        }
                    }
                    if (event.key === "Home") {
                        event.preventDefault();
                        service.send({ type: "HIGHLIGHT.FIRST" });
                        return;
                    }
                    if (event.key === "End") {
                        event.preventDefault();
                        service.send({ type: "HIGHLIGHT.LAST" });
                        return;
                    }
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        const highlighted =
                            service.context.get("highlightedValue");
                        if (highlighted !== null) {
                            if (
                                !event.repeat &&
                                getSource &&
                                tryClaimEvent(event)
                            ) {
                                const source = getSource(highlighted);
                                const id = allocatePressId();
                                tracker.keyPress = { id, source };
                                source?.emit(
                                    {
                                        type: "press",
                                        id,
                                        origin: "center",
                                        pointer: "keyboard",
                                    },
                                    event.currentTarget,
                                );
                            }
                            service.send({
                                type: "ITEM.SELECT",
                                value: highlighted,
                            });
                        }
                        return;
                    }
                    if (
                        (event.ctrlKey || event.metaKey) &&
                        event.key.toLowerCase() === "a"
                    ) {
                        event.preventDefault();
                        service.send({ type: "VALUE.SELECT_ALL" });
                        return;
                    }
                    if (
                        event.key.length === 1 &&
                        !event.ctrlKey &&
                        !event.metaKey &&
                        !event.altKey
                    ) {
                        tracker.typeaheadQuery += event.key;
                        clearTimeout(tracker.typeaheadTimer);
                        tracker.typeaheadTimer = setTimeout(() => {
                            tracker.typeaheadQuery = "";
                        }, 350);
                        service.send({
                            type: "HIGHLIGHT.TYPEAHEAD",
                            query: tracker.typeaheadQuery,
                        });
                    }
                },
                onKeyUp(event: KeyboardEvent) {
                    if (event.key === "Enter" || event.key === " ") {
                        endKeyPress(tracker, "release", event.currentTarget);
                    }
                },
            });
        },

        getItemProps(props: SelectionListItemProps<T>) {
            const state = api.getItemState(props);
            if (state.disabled) {
                cancelPointerPress(tracker, state.value);
            }
            return normalize({
                id: api.ids.item(state.value),
                role: "option",
                "aria-selected": state.selected ? "true" : "false",
                "aria-disabled": state.disabled ? "true" : undefined,
                "data-scope": "listbox",
                "data-part": "item",
                "data-value": state.value,
                "data-state": state.selected ? "checked" : "unchecked",
                "data-highlighted": state.highlighted ? "" : undefined,
                "data-selected": state.selected ? "" : undefined,
                "data-disabled": state.disabled ? "" : undefined,
                ref(el: HTMLElement | null) {
                    if (
                        el !== null &&
                        !service.prop("scrollToIndexFn") &&
                        service.context.get("highlightedValue") ===
                            state.value &&
                        tracker.lastScrolledHighlight !== state.value &&
                        scrollSelectionListItemIntoView(
                            tracker.contentEl,
                            api.ids.item(state.value),
                        )
                    ) {
                        tracker.lastScrolledHighlight = state.value;
                        if (
                            tracker.pendingScrollHighlight?.value ===
                            state.value
                        ) {
                            tracker.pendingScrollHighlight = null;
                        }
                    }
                },
                onPointerMove() {
                    if (state.disabled) return;
                    const shouldHighlight =
                        props.highlightOnHover ??
                        service.prop("highlightOnHover");
                    if (
                        shouldHighlight &&
                        api.highlightedValue !== state.value
                    ) {
                        service.send({
                            type: "HIGHLIGHT.SET",
                            value: state.value,
                        });
                    }
                },
                onPointerDown(event: PointerEvent) {
                    if (state.disabled) return;
                    if (event.button !== 0 && event.pointerType === "mouse") {
                        return;
                    }
                    if (!getSource || !tryClaimEvent(event)) return;
                    const source = getSource(state.value);
                    if (!source) return;
                    cancelPointerPress(tracker, state.value);
                    const id = allocatePressId();
                    const target = event.currentTarget as Element | null;
                    source.emit(
                        {
                            type: "press",
                            id,
                            origin: { x: event.clientX, y: event.clientY },
                            pointer: pointerKind(event.pointerType),
                        },
                        target,
                    );
                    const win =
                        target?.ownerDocument?.defaultView ?? globalThis;
                    let finished = false;
                    const finish = (type: "release" | "cancel") => {
                        if (finished) return;
                        finished = true;
                        tracker.activePointerPresses.delete(state.value);
                        if (typeof win.removeEventListener === "function") {
                            win.removeEventListener("pointerup", onUp, true);
                            win.removeEventListener(
                                "pointercancel",
                                onCancel,
                                true,
                            );
                        }
                        source.emit({ type, id }, target);
                    };
                    const onUp = () => finish("release");
                    const onCancel = () => finish("cancel");
                    tracker.activePointerPresses.set(state.value, () =>
                        finish("cancel"),
                    );
                    if (typeof win.addEventListener === "function") {
                        win.addEventListener("pointerup", onUp, {
                            once: true,
                            capture: true,
                        });
                        win.addEventListener("pointercancel", onCancel, {
                            once: true,
                            capture: true,
                        });
                    }
                },
                onClick(event: MouseEvent) {
                    if (state.disabled) return;
                    service.send({
                        type: "ITEM.CLICK",
                        value: state.value,
                        ctrlKey: event.ctrlKey,
                        metaKey: event.metaKey,
                        shiftKey: event.shiftKey,
                    });
                },
            });
        },

        getItemTextProps(props: SelectionListItemProps<T>) {
            const state = api.getItemState(props);
            return normalize({
                dir: api.dir,
                "data-scope": "listbox",
                "data-part": "item-text",
                "data-state": state.selected ? "checked" : "unchecked",
                "data-selected": state.selected ? "" : undefined,
                "data-disabled": state.disabled ? "" : undefined,
                "data-highlighted": state.highlighted ? "" : undefined,
            });
        },

        getItemIndicatorProps(props: SelectionListItemProps<T>) {
            const state = api.getItemState(props);
            return normalize({
                dir: api.dir,
                "aria-hidden": true,
                hidden: !state.selected,
                "data-scope": "listbox",
                "data-part": "item-indicator",
                "data-state": state.selected ? "checked" : "unchecked",
                "data-selected": state.selected ? "" : undefined,
            });
        },

        getItemGroupProps({ id: groupId, labelled }) {
            return normalize({
                id: api.ids.itemGroup(groupId),
                role: "group",
                dir: api.dir,
                "aria-labelledby":
                    labelled === false
                        ? undefined
                        : api.ids.itemGroupLabel(groupId),
                "data-scope": "listbox",
                "data-part": "item-group",
                "data-disabled": api.disabled ? "" : undefined,
            });
        },

        getItemGroupLabelProps({ htmlFor }) {
            return normalize({
                id: api.ids.itemGroupLabel(htmlFor),
                role: "presentation",
                dir: api.dir,
                "data-scope": "listbox",
                "data-part": "item-group-label",
            });
        },
    };
}
