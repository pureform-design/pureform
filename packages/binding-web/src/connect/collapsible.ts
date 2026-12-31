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
    readonly setContentEl: (el: HTMLElement | null) => void;
    readonly measure: () => void;
    readonly syncExit: () => void;
}

const controllers = new WeakMap<object, CollapsibleDomController>();

function hasRunningAnimation(el: HTMLElement): boolean {
    if (typeof el.getAnimations === "function") {
        try {
            if (
                el.getAnimations().some((anim) => anim.playState === "running")
            ) {
                return true;
            }
        } catch {
            // Ignore getAnimations errors in jsdom/SSR.
        }
    }
    if (typeof getComputedStyle === "function") {
        try {
            const style = getComputedStyle(el);
            const animName = style.animationName;
            if (animName && animName !== "none") {
                return true;
            }
        } catch {
            // Ignore getComputedStyle errors.
        }
    }
    return false;
}

function getController(service: collapsible.Service): CollapsibleDomController {
    const key = service.refs as object;
    let ctrl = controllers.get(key);
    if (ctrl) {
        ctrl.service = service;
        return ctrl;
    }

    const cleanupExit = () => {
        ctrl?.stopExit?.();
        if (ctrl) ctrl.stopExit = null;
    };

    const measure = () => {
        const el = ctrl?.contentEl;
        if (!el) return;
        const rect = el.getBoundingClientRect?.();
        const width = Math.max(el.scrollWidth ?? 0, rect?.width ?? 0);
        const height = Math.max(el.scrollHeight ?? 0, rect?.height ?? 0);
        ctrl!.service.send({ type: "SIZE.MEASURE", width, height });
    };

    const syncExit = () => {
        const svc = ctrl!.service;
        const state = svc.state.get();
        if (state !== "closing") {
            cleanupExit();
            return;
        }
        const el = ctrl!.contentEl;
        if (!el || !hasRunningAnimation(el)) {
            cleanupExit();
            queueMicrotask(() => {
                if (ctrl!.service.state.get() === "closing") {
                    ctrl!.service.send({ type: "ANIMATION.END" });
                }
            });
            return;
        }
        if (ctrl!.stopExit) return;
        const onEnd = () => {
            cleanupExit();
            ctrl!.service.send({ type: "ANIMATION.END" });
        };
        el.addEventListener("animationend", onEnd, { once: true });
        el.addEventListener("animationcancel", onEnd, { once: true });
        ctrl!.stopExit = () => {
            el.removeEventListener("animationend", onEnd);
            el.removeEventListener("animationcancel", onEnd);
        };
    };

    ctrl = {
        service,
        contentEl: null,
        stopExit: null,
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
    const api = collapsible.createApi(service);
    const ctrl = getController(service);
    ctrl.syncExit();

    const dataState = api.open ? "open" : "closed";
    const collapsedHeightCss = toCssDimension(api.collapsedHeight);
    const collapsedWidthCss = toCssDimension(api.collapsedWidth);
    const hasCollapsedSize =
        collapsedHeightCss !== undefined || collapsedWidthCss !== undefined;

    return {
        ...api,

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
