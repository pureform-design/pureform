// Web connector for `@pureform/machines/tooltip`.
// Wires hover/focus triggers, Escape/scroll dismissal, floating positioning, and arrow placement.

import type {
    TooltipApi,
    TooltipPositioningOptions,
    TooltipService,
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
    readonly getTriggerProps: () => Record<string, unknown>;
    readonly getPositionerProps: () => Record<string, unknown>;
    readonly getContentProps: () => Record<string, unknown>;
    readonly getArrowProps: () => Record<string, unknown>;
    readonly getArrowTipProps: () => Record<string, unknown>;
}

interface TooltipController {
    service: TooltipService;
    triggerEl: HTMLElement | null;
    positionerEl: HTMLElement | null;
    contentEl: HTMLElement | null;
    arrowEl: HTMLElement | null;
    pointerDown: boolean;
    activeCleanup: (() => void) | null;
    positionCleanup: (() => void) | null;
    readonly setTriggerEl: (el: HTMLElement | null) => void;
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
            pos.strategy,
            pos.gutter ?? 8,
            pos.offset,
            pos.flip,
            pos.shift,
            pos.sameWidth,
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
                getAnchor: () => ctrl!.triggerEl,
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
                overflowPadding: pos.overflowPadding,
            },
        );
    };

    ctrl = {
        service,
        triggerEl: null,
        positionerEl: null,
        contentEl: null,
        arrowEl: null,
        pointerDown: false,
        activeCleanup: null,
        positionCleanup: null,
        setTriggerEl(el) {
            if (ctrl!.triggerEl === el) return;
            ctrl!.triggerEl = el;
            ctrl!.sync();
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

            if (!isOpen || !ctrl!.positionerEl || !ctrl!.triggerEl) {
                ctrl!.positionCleanup?.();
                ctrl!.positionCleanup = null;
                lastPositioningKey = null;
            } else {
                const nextKey = positioningKeyFor(svc);
                if (!ctrl!.positionCleanup || nextKey !== lastPositioningKey) {
                    startPositioning();
                }
            }

            if (!isActive || (!ctrl!.triggerEl && !ctrl!.contentEl)) {
                ctrl!.activeCleanup?.();
                ctrl!.activeCleanup = null;
                return;
            }

            if (ctrl!.activeCleanup) return;

            const doc =
                ctrl!.triggerEl?.ownerDocument ??
                ctrl!.contentEl?.ownerDocument ??
                (typeof document !== "undefined" ? document : null);
            if (!doc) return;

            const unregisterLayer = registerOverlayLayer(doc, {
                getContent: () => ctrl!.contentEl,
                getExcludeElements: () => [ctrl!.triggerEl],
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

    const triggerId = ids?.trigger ?? `tooltip:${id}:trigger`;
    const positionerId = ids?.positioner ?? `tooltip:${id}:positioner`;
    const contentId = ids?.content ?? `tooltip:${id}:content`;
    const arrowId = ids?.arrow ?? `tooltip:${id}:arrow`;

    const dataState = api.open ? "open" : "closed";
    const placement = api.currentPlacement;

    return {
        ...api,

        reposition(options) {
            ctrl.reposition(options);
        },

        getTriggerProps() {
            return {
                id: triggerId,
                "aria-describedby": api.open ? contentId : undefined,
                "data-state": dataState,
                "data-scope": "tooltip",
                "data-part": "trigger",
                onPointerMove(event: PointerEvent) {
                    if (event.pointerType === "touch") return;
                    if (service.prop("disabled")) return;
                    service.send({ type: "POINTER_ENTER" });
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
                    service.send({ type: "FOCUS" });
                    ctrl.sync();
                },
                onBlur() {
                    ctrl.pointerDown = false;
                    service.send({ type: "BLUR" });
                    ctrl.sync();
                },
                ref: ctrl.setTriggerEl,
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
