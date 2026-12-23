// Pure-Node headless test harness and controllable fake host for @pureform/fsm-core.

import {
    createPartRegistry,
    createService,
    type Machine,
    type MachineProps,
    type MachineSchema,
    type VoidFn,
} from "@pureform/fsm-core";

import type {
    Clipboard,
    DismissLayerOptions,
    DismissLayer,
    Focus,
    FormControlOptions,
    FormControl,
    FsmHost,
    LiveAnnounce,
    Measure,
    PartTarget,
    PointerCapture,
    PositionOptions,
    Position,
    Presence,
    Rect,
    ScrollLock,
    Timer,
} from "./index";

export interface FakeHost extends FsmHost {
    readonly focus: Focus & {
        readonly focused: PartTarget[];
        readonly blurred: PartTarget[];
        readonly trapped: PartTarget[];
        active: PartTarget | null;
    };
    readonly dismissLayer: DismissLayer & {
        readonly layers: DismissLayerOptions[];
        triggerEscape(): void;
        triggerInteractOutside(): void;
    };
    readonly timer: Timer & {
        advanceBy(ms: number): void;
        flushAll(): void;
        readonly pendingCount: number;
    };
    readonly measure: Measure & {
        setRect(part: string, rect: Rect): void;
    };
    readonly position: Position & {
        readonly activeTrackers: PositionOptions[];
    };
    readonly pointerCapture: PointerCapture & {
        readonly captured: Array<{ target: unknown; pointerId: number }>;
    };
    readonly formControl: FormControl & {
        triggerReset(part?: string): void;
        setFieldsetDisabled(disabled: boolean, part?: string): void;
    };
    readonly clipboard: Clipboard & {
        lastWritten: string | null;
        shouldReject: Error | null;
    };
    readonly presence: Presence & {
        finishExit(): void;
        readonly pendingExits: number;
    };
    readonly liveAnnounce: LiveAnnounce & {
        readonly messages: Array<{
            message: string;
            politeness: "polite" | "assertive";
        }>;
    };
    readonly scrollLock: ScrollLock & {
        readonly lockedCount: number;
    };
}

