// Web DOM connector for the pure selection-list (listbox) machine.
// Zero Zag imports.

import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import { pointerKind, tryClaimEvent } from "@pureform/fsm-web";
import { allocatePressId } from "@pureform/machines/interaction";
import { createApi } from "@pureform/machines/selection-list";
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
    getContentProps(): Record<string, unknown>;
    getItemProps(props: SelectionListItemProps<T>): Record<string, unknown>;
}

interface HighlightTracker {
    hoveredValue: string | null;
    hoveredSource: MutableInteractionSource | undefined;
    keyPress:
        | {
              readonly id: number;
              readonly source: MutableInteractionSource | undefined;
          }
        | undefined;
    typeaheadQuery: string;
    typeaheadTimer: ReturnType<typeof setTimeout> | undefined;
    readonly contentRef: (el: HTMLElement | null) => void;
}

const trackersByService = new WeakMap<object, HighlightTracker>();

function getTracker(service: object): HighlightTracker {
    const key = (service as { readonly refs?: object }).refs ?? service;
    let tracker = trackersByService.get(key);
    if (!tracker) {
        const entry: HighlightTracker = {
            hoveredValue: null,
            hoveredSource: undefined,
            keyPress: undefined,
            typeaheadQuery: "",
            typeaheadTimer: undefined,
            contentRef(el: HTMLElement | null) {
                if (el === null) {
                    clearTimeout(entry.typeaheadTimer);
                    entry.typeaheadTimer = undefined;
                    entry.typeaheadQuery = "";
                    endKeyPress(entry, "cancel", undefined);
                    syncHighlightHover(entry, null, undefined);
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

    const activeHighlight =
        api.focused && !api.disabled ? api.highlightedValue : null;
    syncHighlightHover(tracker, activeHighlight, getSource);

    return {
        ...api,

        getContentProps() {
            const horizontal = api.orientation === "horizontal";
            const nextKey = horizontal
                ? api.dir === "rtl"
                    ? "ArrowLeft"
                    : "ArrowRight"
                : "ArrowDown";
            const prevKey = horizontal
                ? api.dir === "rtl"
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
                onPointerDown(event: PointerEvent) {
                    if (state.disabled) return;
                    if (event.button !== 0 && event.pointerType === "mouse") {
                        return;
                    }
                    if (!getSource || !tryClaimEvent(event)) return;
                    const source = getSource(state.value);
                    if (!source) return;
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
                    if (typeof win.addEventListener === "function") {
                        const finish = (type: "release" | "cancel") => {
                            win.removeEventListener("pointerup", onUp);
                            win.removeEventListener("pointercancel", onCancel);
                            source.emit({ type, id }, target);
                        };
                        const onUp = () => finish("release");
                        const onCancel = () => finish("cancel");
                        win.addEventListener("pointerup", onUp, { once: true });
                        win.addEventListener("pointercancel", onCancel, {
                            once: true,
                        });
                    }
                },
                onClick() {
                    if (state.disabled) return;
                    service.send({ type: "ITEM.CLICK", value: state.value });
                },
            });
        },
    };
}
