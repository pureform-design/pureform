// Remaining browser host drivers and composite createWebHost() factory.

import type { PartRegistry } from "@pureform/fsm-core";
import type {
    Clipboard,
    FsmHost,
    LiveAnnounce,
    Measure,
    PartTarget,
    PointerCapture,
    Presence,
    ScrollLock,
    Timer,
} from "@pureform/fsm-host";

import { createWebDismissLayer } from "./dismiss-layer";
import { createWebFocus } from "./focus";
import { createWebFormControl } from "./form-control";
import { createWebPosition } from "./position";

export function createWebTimer(): Timer {
    return {
        setTimeout(callback, delayMs) {
            const id = globalThis.setTimeout(callback, delayMs);
            return () => globalThis.clearTimeout(id);
        },
        setInterval(callback, intervalMs) {
            const id = globalThis.setInterval(callback, intervalMs);
            return () => globalThis.clearInterval(id);
        },
        requestFrame(callback) {
            if (typeof requestAnimationFrame === "function") {
                const id = requestAnimationFrame(() => callback());
                return () => cancelAnimationFrame(id);
            }
            const id = globalThis.setTimeout(callback, 16);
            return () => globalThis.clearTimeout(id);
        },
        now: () =>
            typeof performance !== "undefined" ? performance.now() : Date.now(),
    };
}

export function createWebMeasure(parts: PartRegistry): Measure {
    const resolve = (partOrTarget: PartTarget): Element | null => {
        const target =
            typeof partOrTarget === "string"
                ? parts.get(partOrTarget)
                : partOrTarget;
        return target instanceof Element ? target : null;
    };

    return {
        measure(partOrTarget) {
            const el = resolve(partOrTarget);
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { x: r.x, y: r.y, width: r.width, height: r.height };
        },
        observeResize(partOrTarget, callback) {
            const el = resolve(partOrTarget);
            if (!el || typeof ResizeObserver === "undefined") return () => {};
            const observer = new ResizeObserver(() => {
                const r = el.getBoundingClientRect();
                callback({ x: r.x, y: r.y, width: r.width, height: r.height });
            });
            observer.observe(el);
            return () => observer.disconnect();
        },
    };
}

export function createWebPointerCapture(parts: PartRegistry): PointerCapture {
    return {
        capture(partOrTarget, pointerId) {
            const target =
                typeof partOrTarget === "string"
                    ? parts.get(partOrTarget)
                    : partOrTarget;
            if (!(target instanceof Element) || !target.setPointerCapture) {
                return () => {};
            }
            try {
                target.setPointerCapture(pointerId);
            } catch {
                return () => {};
            }
            return () => {
                try {
                    if (target.hasPointerCapture?.(pointerId)) {
                        target.releasePointerCapture(pointerId);
                    }
                } catch {
                    // Element already detached or pointer released.
                }
            };
        },
        trackGlobalRelease(onRelease, onCancel, target) {
            const ownerDoc =
                target &&
                typeof target === "object" &&
                "ownerDocument" in target
                    ? (target as { ownerDocument?: Document | null })
                          .ownerDocument
                    : null;
            const win =
                ownerDoc?.defaultView ??
                (typeof window !== "undefined" ? window : null);
            if (!win) return () => {};
            win.addEventListener("pointerup", onRelease, true);
            win.addEventListener("pointercancel", onCancel, true);
            return () => {
                win.removeEventListener("pointerup", onRelease, true);
                win.removeEventListener("pointercancel", onCancel, true);
            };
        },
    };
}

