// Web DOM connector for the pure @pureform/machines/collapsible state machine.

import { dataAttr } from "@pureform/fsm-web";
import * as collapsible from "@pureform/machines/collapsible";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

function toCssDimension(
    value: number | string | undefined,
): string | undefined {
    if (value === undefined) return undefined;
    return typeof value === "number" ? `${value}px` : value;
}

export interface CollapsibleWebApi extends collapsible.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getTriggerProps: () => Record<string, unknown>;
    readonly getIndicatorProps: () => Record<string, unknown>;
    readonly getContentProps: () => Record<string, unknown>;
}

interface CollapsibleDomController {
    service: collapsible.Service;
    contentEl: HTMLElement | null;
    stopExit: (() => void) | null;
    closingActive: boolean;
    exitToken: number;
    readonly setContentEl: (el: HTMLElement | null) => void;
    readonly measure: () => void;
    readonly syncExit: () => void;
}

const controllers = new WeakMap<object, CollapsibleDomController>();

function parseCssDurationsMs(value: string | undefined): number[] {
    if (!value) return [];
    return value.split(",").map((part) => {
        const trimmed = part.trim();
        if (trimmed.endsWith("ms")) {
            const parsed = Number.parseFloat(trimmed.slice(0, -2));
            return Number.isFinite(parsed) ? parsed : 0;
        }
        if (trimmed.endsWith("s")) {
            const parsed = Number.parseFloat(trimmed.slice(0, -1));
            return Number.isFinite(parsed) ? parsed * 1000 : 0;
        }
        const parsed = Number.parseFloat(trimmed);
        return Number.isFinite(parsed) ? parsed : 0;
    });
}

function getRunningAnimations(el: HTMLElement): Animation[] | null {
    if (typeof el.getAnimations === "function") {
        try {
            return el
                .getAnimations()
                .filter((anim) => anim.playState === "running");
        } catch {
            // Fall back to computed styles if getAnimations throws.
        }
    }
    return null;
}

interface FallbackAnimationInfo {
    readonly animationCounts: Map<string, number>;
    readonly maxDurationMs: number;
}

