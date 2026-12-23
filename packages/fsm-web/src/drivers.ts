// Remaining browser port drivers and composite createWebPorts() factory.

import type {
    ClipboardPort,
    FsmPorts,
    LiveAnnouncePort,
    MeasurePort,
    PartRegistry,
    PointerCapturePort,
    PresencePort,
    ScrollLockPort,
    TimerPort,
} from "@pureform/fsm-core";

import { createWebDismissLayerPort } from "./dismiss-layer";
import { createWebFocusPort } from "./focus";
import { createWebFormControlPort } from "./form-control";
import { createWebPositionPort } from "./position";

export function createWebTimerPort(): TimerPort {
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

export function createWebMeasurePort(parts: PartRegistry): MeasurePort {
    const resolve = (partOrTarget: string | unknown): Element | null => {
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

export function createWebPointerCapturePort(
    parts: PartRegistry,
): PointerCapturePort {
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

export function createWebClipboardPort(): ClipboardPort {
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
export function createWebPresencePort(parts: PartRegistry): PresencePort {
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

export function createWebLiveAnnouncePort(): LiveAnnouncePort {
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

export function createWebScrollLockPort(): ScrollLockPort {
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

/** Creates the standard set of browser effect ports bound to a `PartRegistry`. */
export function createWebPorts(parts: PartRegistry): FsmPorts {
    return {
        focus: createWebFocusPort(parts),
        dismissLayer: createWebDismissLayerPort(parts),
        timer: createWebTimerPort(),
        measure: createWebMeasurePort(parts),
        position: createWebPositionPort(parts),
        pointerCapture: createWebPointerCapturePort(parts),
        formControl: createWebFormControlPort(parts),
        clipboard: createWebClipboardPort(),
        presence: createWebPresencePort(parts),
        liveAnnounce: createWebLiveAnnouncePort(),
        scrollLock: createWebScrollLockPort(),
    };
}
