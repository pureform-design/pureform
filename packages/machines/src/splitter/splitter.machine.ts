import {
    splitterInitialSizes,
    splitterLimits,
    splitterMoveBy,
    splitterPercent,
} from "@pureform/binding-core";
import type { SplitterSize } from "@pureform/binding-core";
import { createMachine } from "@pureform/fsm-core";

import type {
    PanelData,
    SplitterMachine,
    SplitterSchema,
} from "./splitter.types";

const EPSILON = 0.01;

const sizesEqual = (a: readonly number[], b: readonly number[]): boolean =>
    a.length === b.length && a.every((v, i) => v === b[i]);

export const sortPanels = (
    panels: readonly PanelData[],
): readonly PanelData[] => {
    if (!panels.some((p) => p.order !== undefined)) return panels;
    return panels
        .map((panel, index) => ({ panel, index }))
        .sort(
            (a, b) =>
                (a.panel.order ?? a.index) - (b.panel.order ?? b.index) ||
                a.index - b.index,
        )
        .map((entry) => entry.panel);
};

const collapsedPercent = (panel: PanelData, room: number): number =>
    splitterPercent(panel.collapsedSize, room, 0);

const collapseThreshold = (
    panel: PanelData,
    minPct: number,
    room: number,
): number => {
    const collapsed = collapsedPercent(panel, room);
    return minPct > collapsed
        ? collapsed + (minPct - collapsed) / 2
        : collapsed;
};

const createCollapsedMap = (
    source?: Record<string, number>,
): Record<string, number> => {
    const map = Object.create(null) as Record<string, number>;
    if (source) {
        for (const key of Object.keys(source)) {
            map[key] = source[key]!;
        }
    }
    return map;
};

const hasOwn = (map: Record<string, number>, key: string): boolean =>
    Object.prototype.hasOwnProperty.call(map, key);

interface PanelTransition {
    readonly id: string;
    readonly index: number;
    readonly size: number;
}

const initialCollapsedMap = (
    panels: readonly PanelData[],
    sizes: readonly number[],
    room: number,
): Record<string, number> => {
    const map = createCollapsedMap();
    for (let i = 0; i < panels.length; i++) {
        const panel = panels[i]!;
        if (!panel.collapsible) continue;
        const cPct = collapsedPercent(panel, room);
        const cur = sizes[i] ?? 0;
        if (cur <= cPct + EPSILON) {
            const minPct = splitterPercent(panel.minSize, room, 0);
            map[panel.id] = minPct > cPct ? minPct : Math.max(cPct, 10);
        }
    }
    return map;
};

const reconcileCollapsedPanels = (
    panels: readonly PanelData[],
    prevSizes: readonly number[],
    nextSizes: readonly number[],
    room: number,
    prevCollapsed: Record<string, number>,
    savedReferenceSizes?: readonly number[],
): {
    readonly collapsedMap: Record<string, number>;
    readonly collapseEvents: readonly PanelTransition[];
    readonly expandEvents: readonly PanelTransition[];
} => {
    const collapsedMap = createCollapsedMap(prevCollapsed);
    const collapseEvents: PanelTransition[] = [];
    const expandEvents: PanelTransition[] = [];
    const limits = splitterLimits(panels, room);

    for (let i = 0; i < panels.length; i++) {
        const panel = panels[i]!;
        if (!panel.collapsible) {
            delete collapsedMap[panel.id];
            continue;
        }
        const cPct = collapsedPercent(panel, room);
        const prevSize = prevSizes[i] ?? 0;
        const nextSize = nextSizes[i] ?? 0;
        const wasCollapsed = prevSize <= cPct + EPSILON;
        const isCollapsed = nextSize <= cPct + EPSILON;

        if (!wasCollapsed && isCollapsed) {
            const refSize = savedReferenceSizes?.[i] ?? prevSize;
            collapsedMap[panel.id] =
                refSize > cPct + EPSILON
                    ? refSize
                    : Math.max(limits[i]!.min, cPct, 10);
            collapseEvents.push({ id: panel.id, index: i, size: nextSize });
        } else if (wasCollapsed && !isCollapsed) {
            delete collapsedMap[panel.id];
            expandEvents.push({ id: panel.id, index: i, size: nextSize });
        } else if (!isCollapsed) {
            delete collapsedMap[panel.id];
        } else if (!hasOwn(collapsedMap, panel.id)) {
            collapsedMap[panel.id] = Math.max(limits[i]!.min, cPct, 10);
        }
    }

    return { collapsedMap, collapseEvents, expandEvents };
};

const remapAcceptedSizes = (
    prevIds: readonly string[],
    prevSizes: readonly number[],
    panels: readonly PanelData[],
    fallbackSizes: readonly number[],
): number[] => {
    const prevById = new Map<string, number>();
    for (let i = 0; i < prevIds.length && i < prevSizes.length; i++) {
        prevById.set(prevIds[i]!, prevSizes[i]!);
    }
    return panels.map((panel, index) => {
        const existing = prevById.get(panel.id);
        return existing !== undefined ? existing : (fallbackSizes[index] ?? 0);
    });
};