export function createWebClipboard(): Clipboard {
    return {
        async writeText(text) {
            if (
                typeof navigator !== "undefined" &&
                navigator.clipboard?.writeText
            ) {
                await navigator.clipboard.writeText(text);
                return;
            }
            if (typeof document !== "undefined") {
                const textarea = document.createElement("textarea");
                textarea.value = text;
                textarea.style.position = "fixed";
                textarea.style.opacity = "0";
                document.body.appendChild(textarea);
                textarea.select();
                try {
                    const ok = document.execCommand("copy");
                    if (!ok) throw new Error("Clipboard copy command failed");
                } finally {
                    textarea.remove();
                }
                return;
            }
            throw new Error("Clipboard API is unavailable");
        },
    };
}

function isFiniteRunningAnimation(animation: Animation): boolean {
    if (animation.playState !== "running") return false;
    const timing = animation.effect?.getComputedTiming?.();
    if (timing && timing.iterations === Infinity) return false;
    return true;
}

const EXIT_ANIMATION_NAME_RE = /exit|out|close|leave|hide/i;

function isNamedExitAnimation(animation: Animation): boolean {
    if (
        typeof animation.id === "string" &&
        EXIT_ANIMATION_NAME_RE.test(animation.id)
    ) {
        return true;
    }
    const name = (animation as { animationName?: unknown }).animationName;
    return typeof name === "string" && EXIT_ANIMATION_NAME_RE.test(name);
}

export interface WebPresenceOptions {
    /** Optional framework commit hook; when provided, `waitForExit` waits for
     *  the next framework DOM commit before inspecting exit animations. */
    readonly afterCommit?: ((callback: () => void) => () => void) | undefined;
}

/** Tracks exit animations strictly without being fooled by an enter `animationcancel`,
 *  pre-existing finite decoration animations, or infinite animations, deferring the
 *  no-animation check past framework commit. */
export function createWebPresence(
    parts: PartRegistry,
    options?: WebPresenceOptions,
): Presence {
    return {
        waitForExit(partOrTarget, onExitComplete) {
            const target =
                typeof partOrTarget === "string"
                    ? parts.get(partOrTarget)
                    : partOrTarget;
            if (!(target instanceof HTMLElement)) {
                onExitComplete();
                return () => {};
            }

            const preExisting = new Set<Animation>(
                typeof target.getAnimations === "function"
                    ? target.getAnimations()
                    : [],
            );
            const initialStateAttr = target.getAttribute("data-state");

            let cancelled = false;
            let rafId: number | null = null;
            let unsubCommit: (() => void) | null = null;
            let observer: MutationObserver | null = null;
            let observerTimerId: ReturnType<
                typeof globalThis.setTimeout
            > | null = null;

            const stopObserver = () => {
                observer?.disconnect();
                observer = null;
                if (observerTimerId !== null) {
                    globalThis.clearTimeout(observerTimerId);
                    observerTimerId = null;
                }
            };

            const check = (allowWaitForCommit: boolean) => {
                rafId = null;
                if (cancelled) return;
                const current =
                    typeof target.getAnimations === "function"
                        ? target
                              .getAnimations()
                              .filter(isFiniteRunningAnimation)
                        : [];

                // Prefer newly started exit-named animations so neither pre-existing
                // nor simultaneously started finite decorations delay completion.
                const started = current.filter((a) => !preExisting.has(a));
                const namedStarted = started.filter(isNamedExitAnimation);
                const exitAnimations =
                    namedStarted.length > 0
                        ? namedStarted
                        : started.length > 0
                          ? started
                          : current.filter(isNamedExitAnimation);

                if (exitAnimations.length > 0) {
                    stopObserver();
                    Promise.allSettled(
                        exitAnimations.map((a) => a.finished),
                    ).then(() => {
                        if (!cancelled) onExitComplete();
                    });
                    return;
                }

                // If the host element tracks `data-state` and it has not mutated yet,
                // wait for the framework to commit the closing state before completing.
                if (
                    allowWaitForCommit &&
                    initialStateAttr !== null &&
                    target.getAttribute("data-state") === initialStateAttr &&
                    typeof MutationObserver !== "undefined"
                ) {
                    observer = new MutationObserver(() => {
                        if (
                            target.getAttribute("data-state") !==
                            initialStateAttr
                        ) {
                            stopObserver();
                            check(false);
                        }
                    });
                    observer.observe(target, {
                        attributes: true,
                        attributeFilter: ["data-state"],
                    });
                    // Bound the wait so a no-animation exit whose `data-state` never
                    // changes cannot hang indefinitely.
                    observerTimerId = globalThis.setTimeout(() => {
                        stopObserver();
                        check(false);
                    }, 50);
                    return;
                }

                stopObserver();
                onExitComplete();
            };

            const win = target.ownerDocument?.defaultView ?? globalThis;
            if (options?.afterCommit) {
                unsubCommit = options.afterCommit(() => {
                    unsubCommit = null;
                    check(false);
                });
            } else if (typeof win.requestAnimationFrame === "function") {
                rafId = win.requestAnimationFrame(() => check(true));
            } else {
                check(true);
            }

            return () => {
                cancelled = true;
                unsubCommit?.();
                unsubCommit = null;
                stopObserver();
                if (
                    rafId !== null &&
                    typeof win.cancelAnimationFrame === "function"
                ) {
                    win.cancelAnimationFrame(rafId);
                }
            };
        },
    };
}

