// Pure, platform-agnostic select state machine on @pureform/fsm-core.
// Zero DOM globals, zero Zag imports.

import { withHighlight, withTypeahead } from "@pureform/fsm-behaviors";
import {
    createListCollection,
    createSelectionMemory,
} from "@pureform/fsm-collections";
import { createMachine } from "@pureform/fsm-core";
import type { Params } from "@pureform/fsm-core";

import { allocatePressId } from "../interaction/emitter";
import type { SelectSchema } from "./select.types";

function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
    if (a === b) return true;
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
    }
    return true;
}

function getTypeahead(params: Pick<Params<SelectSchema>, "refs" | "host">) {
    let controller = params.refs.get("typeahead");
    if (!controller) {
        controller = withTypeahead({ timer: params.host.timer });
        params.refs.set("typeahead", controller);
    }
    return controller;
}

function clearItemClickPending(
    params: Pick<Params<SelectSchema>, "refs">,
): void {
    params.refs.get("itemClickTimerCleanup")?.();
    params.refs.set("itemClickTimerCleanup", null);
    params.refs.set("itemClickPendingValue", null);
}

function endItemPress(
    kind: "release" | "cancel",
    params: Pick<Params<SelectSchema>, "prop" | "refs" | "host">,
    target?: unknown,
): void {
    const cleanup = params.refs.get("itemReleaseCleanup");
    if (cleanup) {
        cleanup();
        params.refs.set("itemReleaseCleanup", null);
    }
    const id = params.refs.get("itemPressId");
    const value = params.refs.get("itemPressValue");
    if (id === null || value === null) return;
    params.refs.set("itemPressId", null);
    params.refs.set("itemPressValue", null);
    params
        .prop("itemInteractionSource")?.(value)
        ?.emit({ type: kind, id }, target);
    if (
        kind === "release" &&
        params.refs.get("itemClickPendingValue") === value
    ) {
        params.refs.get("itemClickTimerCleanup")?.();
        if (params.host.timer) {
            const timerCleanup = params.host.timer.setTimeout(() => {
                params.refs.set("itemClickPendingValue", null);
                params.refs.set("itemClickTimerCleanup", null);
            }, 0);
            params.refs.set("itemClickTimerCleanup", timerCleanup);
        } else {
            const handle = setTimeout(() => {
                if (params.refs.get("itemClickPendingValue") === value) {
                    params.refs.set("itemClickPendingValue", null);
                }
                params.refs.set("itemClickTimerCleanup", null);
            }, 0);
            params.refs.set("itemClickTimerCleanup", () => {
                clearTimeout(handle);
            });
        }
    } else if (kind === "cancel") {
        clearItemClickPending(params);
    }
}

function emitSyntheticItemPress(
    value: string,
    pointer: "keyboard" | "virtual",
    params: Pick<Params<SelectSchema>, "prop">,
): void {
    const source = params.prop("itemInteractionSource")?.(value);
    if (!source) return;
    const id = allocatePressId();
    source.emit({ type: "press", id, origin: { x: 0.5, y: 0.5 }, pointer });
    source.emit({ type: "release", id });
}

function syncItemHover(
    nextValue: string | null,
    params: Pick<Params<SelectSchema>, "prop" | "refs">,
): void {
    const prevValue = params.refs.get("hoveredItemValue");
    if (prevValue === nextValue) return;
    const getSource = params.prop("itemInteractionSource");
    if (prevValue !== null) {
        getSource?.(prevValue)?.emit({ type: "hoverExit" });
    }
    params.refs.set("hoveredItemValue", nextValue);
    if (nextValue !== null) {
        getSource?.(nextValue)?.emit({ type: "hoverEnter" });
    }
}

function endAllItemInteractions(
    params: Pick<Params<SelectSchema>, "prop" | "refs" | "host">,
): void {
    endItemPress("cancel", params);
    clearItemClickPending(params);
    syncItemHover(null, params);
}

function createDismissEvent() {
    let prevented = false;
    return {
        get defaultPrevented() {
            return prevented;
        },
        preventDefault() {
            prevented = true;
        },
    };
}

function toggleOrSelect(
    value: string,
    params: Pick<Params<SelectSchema>, "prop" | "context">,
): boolean {
    const collection = params.prop("collection");
    const item = collection.find(value);
    if (item === null || collection.getItemDisabled(item)) return false;
    const current = params.context.get("value");
    if (params.prop("multiple")) {
        const alreadySelected = current.includes(value);
        const next = alreadySelected
            ? current.filter((entry) => entry !== value)
            : [...current, value];
        params.context.set("value", next);
        if (!alreadySelected) {
            params.prop("onSelect")?.({ value, item });
        }
    } else if (params.prop("deselectable") && current.includes(value)) {
        params.context.set("value", []);
    } else {
        params.context.set("value", [value]);
        params.prop("onSelect")?.({ value, item });
    }
    return true;
}

