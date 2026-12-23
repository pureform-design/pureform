// Composable widget behavior modules: interaction, roving focus, typeahead, highlight,
// dismissable, and presence. Zero DOM or framework dependencies.

import type { ListCollection } from "@pureform/fsm-collections";
import type {
    DismissLayerOptions,
    DismissLayer,
    PartTarget,
    Presence,
    Timer,
} from "@pureform/fsm-host";

type VoidFn = () => void;

// ---------------------------------------------------------------------------
// withInteraction — structural match for @pureform/binding-core/interaction
// ---------------------------------------------------------------------------

export type InteractionPointerKind =
    | "mouse"
    | "touch"
    | "pen"
    | "keyboard"
    | "virtual";

export type InteractionPressOrigin = { x: number; y: number } | "center";

export type InteractionEvent =
    | {
          type: "press";
          id: number;
          origin: InteractionPressOrigin;
          pointer: InteractionPointerKind;
      }
    | { type: "release"; id: number }
    | { type: "cancel"; id: number }
    | { type: "hoverEnter" }
    | { type: "hoverExit" }
    | { type: "focus"; visible: boolean }
    | { type: "blur" }
    | { type: "dragStart" }
    | { type: "dragStop" };

export interface InteractionSink {
    emit(interaction: InteractionEvent, origin?: unknown): void;
}

export interface InteractionController {
    press(
        pointer: InteractionPointerKind,
        origin?: InteractionPressOrigin,
        target?: unknown,
    ): number;
    release(id?: number, target?: unknown): void;
    cancel(id?: number, target?: unknown): void;
    hoverEnter(target?: unknown): void;
    hoverExit(target?: unknown): void;
    focus(visible: boolean, target?: unknown): void;
    blur(target?: unknown): void;
    dragStart(target?: unknown): void;
    dragStop(target?: unknown): void;
    reset(target?: unknown): void;
}

let nextInteractionPressId = 1;

export function withInteraction(
    getSink: () => InteractionSink | undefined,
): InteractionController {
    const activePresses = new Set<number>();
    let hovered = false;
    let focused = false;
    let dragged = false;

    const emit = (event: InteractionEvent, target?: unknown) => {
        getSink()?.emit(event, target);
    };

    return {
        press(pointer, origin = "center", target) {
            const id = nextInteractionPressId++;
            activePresses.add(id);
            emit({ type: "press", id, origin, pointer }, target);
            return id;
        },
        release(id, target) {
            if (id !== undefined) {
                if (!activePresses.delete(id)) return;
                emit({ type: "release", id }, target);
                return;
            }
            for (const pressId of [...activePresses]) {
                activePresses.delete(pressId);
                emit({ type: "release", id: pressId }, target);
            }
        },
        cancel(id, target) {
            if (id !== undefined) {
                if (!activePresses.delete(id)) return;
                emit({ type: "cancel", id }, target);
                return;
            }
            for (const pressId of [...activePresses]) {
                activePresses.delete(pressId);
                emit({ type: "cancel", id: pressId }, target);
            }
        },
        hoverEnter(target) {
            if (hovered) return;
            hovered = true;
            emit({ type: "hoverEnter" }, target);
        },
        hoverExit(target) {
            if (!hovered) return;
            hovered = false;
            emit({ type: "hoverExit" }, target);
        },
        focus(visible, target) {
            focused = true;
            emit({ type: "focus", visible }, target);
        },
        blur(target) {
            if (!focused) return;
            focused = false;
            emit({ type: "blur" }, target);
        },
        dragStart(target) {
            if (dragged) return;
            dragged = true;
            emit({ type: "dragStart" }, target);
        },
        dragStop(target) {
            if (!dragged) return;
            dragged = false;
            emit({ type: "dragStop" }, target);
        },
        reset(target) {
            for (const pressId of [...activePresses]) {
                activePresses.delete(pressId);
                emit({ type: "cancel", id: pressId }, target);
            }
            if (hovered) {
                hovered = false;
                emit({ type: "hoverExit" }, target);
            }
            if (focused) {
                focused = false;
                emit({ type: "blur" }, target);
            }
            if (dragged) {
                dragged = false;
                emit({ type: "dragStop" }, target);
            }
        },
    };
}

// ---------------------------------------------------------------------------
// withHighlight — collection highlight navigation
// ---------------------------------------------------------------------------

export interface HighlightOptions<T> {
    readonly collection: ListCollection<T>;
    readonly current: string | null;
    readonly loop?: boolean | undefined;
}

