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
        trackGlobalRelease(onRelease, onCancel) {
            if (typeof window === "undefined") return () => {};
            window.addEventListener("pointerup", onRelease);
            window.addEventListener("pointercancel", onCancel);
            return () => {
                window.removeEventListener("pointerup", onRelease);
                window.removeEventListener("pointercancel", onCancel);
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

/** Tracks exit animations strictly without being fooled by an enter `animationcancel`. */
export function createWebPresence(parts: PartRegistry): Presence {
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

            const animations =
                typeof target.getAnimations === "function"
                    ? target
                          .getAnimations()
                          .filter((a) => a.playState === "running")
                    : [];

            if (animations.length === 0) {
                onExitComplete();
                return () => {};
            }

            let cancelled = false;
            Promise.allSettled(animations.map((a) => a.finished)).then(() => {
                if (!cancelled) onExitComplete();
            });

            return () => {
                cancelled = true;
            };
        },
    };
}

export function createWebLiveAnnounce(): LiveAnnounce {
    return {
        announce(message, politeness = "polite") {
            if (typeof document === "undefined") return;
            const region = document.createElement("div");
            region.setAttribute("aria-live", politeness);
            region.setAttribute("aria-atomic", "true");
            region.style.position = "fixed";
            region.style.width = "1px";
            region.style.height = "1px";
            region.style.overflow = "hidden";
            region.style.clip = "rect(0 0 0 0)";
            region.textContent = message;
            document.body.appendChild(region);
            globalThis.setTimeout(() => region.remove(), 1000);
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
export function createWebHost(parts: PartRegistry): FsmHost {
    return {
        focus: createWebFocus(parts),
        dismissLayer: createWebDismissLayer(parts),
        timer: createWebTimer(),
        measure: createWebMeasure(parts),
        position: createWebPosition(parts),
        pointerCapture: createWebPointerCapture(parts),
        formControl: createWebFormControl(parts),
        clipboard: createWebClipboard(),
        presence: createWebPresence(parts),
        liveAnnounce: createWebLiveAnnounce(),
        scrollLock: createWebScrollLock(),
    };
}
