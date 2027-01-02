// Web connector for `@pureform/machines/tooltip`.
// Wires hover/focus triggers, Escape/scroll dismissal, floating positioning, and arrow placement.

import type {
    TooltipApi,
    TooltipPositioningOptions,
    TooltipService,
    TooltipTriggerProps,
} from "@pureform/machines/tooltip";
import { connect as createTooltipApi } from "@pureform/machines/tooltip";

import type { OverlayPlacement } from "./overlay-dom";
import {
    getArrowTipStyle,
    registerOverlayLayer,
    trackFloatingPosition,
} from "./overlay-dom";

export interface TooltipWebApi extends TooltipApi {
    readonly reposition: (options?: Partial<TooltipPositioningOptions>) => void;
    readonly getTriggerProps: (
        props?: TooltipTriggerProps,
    ) => Record<string, unknown>;
    readonly getPositionerProps: () => Record<string, unknown>;
    readonly getContentProps: () => Record<string, unknown>;
    readonly getArrowProps: () => Record<string, unknown>;
    readonly getArrowTipProps: () => Record<string, unknown>;
}

interface TooltipController {
    service: TooltipService;
    triggerEl: HTMLElement | null;
    triggerEls: Map<string, HTMLElement>;
    positionerEl: HTMLElement | null;
    contentEl: HTMLElement | null;
    arrowEl: HTMLElement | null;
    pointerDown: boolean;
    activeCleanup: (() => void) | null;
    positionCleanup: (() => void) | null;
    readonly setTriggerEl: (el: HTMLElement | null, value?: string) => void;
    readonly getActiveTriggerEl: () => HTMLElement | null;
    readonly setPositionerEl: (el: HTMLElement | null) => void;
    readonly setContentEl: (el: HTMLElement | null) => void;
    readonly setArrowEl: (el: HTMLElement | null) => void;
    sync(): void;
    reposition(overrides?: Partial<TooltipPositioningOptions>): void;
}

const controllers = new WeakMap<object, TooltipController>();