export function withHighlight<T>(options: HighlightOptions<T>) {
    const { collection, current, loop = false } = options;
    return {
        first(): string | null {
            return collection.firstValue;
        },
        last(): string | null {
            return collection.lastValue;
        },
        next(step = 1): string | null {
            if (current === null) return collection.firstValue;
            const next = collection.getNextValue(current, step, false);
            if (next !== null) return next;
            return loop ? collection.firstValue : current;
        },
        prev(step = 1): string | null {
            if (current === null) return collection.lastValue;
            const prev = collection.getPreviousValue(current, step, false);
            if (prev !== null) return prev;
            return loop ? collection.lastValue : current;
        },
    };
}

// ---------------------------------------------------------------------------
// withRovingFocus — orientation & RTL-aware keyboard navigation
// ---------------------------------------------------------------------------

export type RovingOrientation = "horizontal" | "vertical" | "both";
export type RovingDirection = "ltr" | "rtl";

export interface RovingFocusOptions<T> {
    readonly collection: ListCollection<T>;
    readonly current: string | null;
    readonly orientation?: RovingOrientation | undefined;
    readonly dir?: RovingDirection | undefined;
    readonly loop?: boolean | undefined;
}

export function withRovingFocus<T>(options: RovingFocusOptions<T>) {
    const {
        collection,
        current,
        orientation = "vertical",
        dir = "ltr",
        loop = true,
    } = options;
    const hl = withHighlight({ collection, current, loop });

    return {
        onKey(key: string): string | null {
            const allowH =
                orientation === "horizontal" || orientation === "both";
            const allowV = orientation === "vertical" || orientation === "both";

            switch (key) {
                case "ArrowDown":
                    return allowV ? hl.next() : null;
                case "ArrowUp":
                    return allowV ? hl.prev() : null;
                case "ArrowRight":
                    if (!allowH) return null;
                    return dir === "rtl" ? hl.prev() : hl.next();
                case "ArrowLeft":
                    if (!allowH) return null;
                    return dir === "rtl" ? hl.next() : hl.prev();
                case "Home":
                    return hl.first();
                case "End":
                    return hl.last();
                default:
                    return null;
            }
        },
    };
}

// ---------------------------------------------------------------------------
// withTypeahead — buffered character search with timer host
// ---------------------------------------------------------------------------

export interface TypeaheadController {
    push<T>(
        char: string,
        collection: ListCollection<T>,
        currentValue: string | null,
    ): string | null;
    clear(): void;
}

export function withTypeahead(options?: {
    readonly timer?: Timer | undefined;
    readonly timeoutMs?: number | undefined;
}): TypeaheadController {
    const timeoutMs = options?.timeoutMs ?? 350;
    let buffer = "";
    let cancelTimer: VoidFn | undefined;
    let lastTime = 0;

    const clear = () => {
        buffer = "";
        cancelTimer?.();
        cancelTimer = undefined;
    };

    return {
        push(char, collection, currentValue) {
            if (char.length !== 1) return null;
            const now = options?.timer?.now() ?? 0;
            if (!options?.timer) {
                // Without a timer host, keep buffer until explicitly cleared.
            } else if (now - lastTime > timeoutMs) {
                buffer = "";
            }
            lastTime = now;
            buffer += char;

            cancelTimer?.();
            if (options?.timer) {
                cancelTimer = options.timer.setTimeout(() => {
                    buffer = "";
                    cancelTimer = undefined;
                }, timeoutMs);
            }

            return collection.getByTypeahead(buffer, currentValue);
        },
        clear,
    };
}

// ---------------------------------------------------------------------------
// withDismissable — coordinate dismissLayer host
// ---------------------------------------------------------------------------

export function withDismissable(
    host: DismissLayer | undefined,
    options: DismissLayerOptions,
): VoidFn {
    if (!host) return () => {};
    return host.register(options);
}

// ---------------------------------------------------------------------------
// withPresence — coordinate presence exit lifecycle
// ---------------------------------------------------------------------------

export type PresenceState = "unmounted" | "mounted" | "exiting";

export function withPresence<P extends string = string>(
    host: Presence<P> | undefined,
    partOrTarget: PartTarget<P>,
    onExitComplete: VoidFn,
): VoidFn {
    if (!host) {
        onExitComplete();
        return () => {};
    }
    return host.waitForExit(partOrTarget, onExitComplete);
}