function activateKeyboardItem(
    value: string,
    params: Pick<Params<SelectSchema>, "prop" | "context">,
): void {
    if (toggleOrSelect(value, params)) {
        emitSyntheticItemPress(value, "keyboard", params);
    }
}

function activateClickItem(
    value: string,
    params: Pick<Params<SelectSchema>, "prop" | "context" | "refs">,
): void {
    if (!toggleOrSelect(value, params)) return;
    const fromPointer =
        params.refs.get("itemPressValue") === value ||
        params.refs.get("itemClickPendingValue") === value;
    if (params.refs.get("itemClickPendingValue") === value) {
        clearItemClickPending(params);
    }
    if (!fromPointer) {
        emitSyntheticItemPress(value, "virtual", params);
    }
}

function requestOpen(
    params: Params<SelectSchema>,
    initialHighlight?: string | null,
): void {
    const highlight =
        initialHighlight !== undefined
            ? initialHighlight
            : (params.context.get("value")[0] ?? null);
    params.context.set("highlightedValue", highlight);
    params.prop("onOpenChange")?.({
        open: true,
        value: params.context.get("value"),
    });
}

function requestClose(
    params: Params<SelectSchema>,
    restoreFocus: boolean,
): void {
    endAllItemInteractions(params);
    params.context.set("highlightedValue", null);
    getTypeahead(params).clear();
    if (params.prop("open") !== undefined) {
        params.refs.set("pendingRestoreFocus", restoreFocus);
    }
    params.prop("onOpenChange")?.({
        open: false,
        value: params.context.get("value"),
    });
    if (restoreFocus && params.prop("open") === undefined) {
        params.host.focus?.focus("trigger");
    }
}

function stepClosedSelection(
    direction: "next" | "prev" | "first" | "last",
    params: Pick<Params<SelectSchema>, "prop" | "context">,
): void {
    if (params.prop("multiple")) return;
    const collection = params.prop("collection");
    const current = params.context.get("value")[0] ?? null;
    const hl = withHighlight({
        collection,
        current,
        loop: false,
    });
    let next: string | null = null;
    if (direction === "next") {
        next = current === null ? collection.firstValue : hl.next();
    } else if (direction === "prev") {
        next = current === null ? collection.lastValue : hl.prev();
    } else if (direction === "first") {
        next = hl.first();
    } else {
        next = hl.last();
    }
    if (next !== null && next !== current) {
        params.context.set("value", [next]);
    }
}

const EMPTY_COLLECTION = createListCollection<unknown>({ items: [] });