function getController(service: TooltipService): TooltipController {
    let ctrl = controllers.get(service.refs);
    if (ctrl) {
        ctrl.service = service;
        return ctrl;
    }

    const positioningKeyFor = (
        svc: TooltipService,
        overrides?: Partial<TooltipPositioningOptions>,
    ): string => {
        const pos = {
            ...svc.prop("positioning"),
            ...overrides,
        };
        return JSON.stringify([
            pos.placement ?? "top",
            svc.prop("dir"),
            svc.context.get("triggerValue"),
            pos.strategy,
            pos.gutter ?? 8,
            pos.offset,
            pos.flip,
            pos.shift,
            pos.sameWidth,
            pos.fitViewport,
            pos.overflowPadding,
        ]);
    };

    let lastPositioningKey: string | null = null;

    const startPositioning = (
        overrides?: Partial<TooltipPositioningOptions>,
    ) => {
        const svc = ctrl!.service;
        ctrl!.positionCleanup?.();
        ctrl!.positionCleanup = null;
        lastPositioningKey = null;
        const state = svc.state.get();
        if (state !== "open" && state !== "closing") return;
        const pos = {
            ...svc.prop("positioning"),
            ...overrides,
        };
        lastPositioningKey = positioningKeyFor(svc, overrides);
        ctrl!.positionCleanup = trackFloatingPosition(
            {
                getAnchor: () => ctrl!.getActiveTriggerEl(),
                getPositioner: () => ctrl!.positionerEl,
                getContent: () => ctrl!.contentEl,
                getArrow: () => ctrl!.arrowEl,
                onPlacementChange(placement: OverlayPlacement) {
                    ctrl!.service.send({
                        type: "POSITIONING.SET",
                        placement,
                    });
                },
            },
            {
                placement: pos.placement ?? "top",
                dir: svc.prop("dir"),
                strategy: pos.strategy,
                gutter: pos.gutter ?? 8,
                offset: pos.offset,
                flip: pos.flip,
                shift: pos.shift,
                sameWidth: pos.sameWidth,
                fitViewport: pos.fitViewport,
                overflowPadding: pos.overflowPadding,
            },
        );
    };

    ctrl = {
        service,
        triggerEl: null,
        triggerEls: new Map(),
        positionerEl: null,
        contentEl: null,
        arrowEl: null,
        pointerDown: false,
        activeCleanup: null,
        positionCleanup: null,
        setTriggerEl(el, value) {
            if (value !== undefined) {
                if (el) {
                    ctrl!.triggerEls.set(value, el);
                } else {
                    ctrl!.triggerEls.delete(value);
                }
                ctrl!.sync();
                return;
            }
            if (ctrl!.triggerEl === el) return;
            ctrl!.triggerEl = el;
            ctrl!.sync();
        },
        getActiveTriggerEl() {
            const tv = ctrl!.service.context.get("triggerValue");
            if (tv !== null) {
                const byValue = ctrl!.triggerEls.get(tv);
                if (byValue) return byValue;
            }
            return ctrl!.triggerEl;
        },
        setPositionerEl(el) {
            if (ctrl!.positionerEl === el) return;
            ctrl!.positionerEl = el;
            ctrl!.sync();
        },
        setContentEl(el) {
            if (ctrl!.contentEl === el) return;
            ctrl!.contentEl = el;
            ctrl!.sync();
        },
        setArrowEl(el) {
            if (ctrl!.arrowEl === el) return;
            ctrl!.arrowEl = el;
            const state = ctrl!.service.state.get();
            if (el && (state === "open" || state === "closing")) {
                ctrl!.reposition();
            }
        },
        reposition(overrides) {
            startPositioning(overrides);
        },
        sync() {
            const svc = ctrl!.service;
            const state = svc.state.get();
            const isOpen = state === "open" || state === "closing";
            const isActive = state === "opening" || isOpen;

            const activeTrigger = ctrl!.getActiveTriggerEl();
            if (!isOpen || !ctrl!.positionerEl || !activeTrigger) {
                ctrl!.positionCleanup?.();
                ctrl!.positionCleanup = null;
                lastPositioningKey = null;
            } else {
                const nextKey = positioningKeyFor(svc);
                if (!ctrl!.positionCleanup || nextKey !== lastPositioningKey) {
                    startPositioning();
                }
            }

            if (!isActive || (!activeTrigger && !ctrl!.contentEl)) {
                ctrl!.activeCleanup?.();
                ctrl!.activeCleanup = null;
                return;
            }

            if (ctrl!.activeCleanup) return;

            const doc =
                activeTrigger?.ownerDocument ??
                ctrl!.contentEl?.ownerDocument ??
                (typeof document !== "undefined" ? document : null);
            if (!doc) return;

            const unregisterLayer = registerOverlayLayer(doc, {
                getContent: () => ctrl!.contentEl,
                getExcludeElements: () => [
                    ctrl!.triggerEl,
                    ...ctrl!.triggerEls.values(),
                ],
                closeOnEscape: () => ctrl!.service.prop("closeOnEscape"),
                closeOnInteractOutside: () => false,
                onDismiss: () => {
                    ctrl!.service.send({ type: "ESCAPE" });
                    ctrl!.sync();
                },
            });

            const onScroll = () => {
                if (ctrl!.service.prop("closeOnScroll")) {
                    ctrl!.service.send({ type: "SCROLL" });
                    ctrl!.sync();
                }
            };

            doc.addEventListener("scroll", onScroll, {
                capture: true,
                passive: true,
            });

            ctrl!.activeCleanup = () => {
                unregisterLayer();
                doc.removeEventListener("scroll", onScroll, { capture: true });
            };
        },
    };

    controllers.set(service.refs, ctrl);
    return ctrl;
}

