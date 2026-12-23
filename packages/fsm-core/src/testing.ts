// Pure-Node headless test harness and controllable fake ports for @pureform/fsm-core.

import { createPartRegistry } from "./ports";
import type {
    ClipboardPort,
    DismissLayerOptions,
    DismissLayerPort,
    FocusPort,
    FormControlOptions,
    FormControlPort,
    FsmPorts,
    LiveAnnouncePort,
    MeasurePort,
    PointerCapturePort,
    PositionOptions,
    PositionPort,
    PresencePort,
    Rect,
    ScrollLockPort,
    TimerPort,
} from "./ports";
import { createService } from "./runtime";
import type { Machine, MachineProps, MachineSchema, VoidFn } from "./types";

export interface FakePorts extends FsmPorts {
    readonly focus: FocusPort & {
        readonly focused: unknown[];
        readonly blurred: unknown[];
        readonly trapped: unknown[];
        active: unknown | null;
    };
    readonly dismissLayer: DismissLayerPort & {
        readonly layers: DismissLayerOptions[];
        triggerEscape(): void;
        triggerInteractOutside(): void;
    };
    readonly timer: TimerPort & {
        advanceBy(ms: number): void;
        flushAll(): void;
        readonly pendingCount: number;
    };
    readonly measure: MeasurePort & {
        setRect(part: string, rect: Rect): void;
    };
    readonly position: PositionPort & {
        readonly activeTrackers: PositionOptions[];
    };
    readonly pointerCapture: PointerCapturePort & {
        readonly captured: Array<{ target: unknown; pointerId: number }>;
    };
    readonly formControl: FormControlPort & {
        triggerReset(part?: string): void;
        setFieldsetDisabled(disabled: boolean, part?: string): void;
    };
    readonly clipboard: ClipboardPort & {
        lastWritten: string | null;
        shouldReject: Error | null;
    };
    readonly presence: PresencePort & {
        finishExit(): void;
        readonly pendingExits: number;
    };
    readonly liveAnnounce: LiveAnnouncePort & {
        readonly messages: Array<{
            message: string;
            politeness: "polite" | "assertive";
        }>;
    };
    readonly scrollLock: ScrollLockPort & {
        readonly lockedCount: number;
    };
}

export function createFakePorts(): FakePorts {
    // Focus
    const focused: unknown[] = [];
    const blurred: unknown[] = [];
    const trapped: unknown[] = [];
    let activeFocus: unknown | null = null;

    // Dismiss layers
    const layers: DismissLayerOptions[] = [];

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
    const activeTrackers: PositionOptions[] = [];

    // Pointer capture
    const captured: Array<{ target: unknown; pointerId: number }> = [];

    // Form control
    const formTrackers: FormControlOptions[] = [];
    let fieldsetDisabled = false;

    // Clipboard
    const clipboardState = {
        lastWritten: null as string | null,
        shouldReject: null as Error | null,
    };

    // Presence
    const exitCallbacks: VoidFn[] = [];

    // Live announce
    const messages: Array<{
        message: string;
        politeness: "polite" | "assertive";
    }> = [];

    // Scroll lock
    let lockedCount = 0;

    return {
        focus: {
            focused,
            blurred,
            trapped,
            get active() {
                return activeFocus;
            },
            set active(v: unknown | null) {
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
                trapped.push(target);
                return () => {
                    const idx = trapped.indexOf(target);
                    if (idx !== -1) trapped.splice(idx, 1);
                };
            },
        },
        dismissLayer: {
            layers,
            register(options) {
                layers.push(options);
                return () => {
                    const idx = layers.indexOf(options);
                    if (idx !== -1) layers.splice(idx, 1);
                };
            },
            triggerEscape() {
                const top = layers[layers.length - 1];
                if (!top || top.closeOnEscape === false) return;
                top.onEscape?.();
                top.onDismiss?.();
            },
            triggerInteractOutside() {
                const top = layers[layers.length - 1];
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
            activeTrackers,
            track(options) {
                activeTrackers.push(options);
                options.onUpdate?.({
                    x: 0,
                    y: 0,
                    placement: options.placement ?? "bottom-start",
                });
                return () => {
                    const idx = activeTrackers.indexOf(options);
                    if (idx !== -1) activeTrackers.splice(idx, 1);
                };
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
                formTrackers.push(options);
                return () => {
                    const idx = formTrackers.indexOf(options);
                    if (idx !== -1) formTrackers.splice(idx, 1);
                };
            },
            isFieldsetDisabled: () => fieldsetDisabled,
            triggerReset(part) {
                for (const tracker of [...formTrackers]) {
                    if (!part || tracker.part === part) {
                        tracker.onReset?.();
                    }
                }
            },
            setFieldsetDisabled(disabled, part) {
                fieldsetDisabled = disabled;
                for (const tracker of [...formTrackers]) {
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
                exitCallbacks.push(onExitComplete);
                return () => {
                    const idx = exitCallbacks.indexOf(onExitComplete);
                    if (idx !== -1) exitCallbacks.splice(idx, 1);
                };
            },
            finishExit() {
                const pending = exitCallbacks.splice(0, exitCallbacks.length);
                for (const fn of pending) fn();
            },
            get pendingExits() {
                return exitCallbacks.length;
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

/** Creates and starts a headless FSM service wired to controllable fake ports. */
export function createTestMachine<T extends MachineSchema>(
    machine: Machine<T>,
    props: MachineProps<T> = {},
    customPorts?: Partial<FakePorts>,
) {
    const ports = Object.assign(createFakePorts(), customPorts);
    const parts = createPartRegistry();
    const service = createService(machine, {
        props,
        ports: ports as unknown as Partial<
            T["ports"] extends Record<string, unknown>
                ? T["ports"]
                : Record<string, unknown>
        >,
        parts,
    });
    service.start();
    return { service, ports, parts };
}