function detectFallbackAnimations(
    el: HTMLElement,
): FallbackAnimationInfo | null {
    if (typeof getComputedStyle !== "function") return null;
    try {
        const style = getComputedStyle(el);
        const animationCounts = new Map<string, number>();
        const names = (style.animationName ?? "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        const durations = parseCssDurationsMs(style.animationDuration);
        const delays = parseCssDurationsMs(style.animationDelay);
        const iterations = (style.animationIterationCount ?? "")
            .split(",")
            .map((s) => s.trim());

        let maxDurationMs = 0;
        for (let i = 0; i < names.length; i++) {
            const name = names[i]!;
            if (name === "none") continue;
            const duration = durations[i % Math.max(1, durations.length)] ?? 0;
            const delay = delays[i % Math.max(1, delays.length)] ?? 0;
            const iter = iterations[i % Math.max(1, iterations.length)] ?? "1";
            if (duration >= 0 && iter !== "infinite") {
                const count = Number.parseFloat(iter);
                const resolvedCount =
                    Number.isFinite(count) && count >= 0 ? count : 1;
                const total = delay + duration * resolvedCount;
                if (Number.isFinite(total) && total > 0) {
                    if (total > maxDurationMs) maxDurationMs = total;
                    animationCounts.set(
                        name,
                        (animationCounts.get(name) ?? 0) + 1,
                    );
                }
            }
        }

        // Without getAnimations(), we cannot know whether a configured CSS
        // transition actually triggered a property change, so do not stall
        // waiting on transitionend.
        if (animationCounts.size === 0) return null;
        return { animationCounts, maxDurationMs };
    } catch {
        return null;
    }
}

function getController(service: collapsible.Service): CollapsibleDomController {
    const key = service.refs as object;
    let ctrl = controllers.get(key);
    if (ctrl) {
        ctrl.service = service;
        return ctrl;
    }

    const cleanupExit = () => {
        if (!ctrl) return;
        ctrl.exitToken += 1;
        ctrl.closingActive = false;
        ctrl.stopExit?.();
        ctrl.stopExit = null;
    };

    const measure = () => {
        const el = ctrl?.contentEl;
        if (!el) return;
        const wasHidden = Boolean(el.hidden);
        const prevMaxHeight = el.style?.maxHeight;
        const prevMaxWidth = el.style?.maxWidth;
        const prevOverflow = el.style?.overflow;
        try {
            if (wasHidden) el.hidden = false;
            if (el.style) {
                if (prevMaxHeight) el.style.maxHeight = "";
                if (prevMaxWidth) el.style.maxWidth = "";
                if (prevOverflow) el.style.overflow = "";
            }
            const rect = el.getBoundingClientRect?.();
            const width = Math.max(el.scrollWidth ?? 0, rect?.width ?? 0);
            const height = Math.max(el.scrollHeight ?? 0, rect?.height ?? 0);
            ctrl!.service.send({ type: "SIZE.MEASURE", width, height });
        } finally {
            if (wasHidden) el.hidden = true;
            if (el.style) {
                if (prevMaxHeight !== undefined) {
                    el.style.maxHeight = prevMaxHeight;
                }
                if (prevMaxWidth !== undefined) {
                    el.style.maxWidth = prevMaxWidth;
                }
                if (prevOverflow !== undefined) {
                    el.style.overflow = prevOverflow;
                }
            }
        }
    };

    const completeExit = (token: number) => {
        if (!ctrl || ctrl.exitToken !== token) return;
        if (ctrl.service.state.get() !== "closing") {
            cleanupExit();
            return;
        }
        cleanupExit();
        ctrl.service.send({ type: "ANIMATION.END" });
    };

    const syncExit = () => {
        const svc = ctrl!.service;
        const state = svc.state.get();
        if (state !== "closing") {
            if (ctrl!.closingActive || ctrl!.stopExit) {
                cleanupExit();
            }
            return;
        }
        if (ctrl!.closingActive) return;

        ctrl!.closingActive = true;
        const token = ++ctrl!.exitToken;

        // Defer animation inspection until after the closing DOM props (e.g. data-state) commit.
        queueMicrotask(() => {
            if (!ctrl || ctrl.exitToken !== token) return;
            if (ctrl.service.state.get() !== "closing") {
                cleanupExit();
                return;
            }
            const el = ctrl.contentEl;
            if (!el) {
                completeExit(token);
                return;
            }

            const running = getRunningAnimations(el);
            if (running !== null) {
                if (running.length === 0) {
                    completeExit(token);
                    return;
                }
                const allHaveFinished = running.every(
                    (anim) => typeof anim.finished?.then === "function",
                );
                if (allHaveFinished) {
                    let remaining = running.length;
                    const onSettled = () => {
                        if (!ctrl || ctrl.exitToken !== token) return;
                        remaining -= 1;
                        if (remaining <= 0) {
                            completeExit(token);
                        }
                    };
                    for (const anim of running) {
                        void anim.finished.then(onSettled, onSettled);
                    }
                    return;
                }
            }

            const fallback =
                running === null ? detectFallbackAnimations(el) : null;
            if (running === null && !fallback) {
                completeExit(token);
                return;
            }

            const remainingAnimCounts = new Map(
                fallback?.animationCounts ?? [],
            );
            const handleAnimEvent = (event: Event) => {
                if (event.target !== el) return;
                if (remainingAnimCounts.size > 0) {
                    const animName =
                        "animationName" in event &&
                        typeof event.animationName === "string"
                            ? event.animationName
                            : null;
                    if (animName === null) {
                        return;
                    }
                    const count = remainingAnimCounts.get(animName);
                    if (!count) {
                        return;
                    }
                    if (count <= 1) {
                        remainingAnimCounts.delete(animName);
                    } else {
                        remainingAnimCounts.set(animName, count - 1);
                    }
                    if (remainingAnimCounts.size > 0) {
                        return;
                    }
                }
                const stillRunning = getRunningAnimations(el);
                if (stillRunning !== null && stillRunning.length > 0) {
                    return;
                }
                completeExit(token);
            };

            el.addEventListener("animationend", handleAnimEvent);
            el.addEventListener("animationcancel", handleAnimEvent);
            const fallbackTimer =
                fallback && fallback.maxDurationMs > 0
                    ? setTimeout(() => {
                          completeExit(token);
                      }, fallback.maxDurationMs + 50)
                    : null;
            ctrl.stopExit = () => {
                if (fallbackTimer !== null) clearTimeout(fallbackTimer);
                el.removeEventListener("animationend", handleAnimEvent);
                el.removeEventListener("animationcancel", handleAnimEvent);
            };
        });
    };

    ctrl = {
        service,
        contentEl: null,
        stopExit: null,
        closingActive: false,
        exitToken: 0,
        measure,
        syncExit,
        setContentEl(el) {
            if (ctrl!.contentEl === el) return;
            cleanupExit();
            ctrl!.contentEl = el;
            if (el) {
                measure();
                syncExit();
            }
        },
    };
    controllers.set(key, ctrl);
    return ctrl;
}

/** Connects a running collapsible FSM service to Web DOM attribute/event props. */
export function connectCollapsibleWeb(
    service: collapsible.Service,
    normalize: WebNormalizeProps = identityNormalize,
): CollapsibleWebApi {
    let api = collapsible.createApi(service);
    const ctrl = getController(service);
    if (
        api.open &&
        ctrl.contentEl &&
        api.size.height === 0 &&
        api.size.width === 0
    ) {
        ctrl.measure();
        api = collapsible.createApi(service);
    }
    ctrl.syncExit();

    const dataState = api.open ? "open" : "closed";
    const collapsedHeightCss = toCssDimension(api.collapsedHeight);
    const collapsedWidthCss = toCssDimension(api.collapsedWidth);
    const hasCollapsedSize =
        collapsedHeightCss !== undefined || collapsedWidthCss !== undefined;

    return {
        ...api,

        setOpen(open: boolean) {
            if (!open && ctrl.contentEl) ctrl.measure();
            api.setOpen(open);
            ctrl.syncExit();
        },

        measureSize(size?: collapsible.CollapsibleSize) {
            if (size) {
                api.measureSize(size);
            } else if (ctrl.contentEl) {
                ctrl.measure();
            } else {
                api.measureSize();
            }
        },

        getRootProps() {
            return normalize({
                id: api.ids.root,
                dir: api.dir,
                "data-scope": "collapsible",
                "data-part": "root",
                "data-state": dataState,
                "data-disabled": dataAttr(api.disabled),
            });
        },

        getTriggerProps() {
            return normalize({
                id: api.ids.trigger,
                type: "button",
                dir: api.dir,
                disabled: api.disabled,
                "aria-expanded": api.open,
                "aria-controls": api.ids.content,
                "data-scope": "collapsible",
                "data-part": "trigger",
                "data-state": dataState,
                "data-disabled": dataAttr(api.disabled),
                onClick() {
                    if (api.disabled) return;
                    if (ctrl.contentEl) ctrl.measure();
                    service.send({ type: "TOGGLE" });
                    ctrl.syncExit();
                },
            });
        },

        getIndicatorProps() {
            return normalize({
                dir: api.dir,
                "aria-hidden": true,
                "data-scope": "collapsible",
                "data-part": "indicator",
                "data-state": dataState,
                "data-disabled": dataAttr(api.disabled),
            });
        },

        getContentProps() {
            const style: Record<string, string | undefined> = {
                "--height":
                    api.size.height > 0 ? `${api.size.height}px` : undefined,
                "--width":
                    api.size.width > 0 ? `${api.size.width}px` : undefined,
                "--collapsed-height": collapsedHeightCss,
                "--collapsed-width": collapsedWidthCss,
            };
            if (!api.open && hasCollapsedSize) {
                style.overflow = "hidden";
                if (collapsedHeightCss !== undefined) {
                    style.maxHeight = collapsedHeightCss;
                }
                if (collapsedWidthCss !== undefined) {
                    style.maxWidth = collapsedWidthCss;
                }
            }
            return normalize({
                id: api.ids.content,
                dir: api.dir,
                hidden: !api.visible,
                "data-scope": "collapsible",
                "data-part": "content",
                "data-state": dataState,
                "data-disabled": dataAttr(api.disabled),
                "data-collapsible": dataAttr(api.collapsible),
                "data-track-tabbable": dataAttr(api.trackTabbableElements),
                style,
                ref: ctrl.setContentEl,
            });
        },
    };
}