export const machine = createMachine<SelectSchema>({
    id: "select",

    props({ props: raw }) {
        const multiple = Boolean(raw.multiple);
        return {
            ...raw,
            id: raw.id ?? "select",
            dir: raw.dir ?? "ltr",
            collection: raw.collection ?? EMPTY_COLLECTION,
            defaultValue: raw.defaultValue ?? [],
            multiple,
            deselectable: Boolean(raw.deselectable),
            closeOnSelect: raw.closeOnSelect ?? !multiple,
            loopFocus: raw.loopFocus ?? false,
        };
    },

    initialState({ prop }) {
        const open = prop("open") ?? prop("defaultOpen") ?? false;
        return open ? "open" : "idle";
    },

    context({ prop, bindable, getRefs }) {
        return {
            value: bindable<string[]>(() => ({
                defaultValue: prop("defaultValue"),
                value: prop("value"),
                isEqual: arraysEqual,
                onChange(value) {
                    const collection = prop("collection");
                    const items = getRefs()
                        .get("selectionMemory")
                        .resolve(collection, value);
                    prop("onValueChange")?.({ value, items });
                },
            })),
            highlightedValue: bindable<string | null>(() => ({
                defaultValue: prop("defaultHighlightedValue") ?? null,
                value: prop("highlightedValue"),
                onChange(highlightedValue) {
                    const collection = prop("collection");
                    const highlightedIndex =
                        collection.indexOf(highlightedValue);
                    prop("onHighlightChange")?.({
                        highlightedValue,
                        highlightedItem: collection.find(highlightedValue),
                        highlightedIndex,
                    });
                },
            })),
            fieldsetDisabled: bindable<boolean>(() => ({
                defaultValue: false,
            })),
            currentPlacement: bindable<string | undefined>(() => ({
                defaultValue: undefined,
            })),
            positionStyle: bindable<Record<string, string | number>>(() => ({
                defaultValue: {},
            })),
        };
    },

    refs({ prop }) {
        const memory = createSelectionMemory<unknown>();
        const initial = prop("value") ?? prop("defaultValue");
        memory.remember(prop("collection"), initial);
        return {
            selectionMemory: memory,
            typeahead: null,
            hoveredItemValue: null,
            itemPressId: null,
            itemPressValue: null,
            itemReleaseCleanup: null,
            itemClickPendingValue: null,
            itemClickTimerCleanup: null,
            pendingRestoreFocus: false,
        };
    },

    computed: {
        isDisabled: ({ prop, context }) =>
            Boolean(prop("disabled")) || context.get("fieldsetDisabled"),
        interactive: ({ prop, computed }) =>
            !computed("isDisabled") && !prop("readOnly"),
        selectedItems: ({ prop, context, refs }) =>
            refs
                .get("selectionMemory")
                .resolve(prop("collection"), context.get("value")),
        hasSelectedItems: ({ context }) => context.get("value").length > 0,
        valueAsString: ({ prop, computed }) => {
            const collection = prop("collection");
            return computed("selectedItems")
                .map((item) => collection.stringifyItem(item) ?? "")
                .filter(Boolean)
                .join(", ");
        },
        highlightedItem: ({ prop, context }) =>
            prop("collection").find(context.get("highlightedValue")),
    },

    watch({ track, prop, context, computed, refs, state, host, send }) {
        track(
            () => [context.get("highlightedValue")],
            () => {
                const highlightedValue = context.get("highlightedValue");
                const scrollToIndexFn = prop("scrollToIndexFn");
                if (highlightedValue === null || !scrollToIndexFn) return;
                const index = prop("collection").indexOf(highlightedValue);
                if (index >= 0) {
                    scrollToIndexFn({ index });
                }
            },
        );
        track(
            () => [context.get("value"), prop("collection")],
            () => {
                const collection = prop("collection");
                refs.get("selectionMemory").remember(
                    collection,
                    context.get("value"),
                );
                const pressed = refs.get("itemPressValue");
                if (pressed !== null) {
                    const item = collection.find(pressed);
                    if (item === null || collection.getItemDisabled(item)) {
                        endItemPress("cancel", { prop, refs, host });
                    }
                }
                const hovered = refs.get("hoveredItemValue");
                if (hovered !== null) {
                    const item = collection.find(hovered);
                    if (item === null || collection.getItemDisabled(item)) {
                        syncItemHover(null, { prop, refs });
                    }
                }
                const highlighted = context.get("highlightedValue");
                if (highlighted !== null) {
                    const item = collection.find(highlighted);
                    if (item === null || collection.getItemDisabled(item)) {
                        context.set("highlightedValue", null);
                    }
                }
            },
        );

        track(
            () => [prop("open")],
            () => {
                const controlledOpen = prop("open");
                if (controlledOpen === undefined) return;
                if (controlledOpen && !state.hasTag("open")) {
                    refs.set("pendingRestoreFocus", false);
                    send({ type: "CONTROLLED.OPEN" });
                } else if (!controlledOpen && state.hasTag("open")) {
                    const restoreFocus = refs.get("pendingRestoreFocus");
                    refs.set("pendingRestoreFocus", false);
                    send({ type: "CONTROLLED.CLOSE", restoreFocus });
                }
            },
        );

        track(
            () => [context.get("highlightedValue"), state.get()],
            () => {
                const isOpen = state.hasTag("open");
                syncItemHover(isOpen ? context.get("highlightedValue") : null, {
                    prop,
                    refs,
                });
            },
        );

        track(
            () => [computed("isDisabled")],
            () => {
                if (!computed("isDisabled")) return;
                endAllItemInteractions({ prop, refs, host });
                if (state.hasTag("open")) {
                    send({ type: "CLOSE", restoreFocus: false });
                }
            },
        );
    },

    effects: ["trackFormControl", "cleanupInteractions"],

    on: {
        "VALUE.SET": {
            actions: [
                ({ event, context }) => {
                    if (event.type !== "VALUE.SET") return;
                    context.set("value", event.value);
                },
            ],
        },

        "VALUE.SELECT": {
            actions: [
                (params) => {
                    if (params.event.type !== "VALUE.SELECT") return;
                    toggleOrSelect(params.event.value, params);
                },
            ],
        },

        "VALUE.SELECT_ALL": {
            actions: [
                ({ prop, context }) => {
                    const collection = prop("collection");
                    const all: string[] = [];
                    for (const item of collection.items) {
                        if (!collection.getItemDisabled(item)) {
                            const val = collection.getItemValue(item);
                            if (val !== null) all.push(val);
                        }
                    }
                    context.set("value", all);
                },
            ],
        },

        "VALUE.CLEAR": {
            actions: [
                ({ event, context }) => {
                    if (
                        event.type === "VALUE.CLEAR" &&
                        event.value !== undefined
                    ) {
                        context.set(
                            "value",
                            context
                                .get("value")
                                .filter((entry) => entry !== event.value),
                        );
                        return;
                    }
                    context.set("value", []);
                },
            ],
        },

        "HIGHLIGHTED_VALUE.SET": {
            actions: [
                ({ event, context }) => {
                    if (event.type !== "HIGHLIGHTED_VALUE.SET") return;
                    context.set("highlightedValue", event.value);
                },
            ],
        },

        "POSITIONING.SET": {
            actions: [
                ({ event, prop, context, host }) => {
                    if (event.type !== "POSITIONING.SET") return;
                    const overrides = event.options;
                    if (overrides?.placement !== undefined) {
                        context.set("currentPlacement", overrides.placement);
                    }
                    if (!host.position) return;
                    const positioning = {
                        ...prop("positioning"),
                        ...overrides,
                    };
                    const sameWidth = positioning.sameWidth ?? true;
                    const fitViewport = positioning.fitViewport ?? false;
                    const strategy = positioning.strategy ?? "fixed";
                    const stop = host.position.track({
                        anchorPart: "trigger",
                        floatingPart: "positioner",
                        placement: positioning.placement ?? "bottom-start",
                        strategy,
                        offset: positioning.offset ?? positioning.gutter,
                        sameWidth,
                        fitViewport,
                        overflowPadding: positioning.overflowPadding,
                        flip: positioning.flip,
                        shift: positioning.shift,
                        onUpdate(result) {
                            context.set("currentPlacement", result.placement);
                            const sameW =
                                result.anchorWidth !== undefined
                                    ? fitViewport &&
                                      result.availableWidth !== undefined
                                        ? Math.min(
                                              result.anchorWidth,
                                              result.availableWidth,
                                          )
                                        : result.anchorWidth
                                    : undefined;
                            context.set("positionStyle", {
                                position: strategy,
                                left: `${result.x}px`,
                                top: `${result.y}px`,
                                ...(result.anchorWidth !== undefined
                                    ? {
                                          "--reference-width": `${result.anchorWidth}px`,
                                      }
                                    : {}),
                                ...(sameWidth && sameW !== undefined
                                    ? {
                                          width: `${sameW}px`,
                                          minWidth: `${sameW}px`,
                                          "--pf-same-width": `${sameW}px`,
                                      }
                                    : {}),
                                ...(fitViewport &&
                                result.availableWidth !== undefined
                                    ? {
                                          "--available-width": `${result.availableWidth}px`,
                                      }
                                    : {}),
                                ...(fitViewport &&
                                result.availableHeight !== undefined
                                    ? {
                                          "--available-height": `${result.availableHeight}px`,
                                      }
                                    : {}),
                            });
                        },
                    });
                    stop?.();
                },
            ],
        },

        "ITEM.PRESS.START": {
            guard: ({ computed }) => computed("interactive"),
            actions: [
                ({ event, prop, refs, host, send }) => {
                    if (event.type !== "ITEM.PRESS.START") return;
                    endItemPress("cancel", { prop, refs, host });
                    clearItemClickPending({ refs });
                    const id = allocatePressId();
                    refs.set("itemPressId", id);
                    refs.set("itemPressValue", event.value);
                    if (event.pointer !== "virtual") {
                        refs.set("itemClickPendingValue", event.value);
                    }
                    const releaseTarget = event.target;
                    const cleanup = host.pointerCapture?.trackGlobalRelease?.(
                        () => {
                            send({
                                type: "ITEM.PRESS.END",
                                target: releaseTarget,
                            });
                        },
                        () => {
                            send({
                                type: "ITEM.PRESS.CANCEL",
                                target: releaseTarget,
                            });
                        },
                    );
                    refs.set("itemReleaseCleanup", cleanup ?? null);
                    prop("itemInteractionSource")?.(event.value)?.emit(
                        {
                            type: "press",
                            id,
                            origin: event.origin,
                            pointer: event.pointer,
                        },
                        event.target,
                    );
                },
            ],
        },

        "ITEM.PRESS.END": {
            actions: [
                ({ event, prop, refs, host }) => {
                    const target =
                        event.type === "ITEM.PRESS.END"
                            ? event.target
                            : undefined;
                    endItemPress("release", { prop, refs, host }, target);
                },
            ],
        },

        "ITEM.PRESS.CANCEL": {
            actions: [
                ({ event, prop, refs, host }) => {
                    const target =
                        event.type === "ITEM.PRESS.CANCEL"
                            ? event.target
                            : undefined;
                    endItemPress("cancel", { prop, refs, host }, target);
                },
            ],
        },
    },

    states: {
        idle: {
            tags: ["closed"],
            on: {
                "CONTROLLED.OPEN": {
                    target: "open",
                    actions: ["setInitialHighlight", "focusContent"],
                },
                "TRIGGER.FOCUS": {
                    guard: ({ computed }) => !computed("isDisabled"),
                    target: "focused",
                },
                "TRIGGER.CLICK": [
                    {
                        guard: ({ computed, prop }) =>
                            computed("interactive") &&
                            prop("open") !== undefined,
                        actions: [(params) => requestOpen(params)],
                    },
                    {
                        guard: ({ computed }) => computed("interactive"),
                        target: "open",
                        actions: [
                            (params) => requestOpen(params),
                            "focusContent",
                        ],
                    },
                ],
                OPEN: [
                    {
                        guard: ({ computed, prop }) =>
                            computed("interactive") &&
                            prop("open") !== undefined,
                        actions: [(params) => requestOpen(params)],
                    },
                    {
                        guard: ({ computed }) => computed("interactive"),
                        target: "open",
                        actions: [
                            (params) => requestOpen(params),
                            "focusContent",
                        ],
                    },
                ],
            },
        },

        focused: {
            tags: ["closed"],
            on: {
                "CONTROLLED.OPEN": {
                    target: "open",
                    actions: ["setInitialHighlight", "focusContent"],
                },
                "TRIGGER.BLUR": {
                    target: "idle",
                },
                "TRIGGER.CLICK": [
                    {
                        guard: ({ computed, prop }) =>
                            computed("interactive") &&
                            prop("open") !== undefined,
                        actions: [(params) => requestOpen(params)],
                    },
                    {
                        guard: ({ computed }) => computed("interactive"),
                        target: "open",
                        actions: [
                            (params) => requestOpen(params),
                            "focusContent",
                        ],
                    },
                ],
                OPEN: [
                    {
                        guard: ({ computed, prop }) =>
                            computed("interactive") &&
                            prop("open") !== undefined,
                        actions: [(params) => requestOpen(params)],
                    },
                    {
                        guard: ({ computed }) => computed("interactive"),
                        target: "open",
                        actions: [
                            (params) => requestOpen(params),
                            "focusContent",
                        ],
                    },
                ],
                "TRIGGER.ARROW_DOWN": [
                    {
                        guard: ({ computed, prop }) =>
                            computed("interactive") &&
                            prop("open") !== undefined,
                        actions: [
                            (params) =>
                                requestOpen(
                                    params,
                                    params.context.get("value")[0] ??
                                        params.prop("collection").firstValue,
                                ),
                        ],
                    },
                    {
                        guard: ({ computed }) => computed("interactive"),
                        target: "open",
                        actions: [
                            (params) =>
                                requestOpen(
                                    params,
                                    params.context.get("value")[0] ??
                                        params.prop("collection").firstValue,
                                ),
                            "focusContent",
                        ],
                    },
                ],
                "TRIGGER.ARROW_UP": [
                    {
                        guard: ({ computed, prop }) =>
                            computed("interactive") &&
                            prop("open") !== undefined,
                        actions: [
                            (params) =>
                                requestOpen(
                                    params,
                                    params.context.get("value")[0] ??
                                        params.prop("collection").lastValue,
                                ),
                        ],
                    },
                    {
                        guard: ({ computed }) => computed("interactive"),
                        target: "open",
                        actions: [
                            (params) =>
                                requestOpen(
                                    params,
                                    params.context.get("value")[0] ??
                                        params.prop("collection").lastValue,
                                ),
                            "focusContent",
                        ],
                    },
                ],
                "TRIGGER.ARROW_RIGHT": {
                    guard: ({ computed }) => computed("interactive"),
                    actions: [
                        ({ prop, context }) =>
                            stepClosedSelection(
                                prop("dir") === "rtl" ? "prev" : "next",
                                { prop, context },
                            ),
                    ],
                },
                "TRIGGER.ARROW_LEFT": {
                    guard: ({ computed }) => computed("interactive"),
                    actions: [
                        ({ prop, context }) =>
                            stepClosedSelection(
                                prop("dir") === "rtl" ? "next" : "prev",
                                { prop, context },
                            ),
                    ],
                },
                "TRIGGER.HOME": {
                    guard: ({ computed }) => computed("interactive"),
                    actions: [
                        ({ prop, context }) =>
                            stepClosedSelection("first", { prop, context }),
                    ],
                },
                "TRIGGER.END": {
                    guard: ({ computed }) => computed("interactive"),
                    actions: [
                        ({ prop, context }) =>
                            stepClosedSelection("last", { prop, context }),
                    ],
                },
                "TRIGGER.TYPEAHEAD": [
                    {
                        guard: ({ computed, prop }) =>
                            computed("interactive") &&
                            prop("open") !== undefined,
                        actions: [
                            (params) => {
                                if (params.event.type !== "TRIGGER.TYPEAHEAD")
                                    return;
                                const match = getTypeahead(params).push(
                                    params.event.key,
                                    params.prop("collection"),
                                    null,
                                );
                                requestOpen(params, match);
                            },
                        ],
                    },
                    {
                        guard: ({ computed }) => computed("interactive"),
                        target: "open",
                        actions: [
                            (params) => {
                                if (params.event.type !== "TRIGGER.TYPEAHEAD")
                                    return;
                                const match = getTypeahead(params).push(
                                    params.event.key,
                                    params.prop("collection"),
                                    null,
                                );
                                requestOpen(params, match);
                            },
                            "focusContent",
                        ],
                    },
                ],
            },
        },

        open: {
            tags: ["open"],
            effects: ["trackDismissLayer", "trackPositioning", "focusContent"],
            on: {
                "CONTROLLED.CLOSE": [
                    {
                        guard: ({ event }) =>
                            event.type === "CONTROLLED.CLOSE" &&
                            event.restoreFocus === false,
                        target: "idle",
                        actions: [
                            (params) => {
                                endAllItemInteractions(params);
                                params.context.set("highlightedValue", null);
                                getTypeahead(params).clear();
                            },
                        ],
                    },
                    {
                        target: "focused",
                        actions: [
                            (params) => {
                                endAllItemInteractions(params);
                                params.context.set("highlightedValue", null);
                                getTypeahead(params).clear();
                                if (
                                    params.event.type === "CONTROLLED.CLOSE" &&
                                    params.event.restoreFocus
                                ) {
                                    params.host.focus?.focus("trigger");
                                }
                            },
                        ],
                    },
                ],
                "TRIGGER.CLICK": [
                    {
                        guard: ({ prop }) => prop("open") !== undefined,
                        actions: [(params) => requestClose(params, true)],
                    },
                    {
                        target: "focused",
                        actions: [(params) => requestClose(params, true)],
                    },
                ],
                CLOSE: [
                    {
                        guard: ({ prop }) => prop("open") !== undefined,
                        actions: [
                            (params) => {
                                const restore =
                                    params.event.type === "CLOSE"
                                        ? params.event.restoreFocus !== false
                                        : true;
                                requestClose(params, restore);
                            },
                        ],
                    },
                    {
                        guard: ({ event }) =>
                            event.type === "CLOSE" &&
                            event.restoreFocus === false,
                        target: "idle",
                        actions: [(params) => requestClose(params, false)],
                    },
                    {
                        target: "focused",
                        actions: [(params) => requestClose(params, true)],
                    },
                ],
                "CONTENT.TAB": [
                    {
                        guard: ({ prop }) => prop("open") !== undefined,
                        actions: [(params) => requestClose(params, false)],
                    },
                    {
                        target: "idle",
                        actions: [(params) => requestClose(params, false)],
                    },
                ],
                "CONTENT.ARROW_DOWN": {
                    actions: [
                        ({ prop, context }) => {
                            const next = withHighlight({
                                collection: prop("collection"),
                                current: context.get("highlightedValue"),
                                loop: prop("loopFocus"),
                            }).next();
                            if (next !== null) {
                                context.set("highlightedValue", next);
                            }
                        },
                    ],
                },
                "CONTENT.ARROW_UP": {
                    actions: [
                        ({ prop, context }) => {
                            const prev = withHighlight({
                                collection: prop("collection"),
                                current: context.get("highlightedValue"),
                                loop: prop("loopFocus"),
                            }).prev();
                            if (prev !== null) {
                                context.set("highlightedValue", prev);
                            }
                        },
                    ],
                },
                "CONTENT.HOME": {
                    actions: [
                        ({ prop, context }) => {
                            const first = prop("collection").firstValue;
                            if (first !== null) {
                                context.set("highlightedValue", first);
                            }
                        },
                    ],
                },
                "CONTENT.END": {
                    actions: [
                        ({ prop, context }) => {
                            const last = prop("collection").lastValue;
                            if (last !== null) {
                                context.set("highlightedValue", last);
                            }
                        },
                    ],
                },
                "CONTENT.TYPEAHEAD": {
                    actions: [
                        (params) => {
                            if (params.event.type !== "CONTENT.TYPEAHEAD")
                                return;
                            const match = getTypeahead(params).push(
                                params.event.key,
                                params.prop("collection"),
                                params.context.get("highlightedValue"),
                            );
                            if (match !== null) {
                                params.context.set("highlightedValue", match);
                            }
                        },
                    ],
                },
                "CONTENT.ENTER": [
                    {
                        guard: ({ prop, context, computed }) =>
                            computed("interactive") &&
                            context.get("highlightedValue") !== null &&
                            prop("closeOnSelect") &&
                            prop("open") !== undefined,
                        actions: [
                            (params) => {
                                const highlighted =
                                    params.context.get("highlightedValue");
                                if (highlighted !== null) {
                                    activateKeyboardItem(highlighted, params);
                                }
                                requestClose(params, true);
                            },
                        ],
                    },
                    {
                        guard: ({ prop, context, computed }) =>
                            computed("interactive") &&
                            context.get("highlightedValue") !== null &&
                            prop("closeOnSelect"),
                        target: "focused",
                        actions: [
                            (params) => {
                                const highlighted =
                                    params.context.get("highlightedValue");
                                if (highlighted !== null) {
                                    activateKeyboardItem(highlighted, params);
                                }
                                requestClose(params, true);
                            },
                        ],
                    },
                    {
                        guard: ({ computed }) => computed("interactive"),
                        actions: [
                            (params) => {
                                const highlighted =
                                    params.context.get("highlightedValue");
                                if (highlighted !== null) {
                                    activateKeyboardItem(highlighted, params);
                                }
                            },
                        ],
                    },
                ],
                "CONTENT.SPACE": [
                    {
                        guard: ({ prop, context, computed }) =>
                            computed("interactive") &&
                            context.get("highlightedValue") !== null &&
                            prop("closeOnSelect") &&
                            prop("open") !== undefined,
                        actions: [
                            (params) => {
                                const highlighted =
                                    params.context.get("highlightedValue");
                                if (highlighted !== null) {
                                    activateKeyboardItem(highlighted, params);
                                }
                                requestClose(params, true);
                            },
                        ],
                    },
                    {
                        guard: ({ prop, context, computed }) =>
                            computed("interactive") &&
                            context.get("highlightedValue") !== null &&
                            prop("closeOnSelect"),
                        target: "focused",
                        actions: [
                            (params) => {
                                const highlighted =
                                    params.context.get("highlightedValue");
                                if (highlighted !== null) {
                                    activateKeyboardItem(highlighted, params);
                                }
                                requestClose(params, true);
                            },
                        ],
                    },
                    {
                        guard: ({ computed }) => computed("interactive"),
                        actions: [
                            (params) => {
                                const highlighted =
                                    params.context.get("highlightedValue");
                                if (highlighted !== null) {
                                    activateKeyboardItem(highlighted, params);
                                }
                            },
                        ],
                    },
                ],
                "ITEM.POINTER_MOVE": {
                    actions: [
                        ({ event, prop, context }) => {
                            if (event.type !== "ITEM.POINTER_MOVE") return;
                            const collection = prop("collection");
                            const item = collection.find(event.value);
                            if (
                                item !== null &&
                                !collection.getItemDisabled(item)
                            ) {
                                context.set("highlightedValue", event.value);
                            }
                        },
                    ],
                },
                "ITEM.POINTER_LEAVE": {
                    actions: [
                        ({ context }) => {
                            context.set("highlightedValue", null);
                        },
                    ],
                },
                "ITEM.CLICK": [
                    {
                        guard: ({ event, prop, computed }) => {
                            if (!computed("interactive")) return false;
                            if (event.type !== "ITEM.CLICK") return false;
                            const item = prop("collection").find(event.value);
                            if (
                                item === null ||
                                prop("collection").getItemDisabled(item)
                            ) {
                                return false;
                            }
                            return (
                                prop("closeOnSelect") &&
                                prop("open") !== undefined
                            );
                        },
                        actions: [
                            (params) => {
                                if (params.event.type !== "ITEM.CLICK") return;
                                activateClickItem(params.event.value, params);
                                requestClose(params, true);
                            },
                        ],
                    },
                    {
                        guard: ({ event, prop, computed }) => {
                            if (!computed("interactive")) return false;
                            if (event.type !== "ITEM.CLICK") return false;
                            const item = prop("collection").find(event.value);
                            if (
                                item === null ||
                                prop("collection").getItemDisabled(item)
                            ) {
                                return false;
                            }
                            return prop("closeOnSelect");
                        },
                        target: "focused",
                        actions: [
                            (params) => {
                                if (params.event.type !== "ITEM.CLICK") return;
                                activateClickItem(params.event.value, params);
                                requestClose(params, true);
                            },
                        ],
                    },
                    {
                        guard: ({ computed }) => computed("interactive"),
                        actions: [
                            (params) => {
                                if (params.event.type !== "ITEM.CLICK") return;
                                activateClickItem(params.event.value, params);
                            },
                        ],
                    },
                ],
            },
        },
    },

    implementations: {
        effects: {
            trackFormControl({ context, host }) {
                return host.formControl?.track({
                    part: "hiddenSelect",
                    onFieldsetDisabledChange(disabled) {
                        context.set("fieldsetDisabled", disabled);
                    },
                });
            },

            cleanupInteractions({ prop, refs, host }) {
                return () => {
                    endAllItemInteractions({ prop, refs, host });
                    refs.get("typeahead")?.clear();
                };
            },

            trackDismissLayer({ prop, host, send }) {
                return host.dismissLayer?.register({
                    part: "content",
                    excludeParts: ["trigger", "control"],
                    onEscape() {
                        const event = createDismissEvent();
                        prop("onRequestDismiss")?.(event);
                        if (event.defaultPrevented) return;
                        send({ type: "CLOSE", restoreFocus: true });
                    },
                    onInteractOutside() {
                        const event = createDismissEvent();
                        prop("onPointerDownOutside")?.(event);
                        if (event.defaultPrevented) return;
                        prop("onInteractOutside")?.(event);
                        if (event.defaultPrevented) return;
                        prop("onRequestDismiss")?.(event);
                        if (event.defaultPrevented) return;
                        send({ type: "CLOSE", restoreFocus: false });
                    },
                });
            },

            trackPositioning({ prop, context, host }) {
                const positioning = prop("positioning");
                const sameWidth = positioning?.sameWidth ?? true;
                const fitViewport = positioning?.fitViewport ?? false;
                const strategy = positioning?.strategy ?? "fixed";
                return host.position?.track({
                    anchorPart: "trigger",
                    floatingPart: "positioner",
                    placement: positioning?.placement ?? "bottom-start",
                    strategy,
                    offset: positioning?.offset ?? positioning?.gutter,
                    sameWidth,
                    fitViewport,
                    overflowPadding: positioning?.overflowPadding,
                    flip: positioning?.flip,
                    shift: positioning?.shift,
                    onUpdate(result) {
                        context.set("currentPlacement", result.placement);
                        const sameW =
                            result.anchorWidth !== undefined
                                ? fitViewport &&
                                  result.availableWidth !== undefined
                                    ? Math.min(
                                          result.anchorWidth,
                                          result.availableWidth,
                                      )
                                    : result.anchorWidth
                                : undefined;
                        context.set("positionStyle", {
                            position: strategy,
                            left: `${result.x}px`,
                            top: `${result.y}px`,
                            ...(result.anchorWidth !== undefined
                                ? {
                                      "--reference-width": `${result.anchorWidth}px`,
                                  }
                                : {}),
                            ...(sameWidth && sameW !== undefined
                                ? {
                                      width: `${sameW}px`,
                                      minWidth: `${sameW}px`,
                                      "--pf-same-width": `${sameW}px`,
                                  }
                                : {}),
                            ...(fitViewport &&
                            result.availableWidth !== undefined
                                ? {
                                      "--available-width": `${result.availableWidth}px`,
                                  }
                                : {}),
                            ...(fitViewport &&
                            result.availableHeight !== undefined
                                ? {
                                      "--available-height": `${result.availableHeight}px`,
                                  }
                                : {}),
                        });
                    },
                });
            },

            focusContent({ host }) {
                if (host.timer?.requestFrame) {
                    return host.timer.requestFrame(() => {
                        host.focus?.focus("content");
                    });
                }
                host.focus?.focus("content");
                return undefined;
            },
        },

        actions: {
            setInitialHighlight({ prop, context }) {
                if (context.get("highlightedValue") !== null) return;
                const first =
                    context.get("value")[0] ?? prop("collection").firstValue;
                context.set("highlightedValue", first);
            },

            focusContent() {
                // Handled by the open state's focusContent effect after commit.
            },
        },
    },
});
