import {
    splitterInitialSizes,
    splitterLimits,
    splitterMoveBy,
    splitterPercent,
} from "@pureform/binding-core";
import type { SplitterPanelData, SplitterSize } from "@pureform/binding-core";
import { createMachine } from "@pureform/fsm-core";

import type { SplitterMachine, SplitterSchema } from "./splitter.types";

const sizesEqual = (a: readonly number[], b: readonly number[]): boolean =>
    a.length === b.length && a.every((v, i) => v === b[i]);

const resolveSizes = (
    panels: readonly SplitterPanelData[],
    sizes: readonly SplitterSize[] | undefined,
    room: number,
): number[] => {
    if (sizes === undefined)
        return splitterInitialSizes(panels, undefined, room);
    return sizes.map((s) => splitterPercent(s, room, 0));
};

const triggerIndex = (
    panels: readonly SplitterPanelData[],
    triggerId: string,
): number => {
    const beforeId = triggerId.split(":")[0];
    return panels.findIndex((panel) => panel.id === beforeId);
};

const reconcileResizedPanels = (
    prevIds: readonly string[],
    prevSizes: readonly number[],
    nextPanels: readonly SplitterPanelData[],
    defaultSize: readonly SplitterSize[] | undefined,
    room: number,
): number[] => {
    if (nextPanels.length === 0) return [];
    const defaults = splitterInitialSizes(nextPanels, defaultSize, room);
    const prevById = new Map<string, number>();
    for (let i = 0; i < prevIds.length && i < prevSizes.length; i++) {
        prevById.set(prevIds[i]!, prevSizes[i]!);
    }
    let keptTotal = 0;
    let addedTotal = 0;
    const raw = nextPanels.map((panel, index) => {
        const existing = prevById.get(panel.id);
        if (existing !== undefined) {
            keptTotal += existing;
            return { size: existing, kept: true };
        }
        const added = defaults[index] ?? 0;
        addedTotal += added;
        return { size: added, kept: false };
    });
    if (keptTotal <= 0) return defaults;
    const remainingForKept = Math.max(0, 100 - addedTotal);
    const keptScale = remainingForKept / keptTotal;
    return raw.map((entry) =>
        entry.kept ? entry.size * keptScale : entry.size,
    );
};