const isCollapsibleSizeValid = (
    panel: PanelData,
    size: number,
    min: number,
    max: number,
    cPct: number,
): boolean => {
    if (size > max + EPSILON) return false;
    if (!panel.collapsible) return size >= min - EPSILON;
    return Math.abs(size - cPct) <= EPSILON || size >= min - EPSILON;
};

const resolveSizes = (
    panels: readonly PanelData[],
    sizes: readonly SplitterSize[] | undefined,
    room: number,
): number[] => {
    if (sizes === undefined)
        return splitterInitialSizes(panels, undefined, room);
    return sizes.map((s) => splitterPercent(s, room, 0));
};

const triggerIndex = (
    panels: readonly PanelData[],
    triggerId: string,
): number => {
    const beforeId = triggerId.split(":")[0];
    return panels.findIndex((panel) => panel.id === beforeId);
};

const reconcileResizedPanels = (
    prevIds: readonly string[],
    prevSizes: readonly number[],
    nextPanels: readonly PanelData[],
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

const preservePixelSizes = (
    current: readonly number[],
    panels: readonly PanelData[],
    prevRoom: number,
    nextRoom: number,
): number[] => {
    if (panels.length === 0 || prevRoom <= 0 || nextRoom <= 0) {
        return [...current];
    }
    if (panels.length === 1) return [100];
    const limits = splitterLimits(panels, nextRoom);
    const wasCollapsed = panels.map(
        (panel, i) =>
            Boolean(panel.collapsible) &&
            (current[i] ?? 0) <= collapsedPercent(panel, prevRoom) + EPSILON,
    );
    const next = new Array<number>(panels.length).fill(0);
    let allocated = 0;
    for (let i = 0; i < panels.length - 1; i++) {
        const panel = panels[i]!;
        if (wasCollapsed[i]) {
            const cPct = collapsedPercent(panel, nextRoom);
            next[i] = cPct;
            allocated += cPct;
            continue;
        }
        const px = ((current[i] ?? 0) / 100) * prevRoom;
        const rawPct = (px / nextRoom) * 100;
        const minBound = limits[i]!.min;
        const maxBound = limits[i]!.max;
        const clamped = Math.min(maxBound, Math.max(minBound, rawPct));
        next[i] = clamped;
        allocated += clamped;
    }
    const lastIdx = panels.length - 1;
    const lastPanel = panels[lastIdx]!;
    const lastClamped = wasCollapsed[lastIdx]
        ? collapsedPercent(lastPanel, nextRoom)
        : Math.min(
              limits[lastIdx]!.max,
              Math.max(limits[lastIdx]!.min, 100 - allocated),
          );
    next[lastIdx] = lastClamped;
    let diff = 100 - (allocated + lastClamped);
    if (Math.abs(diff) > 1e-6 && lastIdx > 0) {
        // Distribute overflow/underflow across non-collapsed panels within their bounds.
        for (let i = lastIdx - 1; i >= 0 && Math.abs(diff) > 1e-6; i--) {
            if (wasCollapsed[i]) continue;
            const minBound = limits[i]!.min;
            const maxBound = limits[i]!.max;
            const currentVal = next[i]!;
            const clampedVal = Math.min(
                maxBound,
                Math.max(minBound, currentVal + diff),
            );
            diff -= clampedVal - currentVal;
            next[i] = clampedVal;
        }
    }
    if (Math.abs(diff) > 1e-4) {
        return [...current];
    }
    for (let i = 0; i < panels.length; i++) {
        const panel = panels[i]!;
        if (
            !isCollapsibleSizeValid(
                panel,
                next[i]!,
                limits[i]!.min,
                limits[i]!.max,
                collapsedPercent(panel, nextRoom),
            )
        ) {
            return [...current];
        }
    }
    return next;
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
            resizeBehavior: props.resizeBehavior ?? "preserve-relative-size",
            nonce: props.nonce,
            registry: props.registry,
            onResize: props.onResize,
            onResizeStart: props.onResizeStart,
            onResizeEnd: props.onResizeEnd,
            onCollapse: props.onCollapse,
            onExpand: props.onExpand,
        };
    },

    initialState() {
        return "idle";
    },

    exit: ["dispose"],

    context({ prop, bindable }) {
        const room = bindable<number>(() => ({
            defaultValue: 0,
        }));
        const userResized = bindable<boolean>(() => ({
            defaultValue: false,
        }));
        const ordered = sortPanels(prop("panels"));
        const controlledInit = prop("size");
        const initSizes =
            controlledInit !== undefined
                ? resolveSizes(ordered, controlledInit, room.get())
                : splitterInitialSizes(
                      ordered,
                      prop("defaultSize"),
                      room.get(),
                  );
        return {
            size: bindable<number[]>(() => {
                const panels = sortPanels(prop("panels"));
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
            hoveredId: bindable<string | null>(() => ({
                defaultValue: null,
            })),
            hoverTempId: bindable<string | null>(() => ({
                defaultValue: null,
            })),
            collapsedPanels: bindable<Record<string, number>>(() => ({
                defaultValue: initialCollapsedMap(
                    ordered,
                    initSizes,
                    room.get(),
                ),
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
        orderedPanels: ({ prop }) => sortPanels(prop("panels")),
    },

    refs({ prop }) {
        const ordered = sortPanels(prop("panels"));
        const controlledInit = prop("size");
        const initSizes =
            controlledInit !== undefined
                ? resolveSizes(ordered, controlledInit, 0)
                : splitterInitialSizes(ordered, prop("defaultSize"), 0);
        const ids = ordered.map((p) => p.id);
        return {
            panelIds: ids,
            lastAcceptedPanelIds: [...ids],
            lastAcceptedSizes: [...initSizes],
            onDispose: null,
        };
    },

    watch({ track, context, prop, refs }) {
        track(
            () => [
                sortPanels(prop("panels"))
                    .map((p) => `${p.id}:${p.order ?? ""}`)
                    .join("\0"),
            ],
            () => {
                const panels = sortPanels(prop("panels"));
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
                        refs.set(
                            "lastAcceptedPanelIds",
                            panels.map((p) => p.id),
                        );
                        refs.set("lastAcceptedSizes", [...next]);
                        context.set("size", next);
                    }
                } else {
                    const next = reconcileResizedPanels(
                        prevIds,
                        current,
                        panels,
                        prop("defaultSize"),
                        context.get("room"),
                    );
                    if (!sizesEqual(current, next)) {
                        refs.set(
                            "lastAcceptedPanelIds",
                            panels.map((p) => p.id),
                        );
                        refs.set("lastAcceptedSizes", [...next]);
                        context.set("size", next);
                    }
                }
            },
        );
        track(
            () => [
                prop("size"),
                sortPanels(prop("panels"))
                    .map((p) => p.id)
                    .join("\0"),
            ],
            () => {
                if (prop("size") === undefined) return;
                const panels = sortPanels(prop("panels"));
                const room = context.get("room");
                const accepted = context.get("size");
                const prevIds = refs.get("lastAcceptedPanelIds");
                const prevAccepted = remapAcceptedSizes(
                    prevIds,
                    refs.get("lastAcceptedSizes"),
                    panels,
                    accepted,
                );
                const nextIds = panels.map((p) => p.id);
                if (sizesEqual(prevAccepted, accepted)) {
                    refs.set("lastAcceptedPanelIds", nextIds);
                    refs.set("lastAcceptedSizes", [...accepted]);
                    return;
                }
                const { collapsedMap, collapseEvents, expandEvents } =
                    reconcileCollapsedPanels(
                        panels,
                        prevAccepted,
                        accepted,
                        room,
                        context.get("collapsedPanels"),
                    );
                refs.set("lastAcceptedPanelIds", nextIds);
                refs.set("lastAcceptedSizes", [...accepted]);
                context.set("collapsedPanels", collapsedMap);
                for (const details of collapseEvents) {
                    prop("onCollapse")?.(details);
                }
                for (const details of expandEvents) {
                    prop("onExpand")?.(details);
                }
            },
        );
    },

    on: {
        "SIZE.SET": { actions: ["setSize"] },
        "ROOM.SET": { actions: ["setRoom"] },
        "KEYBOARD.MOVE": { actions: ["keyboardMove"] },
        "PANEL.COLLAPSE": { actions: ["collapsePanel"] },
        "PANEL.EXPAND": { actions: ["expandPanel"] },
        "PANEL.RESIZE": { actions: ["resizePanel"] },
        "SIZES.RESET": { actions: ["resetSizes"] },
    },

    states: {
        idle: {
            on: {
                "POINTER.OVER": [
                    {
                        guard: "isHoverTemp",
                        target: "hover:temp",
                        actions: ["hoverTrigger"],
                    },
                    {
                        target: "hover",
                        actions: ["hoverTrigger"],
                    },
                ],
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

        hover: {
            on: {
                "POINTER.OVER": [
                    {
                        guard: "isHoverTemp",
                        target: "hover:temp",
                        actions: ["hoverTrigger"],
                    },
                    {
                        actions: ["hoverTrigger"],
                    },
                ],
                "POINTER.LEAVE": {
                    target: "idle",
                    actions: ["unhoverTrigger"],
                },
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

        "hover:temp": {
            on: {
                "POINTER.OVER": [
                    {
                        guard: "isNotHoverTemp",
                        target: "hover",
                        actions: ["hoverTrigger"],
                    },
                    {
                        actions: ["hoverTrigger"],
                    },
                ],
                "POINTER.LEAVE": {
                    target: "idle",
                    actions: ["unhoverTrigger"],
                },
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
                "POINTER.OVER": {
                    actions: ["hoverTrigger"],
                },
                "POINTER.LEAVE": {
                    actions: ["unhoverTrigger"],
                },
                "POINTER.DOWN": {
                    target: "dragging",
                    actions: ["startDrag"],
                },
                FOCUS: {
                    actions: ["focusTrigger"],
                },
                BLUR: [
                    {
                        guard: "hasHovered",
                        target: "hover",
                        actions: ["blurTrigger"],
                    },
                    {
                        guard: "hasHoverTemp",
                        target: "hover:temp",
                        actions: ["blurTrigger"],
                    },
                    {
                        target: "idle",
                        actions: ["blurTrigger"],
                    },
                ],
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
                "POINTER.LEAVE": {
                    actions: ["unhoverTrigger"],
                },
                BLUR: {
                    actions: ["blurTrigger"],
                },
            },
        },
    },

    implementations: {
        guards: {
            isHoverTemp({ event }) {
                return event.type === "POINTER.OVER" && Boolean(event.temp);
            },
            isNotHoverTemp({ event }) {
                return event.type === "POINTER.OVER" && !event.temp;
            },
            hasHovered({ context }) {
                return context.get("hoveredId") !== null;
            },
            hasHoverTemp({ context }) {
                return context.get("hoverTempId") !== null;
            },
        },

        actions: {
            dispose({ refs }) {
                refs.get("onDispose")?.();
            },

            hoverTrigger({ context, event }) {
                if (event.type !== "POINTER.OVER") return;
                if (event.temp) {
                    context.set("hoverTempId", event.id);
                    context.set("hoveredId", null);
                } else {
                    context.set("hoveredId", event.id);
                    context.set("hoverTempId", null);
                }
            },

            unhoverTrigger({ context, event }) {
                if (event.type !== "POINTER.LEAVE") return;
                if (
                    event.id === undefined ||
                    context.get("hoveredId") === event.id
                ) {
                    context.set("hoveredId", null);
                }
                if (
                    event.id === undefined ||
                    context.get("hoverTempId") === event.id
                ) {
                    context.set("hoverTempId", null);
                }
            },

            startDrag({ context, event, prop, refs }) {
                if (event.type !== "POINTER.DOWN") return;
                const panels = sortPanels(prop("panels"));
                if (event.room !== undefined && event.room > 0) {
                    const prevRoom = context.get("room");
                    context.set("room", event.room);
                    if (prop("size") !== undefined) {
                        const accepted = context.get("size");
                        refs.set(
                            "lastAcceptedPanelIds",
                            panels.map((p) => p.id),
                        );
                        refs.set("lastAcceptedSizes", [...accepted]);
                        if (prevRoom <= 0) {
                            context.set(
                                "collapsedPanels",
                                initialCollapsedMap(
                                    panels,
                                    accepted,
                                    event.room,
                                ),
                            );
                        }
                    } else if (
                        prevRoom <= 0 &&
                        !context.get("userResized") &&
                        prop("defaultSize") !== undefined
                    ) {
                        const resolved = splitterInitialSizes(
                            panels,
                            prop("defaultSize"),
                            event.room,
                        );
                        if (!sizesEqual(context.get("size"), resolved)) {
                            refs.set(
                                "lastAcceptedPanelIds",
                                panels.map((p) => p.id),
                            );
                            refs.set("lastAcceptedSizes", [...resolved]);
                            context.set("size", resolved);
                            context.set(
                                "collapsedPanels",
                                initialCollapsedMap(
                                    panels,
                                    resolved,
                                    event.room,
                                ),
                            );
                        }
                    }
                }
                context.set("activeResizeId", event.id);
                context.set("focusedId", event.id);
                context.set("dragStartSizes", [...context.get("size")]);
                prop("onResizeStart")?.();
            },

            moveDrag({ context, event, prop, refs }) {
                if (event.type !== "POINTER.MOVE") return;
                const id = context.get("activeResizeId");
                if (id === null) return;
                const panels = sortPanels(prop("panels"));
                const room =
                    event.room !== undefined ? event.room : context.get("room");
                if (event.room !== undefined && event.room > 0) {
                    const prevRoom = context.get("room");
                    context.set("room", event.room);
                    if (prop("size") !== undefined) {
                        const accepted = context.get("size");
                        refs.set(
                            "lastAcceptedPanelIds",
                            panels.map((p) => p.id),
                        );
                        refs.set("lastAcceptedSizes", [...accepted]);
                        if (prevRoom <= 0) {
                            context.set(
                                "collapsedPanels",
                                initialCollapsedMap(
                                    panels,
                                    accepted,
                                    event.room,
                                ),
                            );
                        }
                    } else if (
                        prevRoom <= 0 &&
                        !context.get("userResized") &&
                        prop("defaultSize") !== undefined
                    ) {
                        const resolved = splitterInitialSizes(
                            panels,
                            prop("defaultSize"),
                            event.room,
                        );
                        if (!sizesEqual(context.get("size"), resolved)) {
                            refs.set(
                                "lastAcceptedPanelIds",
                                panels.map((p) => p.id),
                            );
                            refs.set("lastAcceptedSizes", [...resolved]);
                            context.set("size", resolved);
                            context.set(
                                "collapsedPanels",
                                initialCollapsedMap(
                                    panels,
                                    resolved,
                                    event.room,
                                ),
                            );
                        }
                        context.set("dragStartSizes", [...resolved]);
                    }
                }
                const index = triggerIndex(panels, id);
                if (index < 0 || index + 1 >= panels.length) return;
                const startSizes = context.get("dragStartSizes");
                const limits = splitterLimits(panels, room);
                let next = splitterMoveBy(
                    startSizes,
                    index,
                    event.deltaPercent,
                    limits,
                );

                // Q3: Collapsible panel threshold takes precedence during drag,
                // while never pushing the adjacent panel beyond its bounds.
                const beforePanel = panels[index]!;
                const afterPanel = panels[index + 1]!;
                const pairTotal =
                    (startSizes[index] ?? 0) + (startSizes[index + 1] ?? 0);

                if (beforePanel.collapsible) {
                    const rawBefore =
                        (startSizes[index] ?? 0) + event.deltaPercent;
                    const cPct = collapsedPercent(beforePanel, room);
                    const threshold = collapseThreshold(
                        beforePanel,
                        limits[index]!.min,
                        room,
                    );
                    if (rawBefore <= threshold) {
                        const siblingTarget = pairTotal - cPct;
                        if (
                            siblingTarget >= limits[index + 1]!.min - EPSILON &&
                            siblingTarget <= limits[index + 1]!.max + EPSILON
                        ) {
                            next = [...startSizes];
                            next[index] = cPct;
                            next[index + 1] = Math.min(
                                limits[index + 1]!.max,
                                Math.max(limits[index + 1]!.min, siblingTarget),
                            );
                        }
                    }
                }

                if (afterPanel.collapsible) {
                    const rawAfter =
                        (startSizes[index + 1] ?? 0) - event.deltaPercent;
                    const cPct = collapsedPercent(afterPanel, room);
                    const threshold = collapseThreshold(
                        afterPanel,
                        limits[index + 1]!.min,
                        room,
                    );
                    if (rawAfter <= threshold) {
                        const siblingTarget = pairTotal - cPct;
                        if (
                            siblingTarget >= limits[index]!.min - EPSILON &&
                            siblingTarget <= limits[index]!.max + EPSILON
                        ) {
                            next = [...startSizes];
                            next[index + 1] = cPct;
                            next[index] = Math.min(
                                limits[index]!.max,
                                Math.max(limits[index]!.min, siblingTarget),
                            );
                        }
                    }
                }

                const currentSizes = context.get("size");
                if (prop("size") !== undefined) {
                    if (sizesEqual(currentSizes, next)) return;
                    context.set("userResized", true);
                    prop("onResize")?.({ size: next, resizeTriggerId: id });
                    return;
                }
                const { collapsedMap, collapseEvents, expandEvents } =
                    reconcileCollapsedPanels(
                        panels,
                        currentSizes,
                        next,
                        room,
                        context.get("collapsedPanels"),
                        startSizes,
                    );

                if (
                    sizesEqual(currentSizes, next) &&
                    collapseEvents.length === 0 &&
                    expandEvents.length === 0
                ) {
                    return;
                }
                refs.set(
                    "lastAcceptedPanelIds",
                    panels.map((p) => p.id),
                );
                refs.set("lastAcceptedSizes", [...next]);
                context.set("collapsedPanels", collapsedMap);
                context.set("userResized", true);
                context.set("size", next);
                prop("onResize")?.({ size: next, resizeTriggerId: id });
                for (const details of collapseEvents) {
                    prop("onCollapse")?.(details);
                }
                for (const details of expandEvents) {
                    prop("onExpand")?.(details);
                }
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

            keyboardMove({ context, event, prop, refs }) {
                if (event.type !== "KEYBOARD.MOVE") return;
                const panels = sortPanels(prop("panels"));
                const room =
                    event.room !== undefined ? event.room : context.get("room");
                if (event.room !== undefined && event.room > 0) {
                    const prevRoom = context.get("room");
                    context.set("room", event.room);
                    if (prop("size") !== undefined) {
                        const accepted = context.get("size");
                        refs.set(
                            "lastAcceptedPanelIds",
                            panels.map((p) => p.id),
                        );
                        refs.set("lastAcceptedSizes", [...accepted]);
                        if (prevRoom <= 0) {
                            context.set(
                                "collapsedPanels",
                                initialCollapsedMap(
                                    panels,
                                    accepted,
                                    event.room,
                                ),
                            );
                        }
                    } else if (
                        prevRoom <= 0 &&
                        !context.get("userResized") &&
                        prop("defaultSize") !== undefined
                    ) {
                        const resolved = splitterInitialSizes(
                            panels,
                            prop("defaultSize"),
                            event.room,
                        );
                        if (!sizesEqual(context.get("size"), resolved)) {
                            refs.set(
                                "lastAcceptedPanelIds",
                                panels.map((p) => p.id),
                            );
                            refs.set("lastAcceptedSizes", [...resolved]);
                            context.set("size", resolved);
                            context.set(
                                "collapsedPanels",
                                initialCollapsedMap(
                                    panels,
                                    resolved,
                                    event.room,
                                ),
                            );
                        }
                    }
                }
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
                if (prop("size") !== undefined) {
                    context.set("userResized", true);
                    prop("onResize")?.({
                        size: next,
                        resizeTriggerId: event.id,
                    });
                    return;
                }
                const { collapsedMap, collapseEvents, expandEvents } =
                    reconcileCollapsedPanels(
                        panels,
                        current,
                        next,
                        room,
                        context.get("collapsedPanels"),
                    );
                refs.set(
                    "lastAcceptedPanelIds",
                    panels.map((p) => p.id),
                );
                refs.set("lastAcceptedSizes", [...next]);
                context.set("collapsedPanels", collapsedMap);
                context.set("userResized", true);
                context.set("size", next);
                prop("onResize")?.({ size: next, resizeTriggerId: event.id });
                for (const details of collapseEvents) {
                    prop("onCollapse")?.(details);
                }
                for (const details of expandEvents) {
                    prop("onExpand")?.(details);
                }
            },

            setSize({ context, event, prop, refs }) {
                if (event.type !== "SIZE.SET") return;
                const current = context.get("size");
                const next = [...event.size];
                if (sizesEqual(current, next)) return;
                if (prop("size") !== undefined) {
                    context.set("userResized", true);
                    prop("onResize")?.({
                        size: next,
                        resizeTriggerId: context.get("activeResizeId"),
                    });
                    return;
                }
                const panels = sortPanels(prop("panels"));
                const room = context.get("room");
                const { collapsedMap, collapseEvents, expandEvents } =
                    reconcileCollapsedPanels(
                        panels,
                        current,
                        next,
                        room,
                        context.get("collapsedPanels"),
                    );
                refs.set(
                    "lastAcceptedPanelIds",
                    panels.map((p) => p.id),
                );
                refs.set("lastAcceptedSizes", [...next]);
                context.set("collapsedPanels", collapsedMap);
                context.set("userResized", true);
                context.set("size", next);
                prop("onResize")?.({
                    size: next,
                    resizeTriggerId: context.get("activeResizeId"),
                });
                for (const details of collapseEvents) {
                    prop("onCollapse")?.(details);
                }
                for (const details of expandEvents) {
                    prop("onExpand")?.(details);
                }
            },

            setRoom({ context, event, prop, refs }) {
                if (event.type !== "ROOM.SET") return;
                const prevRoom = context.get("room");
                if (prevRoom === event.room) return;
                const panels = sortPanels(prop("panels"));
                const panelIds = panels.map((p) => p.id);
                const controlled = prop("size");
                const prevSizes = context.get("size");
                context.set("room", event.room);
                if (controlled !== undefined) {
                    const accepted = context.get("size");
                    refs.set("lastAcceptedPanelIds", panelIds);
                    refs.set("lastAcceptedSizes", [...accepted]);
                    if (prevRoom <= 0 && event.room > 0) {
                        context.set(
                            "collapsedPanels",
                            initialCollapsedMap(panels, accepted, event.room),
                        );
                        return;
                    }
                    if (
                        prop("resizeBehavior") === "preserve-pixel-size" &&
                        prevRoom > 0 &&
                        event.room > 0
                    ) {
                        const hasPixelSize = controlled.some(
                            (s) =>
                                typeof s === "string" &&
                                s.trim().endsWith("px"),
                        );
                        if (!hasPixelSize) {
                            const next = preservePixelSizes(
                                prevSizes,
                                panels,
                                prevRoom,
                                event.room,
                            );
                            if (!sizesEqual(accepted, next)) {
                                prop("onResize")?.({
                                    size: next,
                                    resizeTriggerId: null,
                                });
                            }
                        }
                    }
                    return;
                }
                if (
                    prevRoom <= 0 &&
                    !context.get("userResized") &&
                    prop("defaultSize") !== undefined
                ) {
                    const next = splitterInitialSizes(
                        panels,
                        prop("defaultSize"),
                        event.room,
                    );
                    if (!sizesEqual(context.get("size"), next)) {
                        refs.set("lastAcceptedPanelIds", panelIds);
                        refs.set("lastAcceptedSizes", [...next]);
                        context.set("size", next);
                        context.set(
                            "collapsedPanels",
                            initialCollapsedMap(panels, next, event.room),
                        );
                    }
                    return;
                }
                if (
                    prop("resizeBehavior") === "preserve-pixel-size" &&
                    prevRoom > 0 &&
                    event.room > 0
                ) {
                    const next = preservePixelSizes(
                        context.get("size"),
                        panels,
                        prevRoom,
                        event.room,
                    );
                    if (!sizesEqual(context.get("size"), next)) {
                        refs.set("lastAcceptedPanelIds", panelIds);
                        refs.set("lastAcceptedSizes", [...next]);
                        context.set("size", next);
                        prop("onResize")?.({
                            size: next,
                            resizeTriggerId: null,
                        });
                    }
                }
            },

            collapsePanel({ context, event, prop, refs }) {
                if (event.type !== "PANEL.COLLAPSE") return;
                const panels = sortPanels(prop("panels"));
                const index = panels.findIndex((p) => p.id === event.id);
                if (index < 0) return;
                const panel = panels[index]!;
                if (!panel.collapsible) return;

                const room = context.get("room");
                const current = context.get("size");
                const curSize = current[index] ?? 0;
                const cPct = collapsedPercent(panel, room);
                const collapsedMap = context.get("collapsedPanels");
                if (curSize <= cPct + EPSILON) {
                    return;
                }

                const siblingIndex =
                    index + 1 < panels.length ? index + 1 : index - 1;
                if (siblingIndex < 0) return;

                const limits = splitterLimits(panels, room);
                const freed = curSize - cPct;
                const next = [...current];
                next[index] = cPct;

                let remaining = freed;
                const giveTo = (targetIdx: number) => {
                    if (remaining <= 1e-6) return;
                    const targetPanel = panels[targetIdx]!;
                    const targetSize = next[targetIdx] ?? 0;
                    const targetLimit = limits[targetIdx]!;
                    const targetCollapsedPct = collapsedPercent(
                        targetPanel,
                        room,
                    );
                    const targetWasCollapsed =
                        targetPanel.collapsible &&
                        targetSize <= targetCollapsedPct + EPSILON;
                    const capacity = Math.max(0, targetLimit.max - targetSize);
                    const give = Math.min(remaining, capacity);
                    if (
                        targetWasCollapsed &&
                        targetSize + give < targetLimit.min - EPSILON
                    ) {
                        return;
                    }
                    next[targetIdx] = targetSize + give;
                    remaining -= give;
                };
                giveTo(siblingIndex);
                for (let i = 0; i < panels.length && remaining > 1e-6; i++) {
                    if (i === index || i === siblingIndex) continue;
                    giveTo(i);
                }
                if (remaining > EPSILON) {
                    return;
                }

                if (prop("size") !== undefined) {
                    context.set("userResized", true);
                    prop("onResize")?.({ size: next, resizeTriggerId: null });
                    return;
                }

                const {
                    collapsedMap: nextCollapsed,
                    collapseEvents,
                    expandEvents,
                } = reconcileCollapsedPanels(
                    panels,
                    current,
                    next,
                    room,
                    collapsedMap,
                );
                refs.set(
                    "lastAcceptedPanelIds",
                    panels.map((p) => p.id),
                );
                refs.set("lastAcceptedSizes", [...next]);
                context.set("collapsedPanels", nextCollapsed);
                context.set("userResized", true);
                context.set("size", next);
                prop("onResize")?.({ size: next, resizeTriggerId: null });
                for (const details of collapseEvents) {
                    prop("onCollapse")?.(details);
                }
                for (const details of expandEvents) {
                    prop("onExpand")?.(details);
                }
            },

            expandPanel({ context, event, prop, refs }) {
                if (event.type !== "PANEL.EXPAND") return;
                const panels = sortPanels(prop("panels"));
                const index = panels.findIndex((p) => p.id === event.id);
                if (index < 0) return;
                const panel = panels[index]!;
                if (!panel.collapsible) return;

                const room = context.get("room");
                const current = context.get("size");
                const curSize = current[index] ?? 0;
                const cPct = collapsedPercent(panel, room);
                const collapsedMap = context.get("collapsedPanels");
                const isCollapsed = curSize <= cPct + EPSILON;
                if (!isCollapsed) return;

                const siblingIndex =
                    index + 1 < panels.length ? index + 1 : index - 1;
                if (siblingIndex < 0) return;

                const limits = splitterLimits(panels, room);
                const minPct = event.minSize ?? limits[index]!.min;
                const maxPct = limits[index]!.max;
                const saved = hasOwn(collapsedMap, event.id)
                    ? collapsedMap[event.id]
                    : undefined;
                let target = Math.max(minPct, saved ?? minPct);
                if (target <= cPct + EPSILON) {
                    target = Math.min(maxPct, Math.max(minPct, 10));
                }
                target = Math.min(maxPct, target);

                const siblingLimit = limits[siblingIndex]!;
                const siblingSize = current[siblingIndex] ?? 0;
                const maxTake = Math.max(0, siblingSize - siblingLimit.min);
                const actualDelta = Math.min(target - curSize, maxTake);
                const expandedSize = curSize + actualDelta;

                if (
                    expandedSize + EPSILON < minPct ||
                    expandedSize <= cPct + EPSILON
                ) {
                    return;
                }

                const next = [...current];
                next[index] = expandedSize;
                next[siblingIndex] = siblingSize - actualDelta;

                if (prop("size") !== undefined) {
                    context.set("userResized", true);
                    prop("onResize")?.({ size: next, resizeTriggerId: null });
                    return;
                }

                const nextCollapsed = createCollapsedMap(collapsedMap);
                delete nextCollapsed[event.id];
                refs.set(
                    "lastAcceptedPanelIds",
                    panels.map((p) => p.id),
                );
                refs.set("lastAcceptedSizes", [...next]);
                context.set("collapsedPanels", nextCollapsed);
                context.set("userResized", true);
                context.set("size", next);
                prop("onResize")?.({ size: next, resizeTriggerId: null });
                prop("onExpand")?.({
                    id: event.id,
                    index,
                    size: expandedSize,
                });
            },

            resizePanel({ context, event, prop, refs }) {
                if (event.type !== "PANEL.RESIZE") return;
                const panels = sortPanels(prop("panels"));
                const index = panels.findIndex((p) => p.id === event.id);
                if (index < 0) return;
                const panel = panels[index]!;
                const siblingIndex =
                    index + 1 < panels.length ? index + 1 : index - 1;
                if (siblingIndex < 0) return;

                const room = context.get("room");
                const current = context.get("size");
                const limits = splitterLimits(panels, room);
                const cPct = collapsedPercent(panel, room);
                const minBound = panel.collapsible
                    ? Math.min(limits[index]!.min, cPct)
                    : limits[index]!.min;
                const maxBound = limits[index]!.max;
                const desired = Math.min(
                    maxBound,
                    Math.max(minBound, event.size),
                );
                const curSize = current[index] ?? 0;
                const siblingSize = current[siblingIndex] ?? 0;
                const siblingPanel = panels[siblingIndex]!;
                const siblingLimit = limits[siblingIndex]!;
                const siblingCollapsedPct = collapsedPercent(
                    siblingPanel,
                    room,
                );
                const siblingWasCollapsed =
                    siblingPanel.collapsible &&
                    siblingSize <= siblingCollapsedPct + EPSILON;
                const siblingMin = siblingWasCollapsed
                    ? Math.min(siblingLimit.min, siblingCollapsedPct)
                    : siblingLimit.min;
                const siblingMax = siblingLimit.max;

                const deltaMin = Math.max(
                    minBound - curSize,
                    siblingSize - siblingMax,
                );
                const deltaMax = Math.min(
                    maxBound - curSize,
                    siblingSize - siblingMin,
                );
                if (deltaMin > deltaMax + 1e-9) return;

                const rawDelta = desired - curSize;
                const actualDelta = Math.min(
                    deltaMax,
                    Math.max(deltaMin, rawDelta),
                );
                if (
                    Math.abs(rawDelta) > 1e-9 &&
                    Math.sign(actualDelta) === -Math.sign(rawDelta)
                ) {
                    return;
                }

                const nextTarget = curSize + actualDelta;
                const nextSibling = siblingSize - actualDelta;
                if (
                    !isCollapsibleSizeValid(
                        panel,
                        nextTarget,
                        limits[index]!.min,
                        maxBound,
                        cPct,
                    ) ||
                    !isCollapsibleSizeValid(
                        siblingPanel,
                        nextSibling,
                        siblingLimit.min,
                        siblingMax,
                        siblingCollapsedPct,
                    )
                ) {
                    return;
                }

                const next = [...current];
                next[index] = nextTarget;
                next[siblingIndex] = nextSibling;

                if (sizesEqual(current, next)) return;

                if (prop("size") !== undefined) {
                    context.set("userResized", true);
                    prop("onResize")?.({ size: next, resizeTriggerId: null });
                    return;
                }

                const { collapsedMap, collapseEvents, expandEvents } =
                    reconcileCollapsedPanels(
                        panels,
                        current,
                        next,
                        room,
                        context.get("collapsedPanels"),
                    );

                refs.set(
                    "lastAcceptedPanelIds",
                    panels.map((p) => p.id),
                );
                refs.set("lastAcceptedSizes", [...next]);
                context.set("collapsedPanels", collapsedMap);
                context.set("userResized", true);
                context.set("size", next);
                prop("onResize")?.({ size: next, resizeTriggerId: null });
                for (const details of collapseEvents) {
                    prop("onCollapse")?.(details);
                }
                for (const details of expandEvents) {
                    prop("onExpand")?.(details);
                }
            },

            resetSizes({ context, prop, refs }) {
                const panels = sortPanels(prop("panels"));
                const room = context.get("room");
                const current = context.get("size");
                const next = splitterInitialSizes(
                    panels,
                    prop("defaultSize"),
                    room,
                );
                if (prop("size") !== undefined) {
                    context.set("userResized", false);
                    if (!sizesEqual(current, next)) {
                        prop("onResize")?.({
                            size: next,
                            resizeTriggerId: null,
                        });
                    }
                    return;
                }
                const { collapseEvents, expandEvents } =
                    reconcileCollapsedPanels(
                        panels,
                        current,
                        next,
                        room,
                        context.get("collapsedPanels"),
                    );
                refs.set(
                    "lastAcceptedPanelIds",
                    panels.map((p) => p.id),
                );
                refs.set("lastAcceptedSizes", [...next]);
                context.set("userResized", false);
                context.set(
                    "collapsedPanels",
                    initialCollapsedMap(panels, next, room),
                );
                if (sizesEqual(current, next)) return;
                context.set("size", next);
                prop("onResize")?.({ size: next, resizeTriggerId: null });
                for (const details of collapseEvents) {
                    prop("onCollapse")?.(details);
                }
                for (const details of expandEvents) {
                    prop("onExpand")?.(details);
                }
            },
        },
    },
});
