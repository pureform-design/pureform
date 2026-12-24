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
    exitCleanup: (() => void) | null;
    nodeCleanup: (() => void) | null;
    sync(service: PresenceService): void;
}

const trackers = new WeakMap<object, PresenceTracker>();

function getAnimationName(node: HTMLElement): string {
    const win = node.ownerDocument.defaultView;
    if (!win || typeof win.getComputedStyle !== "function") return "none";
    return win.getComputedStyle(node).animationName || "none";
}

function getComputedDisplay(node: HTMLElement): string {
    const win = node.ownerDocument.defaultView;
    if (!win || typeof win.getComputedStyle !== "function") return "";
    return win.getComputedStyle(node).display;
}

function splitAnimationNames(name: string): string[] {
    return name
        .split(",")
        .map((n) => n.trim())
        .filter((n) => n !== "" && n !== "none");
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

    const currentAnim = getAnimationName(node);
    const display = getComputedDisplay(node);
    const exitNames = splitAnimationNames(currentAnim);

    if (
        exitNames.length === 0 ||
        display === "none" ||
        currentAnim === tracker.prevAnimationName
    ) {
        service.send({ type: "UNMOUNT" });
        return;
    }

    const unmountAnimationName = currentAnim;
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
        if (
            !isExitingAnimation(event) ||
            getAnimationName(node) !== unmountAnimationName
        ) {
            return;
        }
        ended.add(event.animationName);
        if (exitNames.every((name) => ended.has(name))) {
            service.send({ type: "UNMOUNT" });
        }
    };

    const onCancel = (event: AnimationEvent) => {
        if (isExitingAnimation(event)) {
            service.send({ type: "UNMOUNT" });
        }
    };

    node.addEventListener("animationend", onEnd);
    node.addEventListener("animationcancel", onCancel);

    tracker.exitCleanup = () => {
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
        exitCleanup: null,
        nodeCleanup: null,
        sync(svc: PresenceService) {
            tracker!.service = svc;
            const nextState = svc.state.get();
            if (nextState === tracker!.lastState) return;
            tracker!.lastState = nextState;

            if (nextState === "unmountSuspended") {
                attachExitTracking(svc, tracker!);
            } else {
                tracker!.exitCleanup?.();
                tracker!.exitCleanup = null;
                if (nextState === "mounted" && tracker!.node) {
                    tracker!.prevAnimationName = getAnimationName(
                        tracker!.node,
                    );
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
            }
        },
    };
}