export const machine: SplitterMachine = createMachine<SplitterSchema>({
    props({ props }) {
        return {
            id: props.id ?? "",
            ids: props.ids,
            dir: props.dir ?? "ltr",
            orientation: props.orientation ?? "horizontal",
            panels: props.panels ?? [],
            size: props.size,
            defaultSize: props.defaultSize,
            keyboardResizeBy: props.keyboardResizeBy ?? 1,
            onResize: props.onResize,
            onResizeStart: props.onResizeStart,
            onResizeEnd: props.onResizeEnd,
        };
    },

    initialState() {
        return "idle";
    },

    context({ prop, bindable }) {
        const room = bindable<number>(() => ({
            defaultValue: 0,
        }));
        const userResized = bindable<boolean>(() => ({
            defaultValue: false,
        }));
        return {
            size: bindable<number[]>(() => {
                const panels = prop("panels");
                const controlled = prop("size");
                const currentRoom = room.get();
                return {
                    defaultValue: splitterInitialSizes(
                        panels,
                        prop("defaultSize"),
                        currentRoom,
                    ),
                    value:
                        controlled === undefined
                            ? undefined
                            : resolveSizes(panels, controlled, currentRoom),
                    isEqual: sizesEqual,
                };
            }),
            activeResizeId: bindable<string | null>(() => ({
                defaultValue: null,
            })),
            focusedId: bindable<string | null>(() => ({
                defaultValue: null,
            })),
            room,
            userResized,
            dragStartSizes: bindable<number[]>(() => ({
                defaultValue: [],
            })),
        };
    },

    computed: {
        isHorizontal: ({ prop }) => prop("orientation") === "horizontal",
        isRtl: ({ prop }) => prop("dir") === "rtl",
    },

    refs({ prop }) {
        return {
            panelIds: prop("panels").map((p) => p.id),
        };
    },

    watch({ track, context, prop, refs }) {
        track(
            () => [
                prop("panels")
                    .map((p) => p.id)
                    .join("\0"),
            ],
            () => {
                const panels = prop("panels");
                const prevIds = refs.get("panelIds");
                refs.set(
                    "panelIds",
                    panels.map((p) => p.id),
                );
                if (prop("size") !== undefined) return;
                const current = context.get("size");
                if (!context.get("userResized")) {
                    const next = splitterInitialSizes(
                        panels,
                        prop("defaultSize"),
                        context.get("room"),
                    );
                    if (!sizesEqual(current, next)) {
                        context.set("size", next);
                    }
                } else if (current.length !== panels.length) {
                    const next = reconcileResizedPanels(
                        prevIds,
                        current,
                        panels,
                        prop("defaultSize"),
                        context.get("room"),
                    );
                    if (!sizesEqual(current, next)) {
                        context.set("size", next);
                    }
                }
            },
        );
    },

    on: {
        "SIZE.SET": { actions: ["setSize"] },
        "ROOM.SET": { actions: ["setRoom"] },
        "KEYBOARD.MOVE": { actions: ["keyboardMove"] },
    },

    states: {
        idle: {
            on: {
                "POINTER.DOWN": {
                    target: "dragging",
                    actions: ["startDrag"],
                },
                FOCUS: {
                    target: "focused",
                    actions: ["focusTrigger"],
                },
            },
        },

        focused: {
            on: {
                "POINTER.DOWN": {
                    target: "dragging",
                    actions: ["startDrag"],
                },
                FOCUS: {
                    actions: ["focusTrigger"],
                },
                BLUR: {
                    target: "idle",
                    actions: ["blurTrigger"],
                },
            },
        },

        dragging: {
            on: {
                "POINTER.DOWN": {
                    actions: ["startDrag"],
                },
                "POINTER.MOVE": {
                    actions: ["moveDrag"],
                },
                "POINTER.UP": {
                    target: "focused",
                    actions: ["endDrag"],
                },
                BLUR: {
                    actions: ["blurTrigger"],
                },
            },
        },
    },

    implementations: {
        actions: {
            startDrag({ context, event, prop }) {
                if (event.type !== "POINTER.DOWN") return;
                if (event.room !== undefined && event.room > 0) {
                    const prevRoom = context.get("room");
                    context.set("room", event.room);
                    if (
                        prevRoom <= 0 &&
                        prop("size") === undefined &&
                        !context.get("userResized") &&
                        prop("defaultSize") !== undefined
                    ) {
                        const resolved = splitterInitialSizes(
                            prop("panels"),
                            prop("defaultSize"),
                            event.room,
                        );
                        if (!sizesEqual(context.get("size"), resolved)) {
                            context.set("size", resolved);
                        }
                    }
                }
                context.set("activeResizeId", event.id);
                context.set("focusedId", event.id);
                context.set("dragStartSizes", [...context.get("size")]);
                prop("onResizeStart")?.();
            },

            moveDrag({ context, event, prop }) {
                if (event.type !== "POINTER.MOVE") return;
                const id = context.get("activeResizeId");
                if (id === null) return;
                const room =
                    event.room !== undefined ? event.room : context.get("room");
                if (event.room !== undefined && event.room > 0) {
                    const prevRoom = context.get("room");
                    context.set("room", event.room);
                    if (
                        prevRoom <= 0 &&
                        prop("size") === undefined &&
                        !context.get("userResized") &&
                        prop("defaultSize") !== undefined
                    ) {
                        const resolved = splitterInitialSizes(
                            prop("panels"),
                            prop("defaultSize"),
                            event.room,
                        );
                        if (!sizesEqual(context.get("size"), resolved)) {
                            context.set("size", resolved);
                        }
                        context.set("dragStartSizes", [...resolved]);
                    }
                }
                const panels = prop("panels");
                const index = triggerIndex(panels, id);
                if (index < 0) return;
                const startSizes = context.get("dragStartSizes");
                const limits = splitterLimits(panels, room);
                const next = splitterMoveBy(
                    startSizes,
                    index,
                    event.deltaPercent,
                    limits,
                );
                if (sizesEqual(context.get("size"), next)) return;
                context.set("userResized", true);
                context.set("size", next);
                prop("onResize")?.({ size: next, resizeTriggerId: id });
            },

            endDrag({ context, prop }) {
                const id = context.get("activeResizeId");
                const size = [...context.get("size")];
                context.set("activeResizeId", null);
                context.set("dragStartSizes", []);
                prop("onResizeEnd")?.({ size, resizeTriggerId: id });
            },

            focusTrigger({ context, event }) {
                if (event.type !== "FOCUS") return;
                context.set("focusedId", event.id);
            },

            blurTrigger({ context }) {
                context.set("focusedId", null);
            },

            keyboardMove({ context, event, prop }) {
                if (event.type !== "KEYBOARD.MOVE") return;
                const room =
                    event.room !== undefined ? event.room : context.get("room");
                if (event.room !== undefined && event.room > 0) {
                    const prevRoom = context.get("room");
                    context.set("room", event.room);
                    if (
                        prevRoom <= 0 &&
                        prop("size") === undefined &&
                        !context.get("userResized") &&
                        prop("defaultSize") !== undefined
                    ) {
                        const resolved = splitterInitialSizes(
                            prop("panels"),
                            prop("defaultSize"),
                            event.room,
                        );
                        if (!sizesEqual(context.get("size"), resolved)) {
                            context.set("size", resolved);
                        }
                    }
                }
                const panels = prop("panels");
                const index = triggerIndex(panels, event.id);
                if (index < 0) return;
                const current = context.get("size");
                const limits = splitterLimits(panels, room);
                const next = splitterMoveBy(
                    current,
                    index,
                    event.deltaPercent,
                    limits,
                );
                if (sizesEqual(current, next)) return;
                context.set("userResized", true);
                context.set("size", next);
                prop("onResize")?.({ size: next, resizeTriggerId: event.id });
            },

            setSize({ context, event, prop }) {
                if (event.type !== "SIZE.SET") return;
                const next = [...event.size];
                if (sizesEqual(context.get("size"), next)) return;
                context.set("userResized", true);
                context.set("size", next);
                prop("onResize")?.({
                    size: next,
                    resizeTriggerId: context.get("activeResizeId"),
                });
            },

            setRoom({ context, event, prop }) {
                if (event.type !== "ROOM.SET") return;
                if (context.get("room") === event.room) return;
                context.set("room", event.room);
                if (
                    prop("size") === undefined &&
                    !context.get("userResized") &&
                    prop("defaultSize") !== undefined
                ) {
                    const next = splitterInitialSizes(
                        prop("panels"),
                        prop("defaultSize"),
                        event.room,
                    );
                    if (!sizesEqual(context.get("size"), next)) {
                        context.set("size", next);
                    }
                }
            },
        },
    },
});
