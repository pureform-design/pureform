// Zero-DOM cross-platform splitter registry for 2D intersection dragging across
// overlapping/orthogonal splitters. Web uses `getBoundingClientRect()`, while
// React Native / RN Web can supply `measureInWindow()`.

import type { Orientation } from "./splitter.types";

export interface SplitterRect {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

export interface SplitterPoint {
    readonly x: number;
    readonly y: number;
}

export interface HitAreaMargins {
    readonly coarse?: number | undefined;
    readonly fine?: number | undefined;
}

export interface SplitterRegistryOptions {
    readonly hitAreaMargins?: HitAreaMargins | undefined;
}

export interface RegisteredTrigger {
    readonly id: string;
    readonly orientation: Orientation;
    readonly getRect: () => SplitterRect | null;
    readonly onDragStart?: ((point: SplitterPoint) => void) | undefined;
    readonly onDragMove?: ((point: SplitterPoint) => void) | undefined;
    readonly onDragEnd?: (() => void) | undefined;
    readonly onHoverChange?:
        | ((hovered: boolean, temp?: boolean) => void)
        | undefined;
}

export interface SplitterRegistry {
    readonly hitAreaMargins: {
        readonly coarse: number;
        readonly fine: number;
    };
    readonly register: (entry: RegisteredTrigger) => () => void;
    readonly unregister: (id: string) => void;
    readonly getEntries: () => readonly RegisteredTrigger[];
    readonly hitTest: (
        point: SplitterPoint,
        pointerType?: string,
    ) => RegisteredTrigger[];
    readonly isIntersection: (
        point: SplitterPoint,
        pointerType?: string,
    ) => boolean;
    readonly startDrag: (
        point: SplitterPoint,
        pointerType?: string,
    ) => RegisteredTrigger[];
    readonly moveDrag: (point: SplitterPoint) => void;
    readonly endDrag: () => void;
    readonly getActiveTriggers: () => readonly RegisteredTrigger[];
    readonly clear: () => void;
}

const DEFAULT_COARSE_MARGIN = 15;
const DEFAULT_FINE_MARGIN = 5;

function containsPoint(
    rect: SplitterRect,
    point: SplitterPoint,
    margin: number,
): boolean {
    return (
        point.x >= rect.x - margin &&
        point.x <= rect.x + rect.width + margin &&
        point.y >= rect.y - margin &&
        point.y <= rect.y + rect.height + margin
    );
}

/** Creates a zero-DOM registry coordinating pointer hit-testing across multiple splitters. */
export function createSplitterRegistry(
    options: SplitterRegistryOptions = {},
): SplitterRegistry {
    const hitAreaMargins = {
        coarse: options.hitAreaMargins?.coarse ?? DEFAULT_COARSE_MARGIN,
        fine: options.hitAreaMargins?.fine ?? DEFAULT_FINE_MARGIN,
    };

    const entries = new Map<string, RegisteredTrigger>();
    let activeTriggers: RegisteredTrigger[] = [];

    const marginFor = (pointerType?: string): number =>
        pointerType === "touch" ? hitAreaMargins.coarse : hitAreaMargins.fine;

    const hitTest = (
        point: SplitterPoint,
        pointerType?: string,
    ): RegisteredTrigger[] => {
        const margin = marginFor(pointerType);
        const hits: RegisteredTrigger[] = [];
        for (const entry of entries.values()) {
            const rect = entry.getRect();
            if (!rect) continue;
            if (containsPoint(rect, point, margin)) {
                hits.push(entry);
            }
        }
        return hits;
    };

    const isIntersection = (
        point: SplitterPoint,
        pointerType?: string,
    ): boolean => {
        const hits = hitTest(point, pointerType);
        let hasHorizontal = false;
        let hasVertical = false;
        for (const hit of hits) {
            if (hit.orientation === "horizontal") hasHorizontal = true;
            if (hit.orientation === "vertical") hasVertical = true;
            if (hasHorizontal && hasVertical) return true;
        }
        return false;
    };

    const unregister = (id: string) => {
        entries.delete(id);
        const ending: RegisteredTrigger[] = [];
        const remaining: RegisteredTrigger[] = [];
        for (const entry of activeTriggers) {
            if (entry.id === id) {
                ending.push(entry);
            } else {
                remaining.push(entry);
            }
        }
        activeTriggers = remaining;
        for (const trigger of ending) {
            trigger.onDragEnd?.();
        }
    };

    return {
        hitAreaMargins,
        register(entry) {
            entries.set(entry.id, entry);
            return () => {
                if (entries.get(entry.id) === entry) {
                    unregister(entry.id);
                }
            };
        },
        unregister,
        getEntries() {
            return [...entries.values()];
        },
        hitTest,
        isIntersection,
        startDrag(point, pointerType) {
            activeTriggers = hitTest(point, pointerType);
            for (const trigger of [...activeTriggers]) {
                if (!activeTriggers.includes(trigger)) continue;
                trigger.onDragStart?.(point);
            }
            return [...activeTriggers];
        },
        moveDrag(point) {
            for (const trigger of [...activeTriggers]) {
                if (!activeTriggers.includes(trigger)) continue;
                trigger.onDragMove?.(point);
            }
        },
        endDrag() {
            const ending = activeTriggers;
            activeTriggers = [];
            for (const trigger of ending) {
                trigger.onDragEnd?.();
            }
        },
        getActiveTriggers() {
            return [...activeTriggers];
        },
        clear() {
            const ending = activeTriggers;
            entries.clear();
            activeTriggers = [];
            for (const trigger of ending) {
                trigger.onDragEnd?.();
            }
        },
    };
}
