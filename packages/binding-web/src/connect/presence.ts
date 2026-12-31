// Web connector for `@pureform/machines/presence`.
// Keeps an overlay mounted while its exit animation runs, and lets it go at once when none does.
// Only the exit's own animations end it: an interrupted enter animation's late `animationcancel`
// will not prematurely unmount the leaving overlay.

import type { PresenceApi, PresenceService } from "@pureform/machines/presence";
import { connect as createPresenceApi } from "@pureform/machines/presence";

export interface PresenceWebApi extends PresenceApi {
    readonly setNode: (node: HTMLElement | null) => void;
}

interface PresenceTracker {
    service: PresenceService;
    node: HTMLElement | null;
    prevAnimationName: string;
    lastState: string;
    enterCleanup: (() => void) | null;
    exitCleanup: (() => void) | null;
    nodeCleanup: (() => void) | null;
    sync(service: PresenceService): void;
}

const trackers = new WeakMap<object, PresenceTracker>();

function getStyles(node: HTMLElement): CSSStyleDeclaration | null {
    const win = node.ownerDocument.defaultView;
    if (!win || typeof win.getComputedStyle !== "function") return null;
    return win.getComputedStyle(node);
}

function getAnimationName(node: HTMLElement): string {
    return getStyles(node)?.animationName || "none";
}

function isZeroDuration(duration: string | undefined): boolean {
    if (!duration) return false;
    const parts = duration
        .split(",")
        .map((d) => d.trim())
        .filter((d) => d !== "");
    if (parts.length === 0) return false;
    return parts.every((d) => parseFloat(d) === 0);
}

function splitAnimationNames(name: string): string[] {
    return name
        .split(",")
        .map((n) => n.trim())
        .filter((n) => n !== "" && n !== "none");
}

function hasRunningAnimation(node: HTMLElement, exitNames: string[]): boolean {
    // Assume running when the Web Animations API is unavailable (e.g. jsdom).
    if (typeof node.getAnimations !== "function") return true;
    return node.getAnimations().some((animation) => {
        const name = (animation as CSSAnimation).animationName;
        return (
            animation.playState === "running" &&
            (name == null || exitNames.includes(name))
        );
    });
}

function hasRunningCssAnimation(node: HTMLElement): boolean {
    if (typeof node.getAnimations !== "function") return false;
    return node
        .getAnimations()
        .some(
            (animation) =>
                "animationName" in animation &&
                animation.playState === "running",
        );
}

function dispatchExitComplete(node: HTMLElement | null): void {
    if (!node) return;
    const win = node.ownerDocument.defaultView;
    const CustomEventCtor = win?.CustomEvent ?? globalThis.CustomEvent;
    if (typeof CustomEventCtor !== "function") return;
    node.dispatchEvent(new CustomEventCtor("exitcomplete", { bubbles: false }));
}

function scheduleRaf(node: HTMLElement, fn: () => void): () => void {
    const win = node.ownerDocument.defaultView;
    if (win && typeof win.requestAnimationFrame === "function") {
        const frame = win.requestAnimationFrame(fn);
        return () => win.cancelAnimationFrame(frame);
    }
    const timer = setTimeout(fn, 0);
    return () => clearTimeout(timer);
}

function attachEnterTracking(
    service: PresenceService,
    tracker: PresenceTracker,
): void {
    tracker.enterCleanup?.();
    tracker.enterCleanup = null;

    if (!service.prop("onEnterComplete") || !service.context.get("initial")) {
        return;
    }

    const node = tracker.node;
    if (!node) return;

    let listenerCleanup: (() => void) | null = null;
    const cancelRaf = scheduleRaf(node, () => {
        if (!service.prop("present") || tracker.node !== node) return;
        const styles = getStyles(node);
        const animName = styles?.animationName || "none";
        const enterNames = splitAnimationNames(animName);

        if (
            enterNames.length === 0 ||
            styles?.display === "none" ||
            isZeroDuration(styles?.animationDuration) ||
            !hasRunningAnimation(node, enterNames)
        ) {
            service.send({ type: "ENTER.COMPLETE" });
            return;
        }

        const activeEnterNames = (() => {
            if (typeof node.getAnimations !== "function") return enterNames;
            const running = node
                .getAnimations()
                .filter((a) => a.playState === "running")
                .map((a) => (a as CSSAnimation).animationName)
                .filter((n): n is string => typeof n === "string");
            const matched = enterNames.filter((name) => running.includes(name));
            return matched.length > 0 ? matched : enterNames;
        })();

        const ended = new Set<string>();
        const onEnd = (event: AnimationEvent) => {
            const target = event.composedPath?.()[0] ?? event.target;
            if (target !== node || !service.prop("present")) return;
            if (!activeEnterNames.includes(event.animationName)) return;
            ended.add(event.animationName);
            if (activeEnterNames.every((name) => ended.has(name))) {
                listenerCleanup?.();
                listenerCleanup = null;
                service.send({ type: "ENTER.COMPLETE" });
            }
        };

        node.addEventListener("animationend", onEnd);
        listenerCleanup = () => {
            node.removeEventListener("animationend", onEnd);
        };
    });

    tracker.enterCleanup = () => {
        cancelRaf();
        listenerCleanup?.();
        listenerCleanup = null;
    };
}