export function createFakeHost(): FakeHost {
    // Focus
    const focused: PartTarget[] = [];
    const blurred: PartTarget[] = [];
    const trapEntries: Array<{ id: symbol; value: PartTarget }> = [];
    let activeFocus: PartTarget | null = null;

    // Dismiss layers
    const layerEntries: Array<{ id: symbol; value: DismissLayerOptions }> = [];

    // Timers
    let now = 0;
    let nextTimerId = 1;
    const timers = new Map<
        number,
        { runAt: number; callback: VoidFn; cancelled: boolean }
    >();

    // Measure
    const rects = new Map<string, Rect>();

    // Position
    const positionEntries: Array<{ id: symbol; value: PositionOptions }> = [];

    // Pointer capture
    const captured: Array<{ target: unknown; pointerId: number }> = [];

    // Form control
    const formTrackerEntries: Array<{
        id: symbol;
        value: FormControlOptions;
    }> = [];
    let globalFieldsetDisabled = false;
    const fieldsetDisabledByPart = new Map<string, boolean>();

    // Clipboard
    const clipboardState = {
        lastWritten: null as string | null,
        shouldReject: null as Error | null,
    };

    // Presence
    const exitEntries: Array<{ id: symbol; value: VoidFn }> = [];

    // Live announce
    const messages: Array<{
        message: string;
        politeness: "polite" | "assertive";
    }> = [];

    // Scroll lock
    let lockedCount = 0;

    const removeById = <T>(
        entries: Array<{ id: symbol; value: T }>,
        id: symbol,
    ) => {
        const idx = entries.findIndex((entry) => entry.id === id);
        if (idx !== -1) entries.splice(idx, 1);
    };

    return {
        focus: {
            focused,
            blurred,
            get trapped() {
                return trapEntries.map((entry) => entry.value);
            },
            get active() {
                return activeFocus;
            },
            set active(v: PartTarget | null) {
                activeFocus = v;
            },
            focus(target) {
                activeFocus = target;
                focused.push(target);
            },
            blur(target) {
                if (activeFocus === target) activeFocus = null;
                blurred.push(target);
            },
            isFocusWithin(target) {
                return activeFocus === target;
            },
            trap(target) {
                const id = Symbol();
                trapEntries.push({ id, value: target });
                return () => removeById(trapEntries, id);
            },
        },
        dismissLayer: {
            get layers() {
                return layerEntries.map((entry) => entry.value);
            },
            register(options) {
                const id = Symbol();
                layerEntries.push({ id, value: options });
                return () => removeById(layerEntries, id);
            },
            triggerEscape() {
                const top = layerEntries[layerEntries.length - 1]?.value;
                if (!top || top.closeOnEscape === false) return;
                top.onEscape?.();
                top.onDismiss?.();
            },
            triggerInteractOutside() {
                const top = layerEntries[layerEntries.length - 1]?.value;
                if (!top || top.closeOnInteractOutside === false) return;
                top.onInteractOutside?.();
                top.onDismiss?.();
            },
        },
        timer: {
            setTimeout(callback, delayMs) {
                const id = nextTimerId++;
                const entry = {
                    runAt: now + Math.max(0, delayMs),
                    callback,
                    cancelled: false,
                };
                timers.set(id, entry);
                return () => {
                    entry.cancelled = true;
                    timers.delete(id);
                };
            },
            requestFrame(callback) {
                return this.setTimeout(callback, 16);
            },
            now: () => now,
            advanceBy(ms) {
                const target = now + Math.max(0, ms);
                while (true) {
                    let earliestId: number | null = null;
                    let earliestTime = Infinity;
                    for (const [id, entry] of timers) {
                        if (
                            !entry.cancelled &&
                            entry.runAt <= target &&
                            entry.runAt < earliestTime
                        ) {
                            earliestTime = entry.runAt;
                            earliestId = id;
                        }
                    }
                    if (earliestId === null) break;
                    const entry = timers.get(earliestId)!;
                    timers.delete(earliestId);
                    now = entry.runAt;
                    entry.callback();
                }
                now = target;
            },
            flushAll() {
                let maxTime = now;
                for (const entry of timers.values()) {
                    if (!entry.cancelled && entry.runAt > maxTime) {
                        maxTime = entry.runAt;
                    }
                }
                this.advanceBy(maxTime - now);
            },
            get pendingCount() {
                return timers.size;
            },
        },
        measure: {
            setRect(part, rect) {
                rects.set(part, rect);
            },
            measure(partOrTarget) {
                if (typeof partOrTarget === "string") {
                    return rects.get(partOrTarget) ?? null;
                }
                return null;
            },
        },
        position: {
            get activeTrackers() {
                return positionEntries.map((entry) => entry.value);
            },
            track(options) {
                const id = Symbol();
                positionEntries.push({ id, value: options });
                options.onUpdate?.({
                    x: 0,
                    y: 0,
                    placement: options.placement ?? "bottom-start",
                });
                return () => removeById(positionEntries, id);
            },
        },
        pointerCapture: {
            captured,
            capture(target, pointerId) {
                const entry = { target, pointerId };
                captured.push(entry);
                return () => {
                    const idx = captured.indexOf(entry);
                    if (idx !== -1) captured.splice(idx, 1);
                };
            },
        },
        formControl: {
            track(options) {
                const id = Symbol();
                formTrackerEntries.push({ id, value: options });
                return () => removeById(formTrackerEntries, id);
            },
            isFieldsetDisabled(partOrTarget) {
                if (
                    typeof partOrTarget === "string" &&
                    fieldsetDisabledByPart.has(partOrTarget)
                ) {
                    return fieldsetDisabledByPart.get(partOrTarget)!;
                }
                return globalFieldsetDisabled;
            },
            triggerReset(part) {
                for (const { value: tracker } of [...formTrackerEntries]) {
                    if (!part || tracker.part === part) {
                        tracker.onReset?.();
                    }
                }
            },
            setFieldsetDisabled(disabled, part) {
                if (part !== undefined) {
                    fieldsetDisabledByPart.set(part, disabled);
                } else {
                    globalFieldsetDisabled = disabled;
                    fieldsetDisabledByPart.clear();
                }
                for (const { value: tracker } of [...formTrackerEntries]) {
                    if (!part || tracker.part === part) {
                        tracker.onFieldsetDisabledChange?.(disabled);
                    }
                }
            },
        },
        clipboard: {
            get lastWritten() {
                return clipboardState.lastWritten;
            },
            set lastWritten(v) {
                clipboardState.lastWritten = v;
            },
            get shouldReject() {
                return clipboardState.shouldReject;
            },
            set shouldReject(v) {
                clipboardState.shouldReject = v;
            },
            writeText(text) {
                if (clipboardState.shouldReject) {
                    return Promise.reject(clipboardState.shouldReject);
                }
                clipboardState.lastWritten = text;
                return Promise.resolve();
            },
        },
        presence: {
            waitForExit(_partOrTarget, onExitComplete) {
                const id = Symbol();
                exitEntries.push({ id, value: onExitComplete });
                return () => removeById(exitEntries, id);
            },
            finishExit() {
                const pending = exitEntries.splice(0, exitEntries.length);
                for (const { value: fn } of pending) fn();
            },
            get pendingExits() {
                return exitEntries.length;
            },
        },
        liveAnnounce: {
            messages,
            announce(message, politeness = "polite") {
                messages.push({ message, politeness });
            },
        },
        scrollLock: {
            lock() {
                lockedCount++;
                let released = false;
                return () => {
                    if (released) return;
                    released = true;
                    lockedCount = Math.max(0, lockedCount - 1);
                };
            },
            get lockedCount() {
                return lockedCount;
            },
        },
    };
}

/** Creates and starts a headless FSM service wired to controllable fake host. */
export function createTestMachine<T extends MachineSchema>(
    machine: Machine<T>,
    props: MachineProps<T> = {},
    customHost?: Partial<FakeHost>,
) {
    const host = Object.assign(createFakeHost(), customHost);
    const parts = createPartRegistry();
    const service = createService(machine, {
        props,
        host: host as unknown as Partial<
            T["host"] extends Record<string, unknown>
                ? T["host"]
                : Record<string, unknown>
        >,
        parts,
    });
    service.start();
    return { service, host, parts };
}