export function connectTooltipWeb(service: TooltipService): TooltipWebApi {
    const api = createTooltipApi(service);
    const ctrl = getController(service);
    ctrl.sync();
    const id = service.prop("id");
    const ids = service.prop("ids");

    const resolveTriggerId = (value?: string) => {
        if (typeof ids?.trigger === "function") {
            return ids.trigger(value ?? "");
        }
        if (value !== undefined) {
            return ids?.trigger
                ? `${ids.trigger}:${value}`
                : `tooltip:${id}:trigger:${value}`;
        }
        return ids?.trigger ?? `tooltip:${id}:trigger`;
    };
    const positionerId = ids?.positioner ?? `tooltip:${id}:positioner`;
    const contentId = ids?.content ?? `tooltip:${id}:content`;
    const arrowId = ids?.arrow ?? `tooltip:${id}:arrow`;

    const dataState = api.open ? "open" : "closed";
    const placement = api.currentPlacement;

    return {
        ...api,

        setTriggerValue(value: string | null) {
            api.setTriggerValue(value);
            ctrl.sync();
        },

        reposition(options) {
            ctrl.reposition(options);
        },

        getTriggerProps(props?: TooltipTriggerProps) {
            const value = props?.value;
            const current =
                value === undefined
                    ? api.open
                    : api.open && api.triggerValue === value;
            return {
                id: resolveTriggerId(value),
                "aria-describedby": current ? contentId : undefined,
                "data-state": current ? "open" : "closed",
                "data-current": current ? "" : undefined,
                "data-value": value,
                "data-scope": "tooltip",
                "data-part": "trigger",
                onPointerMove(event: PointerEvent) {
                    if (event.pointerType === "touch") return;
                    if (service.prop("disabled")) return;
                    service.send({ type: "POINTER_ENTER", value });
                    ctrl.sync();
                },
                onPointerLeave(event: PointerEvent) {
                    if (event.pointerType === "touch") return;
                    ctrl.pointerDown = false;
                    service.send({ type: "POINTER_LEAVE" });
                    ctrl.sync();
                },
                onPointerDown() {
                    ctrl.pointerDown = true;
                    service.send({ type: "POINTER_DOWN" });
                    ctrl.sync();
                },
                onPointerUp() {
                    ctrl.pointerDown = false;
                },
                onClick() {
                    service.send({ type: "CLICK" });
                    ctrl.sync();
                },
                onFocus() {
                    if (ctrl.pointerDown) return;
                    if (service.prop("disabled")) return;
                    service.send({ type: "FOCUS", value });
                    ctrl.sync();
                },
                onBlur() {
                    ctrl.pointerDown = false;
                    service.send({ type: "BLUR" });
                    ctrl.sync();
                },
                ref: (el: HTMLElement | null) => ctrl.setTriggerEl(el, value),
            };
        },

        getPositionerProps() {
            return {
                id: positionerId,
                hidden: !api.open,
                "data-state": dataState,
                "data-placement": placement,
                "data-scope": "tooltip",
                "data-part": "positioner",
                style: {
                    position:
                        service.prop("positioning").strategy ?? "absolute",
                    pointerEvents: service.prop("interactive")
                        ? undefined
                        : "none",
                },
                ref: ctrl.setPositionerEl,
            };
        },

        getContentProps() {
            return {
                id: contentId,
                role: "tooltip",
                "aria-label": service.prop("aria-label"),
                hidden: !api.open,
                "data-state": dataState,
                "data-placement": placement,
                "data-scope": "tooltip",
                "data-part": "content",
                onPointerEnter(event: PointerEvent) {
                    if (event.pointerType === "touch") return;
                    if (service.prop("interactive")) {
                        service.send({ type: "CONTENT.POINTER_ENTER" });
                    }
                },
                onPointerLeave(event: PointerEvent) {
                    if (event.pointerType === "touch") return;
                    if (service.prop("interactive")) {
                        service.send({ type: "CONTENT.POINTER_LEAVE" });
                    }
                },
                ref: ctrl.setContentEl,
            };
        },

        getArrowProps() {
            return {
                id: arrowId,
                "aria-hidden": true,
                "data-placement": placement,
                "data-scope": "tooltip",
                "data-part": "arrow",
                style: {
                    "--arrow-background": "currentColor",
                },
                ref: ctrl.setArrowEl,
            };
        },

        getArrowTipProps() {
            return {
                "data-scope": "tooltip",
                "data-part": "arrow-tip",
                style: getArrowTipStyle(),
            };
        },
    };
}