function attachExitTracking(
    service: PresenceService,
    tracker: PresenceTracker,
): void {
    tracker.exitCleanup?.();
    tracker.exitCleanup = null;

    const node = tracker.node;
    if (!node) {
        service.send({ type: "UNMOUNT" });
        return;
    }

    let finished = false;
    let cancelRaf: (() => void) | null = null;

    const finishExit = () => {
        if (finished) return;
        finished = true;
        cancelRaf?.();
        cancelRaf = null;
        dispatchExitComplete(node);
        if (
            tracker.node !== node ||
            service.state.get() !== "unmountSuspended" ||
            service.prop("present")
        ) {
            return;
        }
        service.send({ type: "UNMOUNT" });
    };

    if (node.ownerDocument.visibilityState === "hidden") {
        finishExit();
        return;
    }

    const styles = getStyles(node);
    const currentAnim = styles?.animationName || "none";
    const display = styles?.display ?? "";
    const exitNames = splitAnimationNames(currentAnim);

    if (
        exitNames.length === 0 ||
        display === "none" ||
        isZeroDuration(styles?.animationDuration) ||
        currentAnim === tracker.prevAnimationName
    ) {
        finishExit();
        return;
    }

    const ended = new Set<string>();
    const prevFillMode = node.style.animationFillMode;
    node.style.animationFillMode = "forwards";

    const isTargetNode = (event: AnimationEvent) => {
        const target = event.composedPath?.()[0] ?? event.target;
        return target === node;
    };

    const isExitingAnimation = (event: AnimationEvent) =>
        isTargetNode(event) &&
        !service.prop("present") &&
        exitNames.includes(event.animationName);

    const onEnd = (event: AnimationEvent) => {
        if (!isExitingAnimation(event)) {
            return;
        }
        const currentNames = splitAnimationNames(getAnimationName(node));
        if (!currentNames.includes(event.animationName)) {
            return;
        }
        ended.add(event.animationName);
        if (
            exitNames.every((name) => ended.has(name)) ||
            currentNames.every((name) => ended.has(name))
        ) {
            finishExit();
        }
    };

    const onCancel = (event: AnimationEvent) => {
        if (!isExitingAnimation(event)) return;
        ended.add(event.animationName);
        if (
            exitNames.every((name) => ended.has(name)) ||
            !hasRunningCssAnimation(node)
        ) {
            finishExit();
        }
    };

    node.addEventListener("animationend", onEnd);
    node.addEventListener("animationcancel", onCancel);

    // On the next frame, confirm an exit animation is actually running (handles
    // missing @keyframes, reduced-motion overrides, or animations that never started).
    cancelRaf = scheduleRaf(node, () => {
        if (
            finished ||
            service.state.get() !== "unmountSuspended" ||
            service.prop("present") ||
            tracker.node !== node
        ) {
            return;
        }
        const nextStyles = getStyles(node);
        const nextAnim = nextStyles?.animationName || "none";
        const nextNames = splitAnimationNames(nextAnim);
        if (
            nextNames.length === 0 ||
            nextStyles?.display === "none" ||
            isZeroDuration(nextStyles?.animationDuration) ||
            !hasRunningAnimation(node, nextNames)
        ) {
            finishExit();
        }
    });

    tracker.exitCleanup = () => {
        cancelRaf?.();
        cancelRaf = null;
        node.removeEventListener("animationend", onEnd);
        node.removeEventListener("animationcancel", onCancel);
        queueMicrotask(() => {
            node.style.animationFillMode = prevFillMode;
        });
    };
}

function getTracker(service: PresenceService): PresenceTracker {
    let tracker = trackers.get(service.refs);
    if (tracker) {
        tracker.service = service;
        return tracker;
    }

    tracker = {
        service,
        node: null,
        prevAnimationName: "none",
        lastState: service.state.get(),
        enterCleanup: null,
        exitCleanup: null,
        nodeCleanup: null,
        sync(svc: PresenceService) {
            tracker!.service = svc;
            const nextState = svc.state.get();
            if (nextState === tracker!.lastState) return;
            tracker!.lastState = nextState;

            if (nextState === "unmountSuspended") {
                tracker!.enterCleanup?.();
                tracker!.enterCleanup = null;
                attachExitTracking(svc, tracker!);
            } else {
                tracker!.exitCleanup?.();
                tracker!.exitCleanup = null;
                if (nextState === "mounted") {
                    if (tracker!.node) {
                        tracker!.prevAnimationName = getAnimationName(
                            tracker!.node,
                        );
                        attachEnterTracking(svc, tracker!);
                    }
                } else {
                    tracker!.enterCleanup?.();
                    tracker!.enterCleanup = null;
                }
            }
        },
    };

    trackers.set(service.refs, tracker);
    return tracker;
}

export function connectPresenceWeb(service: PresenceService): PresenceWebApi {
    const tracker = getTracker(service);
    tracker.sync(service);
    const api = createPresenceApi(service);

    return {
        ...api,
        setNode(node: HTMLElement | null) {
            if (tracker.node === node) return;
            tracker.nodeCleanup?.();
            tracker.nodeCleanup = null;
            tracker.enterCleanup?.();
            tracker.enterCleanup = null;
            tracker.exitCleanup?.();
            tracker.exitCleanup = null;
            tracker.node = node;

            if (!node) return;
            tracker.prevAnimationName = getAnimationName(node);

            const onStart = (event: AnimationEvent) => {
                const target = event.composedPath?.()[0] ?? event.target;
                if (target === node && service.prop("present")) {
                    tracker.prevAnimationName = getAnimationName(node);
                }
            };

            node.addEventListener("animationstart", onStart);
            tracker.nodeCleanup = () => {
                node.removeEventListener("animationstart", onStart);
            };

            if (service.state.get() === "unmountSuspended") {
                attachExitTracking(service, tracker);
            } else if (service.state.get() === "mounted") {
                attachEnterTracking(service, tracker);
            }
        },
    };
}