const liveRegions = new WeakMap<
    Document,
    Partial<Record<"polite" | "assertive", HTMLElement>>
>();

function getLiveRegion(
    doc: Document,
    politeness: "polite" | "assertive",
): HTMLElement {
    let byPoliteness = liveRegions.get(doc);
    if (!byPoliteness) {
        byPoliteness = {};
        liveRegions.set(doc, byPoliteness);
    }
    let region = byPoliteness[politeness];
    if (region && region.isConnected) return region;

    region = doc.createElement("div");
    region.setAttribute("aria-live", politeness);
    region.setAttribute("aria-atomic", "true");
    region.style.position = "fixed";
    region.style.width = "1px";
    region.style.height = "1px";
    region.style.overflow = "hidden";
    region.style.clip = "rect(0 0 0 0)";
    doc.body.appendChild(region);
    byPoliteness[politeness] = region;
    return region;
}

export function createWebLiveAnnounce(): LiveAnnounce {
    return {
        announce(message, politeness = "polite") {
            if (typeof document === "undefined" || !document.body) return;
            const region = getLiveRegion(document, politeness);
            region.textContent = "";
            const update = () => {
                region.textContent = message;
            };
            if (typeof requestAnimationFrame === "function") {
                requestAnimationFrame(update);
            } else {
                update();
            }
        },
    };
}

let activeScrollLocks = 0;
let savedOverflow = "";

export function createWebScrollLock(): ScrollLock {
    return {
        lock() {
            if (typeof document === "undefined") return () => {};
            if (activeScrollLocks === 0) {
                savedOverflow = document.documentElement.style.overflow;
                document.documentElement.style.overflow = "hidden";
            }
            activeScrollLocks++;
            let released = false;
            return () => {
                if (released) return;
                released = true;
                activeScrollLocks = Math.max(0, activeScrollLocks - 1);
                if (activeScrollLocks === 0) {
                    document.documentElement.style.overflow = savedOverflow;
                }
            };
        },
    };
}

/** Creates the standard set of browser effect host bound to a `PartRegistry`. */
export function createWebHost(
    parts: PartRegistry,
    options?: WebPresenceOptions,
): FsmHost {
    return {
        focus: createWebFocus(parts),
        dismissLayer: createWebDismissLayer(parts),
        timer: createWebTimer(),
        measure: createWebMeasure(parts),
        position: createWebPosition(parts),
        pointerCapture: createWebPointerCapture(parts),
        formControl: createWebFormControl(parts),
        clipboard: createWebClipboard(),
        presence: createWebPresence(parts, options),
        liveAnnounce: createWebLiveAnnounce(),
        scrollLock: createWebScrollLock(),
    };
}
