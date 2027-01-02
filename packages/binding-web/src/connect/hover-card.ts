// Web connector for `@pureform/machines/hover-card`.
// Wires hover/focus triggers, interactive content focus/blur guards, dismissable overlay layer,
// floating positioning, and arrow placement.

import type {
    HoverCardApi,
    HoverCardPositioningOptions,
    HoverCardService,
    HoverCardTriggerProps,
} from "@pureform/machines/hover-card";
import { connect as createHoverCardApi } from "@pureform/machines/hover-card";

import type { OverlayPlacement } from "./overlay-dom";
import {
    attachPortalledTabProxy,
    getArrowTipStyle,
    isNodeInDismissableBranch,
    isTargetInPersistentElements,
    registerOverlayLayer,
    trackFloatingPosition,
} from "./overlay-dom";

export interface HoverCardWebApi extends HoverCardApi {
    readonly reposition: (
        options?: Partial<HoverCardPositioningOptions>,
    ) => void;
    readonly getTriggerProps: (
        props?: HoverCardTriggerProps,
    ) => Record<string, unknown>;
    readonly getPositionerProps: () => Record<string, unknown>;
    readonly getContentProps: () => Record<string, unknown>;
    readonly getArrowProps: () => Record<string, unknown>;
    readonly getArrowTipProps: () => Record<string, unknown>;
}

interface HoverCardController {
    service: HoverCardService;
    triggerEl: HTMLElement | null;
    triggerEls: Map<string, HTMLElement>;
    positionerEl: HTMLElement | null;
    contentEl: HTMLElement | null;
    arrowEl: HTMLElement | null;
    pointerDown: boolean;
    handledBlurTarget: Element | null;
    activeCleanup: (() => void) | null;
    tabProxyCleanup: (() => void) | null;
    positionCleanup: (() => void) | null;
    readonly setTriggerEl: (el: HTMLElement | null, value?: string) => void;
    readonly getActiveTriggerEl: () => HTMLElement | null;
    readonly setPositionerEl: (el: HTMLElement | null) => void;
    readonly setContentEl: (el: HTMLElement | null) => void;
    readonly setArrowEl: (el: HTMLElement | null) => void;
    readonly isInside: (target: EventTarget | null) => boolean;
    sync(): void;
    reposition(overrides?: Partial<HoverCardPositioningOptions>): void;
}

function dismissFromFocusExit(ctrl: HoverCardController): void {
    const svc = ctrl.service;
    if (!svc.prop("closeOnInteractOutside")) return;
    let prevented = false;
    const dismissEvent = {
        get defaultPrevented() {
            return prevented;
        },
        preventDefault() {
            prevented = true;
        },
    };
    svc.prop("onFocusOutside")?.(dismissEvent);
    if (prevented) return;
    svc.prop("onInteractOutside")?.(dismissEvent);
    if (prevented) return;
    svc.prop("onRequestDismiss")?.(dismissEvent);
    if (prevented) return;
    svc.send({ type: "BLUR" });
    ctrl.sync();
}

const controllers = new WeakMap<object, HoverCardController>();

function getController(service: HoverCardService): HoverCardController {
    let ctrl = controllers.get(service.refs);
    if (ctrl) {
        ctrl.service = service;
        return ctrl;
    }

    const positioningKeyFor = (
        svc: HoverCardService,
        overrides?: Partial<HoverCardPositioningOptions>,
    ): string => {
        const pos = {
            ...svc.prop("positioning"),
            ...overrides,
        };
        return JSON.stringify([
            pos.placement ?? "bottom",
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
    let positioningOverrides: Partial<HoverCardPositioningOptions> | undefined;

    const startPositioning = (
        overrides?: Partial<HoverCardPositioningOptions>,
    ) => {
        const svc = ctrl!.service;
        ctrl!.positionCleanup?.();
        ctrl!.positionCleanup = null;
        lastPositioningKey = null;
        const state = svc.state.get();
        if (state !== "open" && state !== "closing") return;
        const effective = overrides ?? positioningOverrides;
        const pos = {
            ...svc.prop("positioning"),
            ...effective,
        };
        lastPositioningKey = positioningKeyFor(svc, effective);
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
                placement: pos.placement ?? "bottom",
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
        handledBlurTarget: null,
        activeCleanup: null,
        tabProxyCleanup: null,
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
                startPositioning(positioningOverrides);
            }
        },
        isInside(target) {
            if (!(target instanceof Node)) return false;
            if (ctrl!.contentEl?.contains(target)) return true;
            if (ctrl!.triggerEl?.contains(target)) return true;
            for (const el of ctrl!.triggerEls.values()) {
                if (el.contains(target)) return true;
            }
            const doc =
                target.ownerDocument ??
                ctrl!.contentEl?.ownerDocument ??
                ctrl!.triggerEl?.ownerDocument ??
                null;
            if (doc) {
                if (isNodeInDismissableBranch(doc, target)) return true;
                if (
                    isTargetInPersistentElements(
                        doc,
                        target,
                        ctrl!.service.prop("persistentElements"),
                    )
                ) {
                    return true;
                }
            }
            return false;
        },
        reposition(overrides) {
            positioningOverrides = overrides;
            startPositioning(overrides);
        },
        sync() {
            const svc = ctrl!.service;
            const state = svc.state.get();
            const isOpen = state === "open" || state === "closing";
            const hasDismissLayer = state === "opening" || isOpen;

            const activeTrigger = ctrl!.getActiveTriggerEl();
            if (!isOpen || !ctrl!.positionerEl || !activeTrigger) {
                if (!isOpen) {
                    positioningOverrides = undefined;
                }
                ctrl!.positionCleanup?.();
                ctrl!.positionCleanup = null;
                lastPositioningKey = null;
            } else {
                const nextKey = positioningKeyFor(svc, positioningOverrides);
                if (!ctrl!.positionCleanup || nextKey !== lastPositioningKey) {
                    startPositioning(positioningOverrides);
                }
            }

            if (!hasDismissLayer || (!activeTrigger && !ctrl!.contentEl)) {
                ctrl!.tabProxyCleanup?.();
                ctrl!.tabProxyCleanup = null;
                ctrl!.activeCleanup?.();
                ctrl!.activeCleanup = null;
                return;
            }

            const doc =
                ctrl!.contentEl?.ownerDocument ??
                activeTrigger?.ownerDocument ??
                (typeof document !== "undefined" ? document : null);
            if (!doc) return;

            // Keep the portalled Tab proxy in sync even when detachment changes while open.
            const isDetached =
                !activeTrigger ||
                !ctrl!.contentEl ||
                !activeTrigger.parentElement?.contains(ctrl!.contentEl);
            if (isDetached && !ctrl!.tabProxyCleanup) {
                ctrl!.tabProxyCleanup = attachPortalledTabProxy(
                    doc,
                    () => ctrl!.getActiveTriggerEl(),
                    () => ctrl!.contentEl,
                    () => dismissFromFocusExit(ctrl!),
                    { focusContentFallback: false },
                );
            } else if (!isDetached && ctrl!.tabProxyCleanup) {
                ctrl!.tabProxyCleanup();
                ctrl!.tabProxyCleanup = null;
            }

            if (ctrl!.activeCleanup) return;

            const unregisterLayer = registerOverlayLayer(doc, {
                getContent: () => ctrl!.contentEl,
                getExcludeElements: () => [
                    ctrl!.triggerEl,
                    ctrl!.handledBlurTarget,
                    ...ctrl!.triggerEls.values(),
                ],
                getPersistentElements: () =>
                    ctrl!.service.prop("persistentElements"),
                closeOnEscape: () => ctrl!.service.prop("closeOnEscape"),
                closeOnInteractOutside: () =>
                    ctrl!.service.prop("closeOnInteractOutside"),
                get onEscapeKeyDown() {
                    return ctrl!.service.prop("onEscapeKeyDown");
                },
                onPointerDownOutside: (event) =>
                    ctrl!.service.prop("onPointerDownOutside")?.(event),
                onFocusOutside: (event) =>
                    ctrl!.service.prop("onFocusOutside")?.(event),
                onInteractOutside: (event) =>
                    ctrl!.service.prop("onInteractOutside")?.(event),
                onRequestDismiss: (event) =>
                    ctrl!.service.prop("onRequestDismiss")?.(event),
                onDismiss: (reason) => {
                    ctrl!.service.send({
                        type: reason === "escape" ? "ESCAPE" : "CLOSE",
                    });
                    ctrl!.sync();
                },
            });

            ctrl!.activeCleanup = () => {
                ctrl!.tabProxyCleanup?.();
                ctrl!.tabProxyCleanup = null;
                unregisterLayer();
            };
        },
    };

    controllers.set(service.refs, ctrl);
    return ctrl;
}

export function connectHoverCardWeb(
    service: HoverCardService,
): HoverCardWebApi {
    const api = createHoverCardApi(service);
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
                : `hover-card:${id}:trigger:${value}`;
        }
        return ids?.trigger ?? `hover-card:${id}:trigger`;
    };
    const positionerId = ids?.positioner ?? `hover-card:${id}:positioner`;
    const contentId = ids?.content ?? `hover-card:${id}:content`;
    const arrowId = ids?.arrow ?? `hover-card:${id}:arrow`;

    const dataState = api.open ? "open" : "closed";
    const placement = api.currentPlacement;

    return {
        ...api,

        reposition(options) {
            ctrl.reposition(options);
        },

        getTriggerProps(props?: HoverCardTriggerProps) {
            const value = props?.value;
            const current =
                value === undefined
                    ? api.open
                    : api.open && api.triggerValue === value;
            return {
                id: resolveTriggerId(value),
                "data-state": current ? "open" : "closed",
                "data-current": current ? "" : undefined,
                "data-value": value,
                "data-scope": "hover-card",
                "data-part": "trigger",
                onPointerEnter(event: PointerEvent) {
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
                },
                onPointerUp() {
                    ctrl.pointerDown = false;
                },
                onClick() {
                    if (
                        service.prop("closeOnClick") &&
                        service.state.get() !== "closed"
                    ) {
                        service.send({ type: "CLOSE" });
                        ctrl.sync();
                    }
                },
                onFocus() {
                    if (ctrl.pointerDown) return;
                    if (service.prop("disabled")) return;
                    service.send({ type: "FOCUS", value: value ?? null });
                    ctrl.sync();
                },
                onBlur(event: FocusEvent) {
                    ctrl.pointerDown = false;
                    const related = event?.relatedTarget ?? null;
                    if (ctrl.isInside(related)) return;
                    if (
                        typeof Element !== "undefined" &&
                        related instanceof Element
                    ) {
                        ctrl.handledBlurTarget = related;
                        queueMicrotask(() => {
                            if (ctrl.handledBlurTarget === related) {
                                ctrl.handledBlurTarget = null;
                            }
                        });
                    }
                    if (!service.prop("closeOnInteractOutside")) return;
                    let prevented = false;
                    const dismissEvent = {
                        get defaultPrevented() {
                            return prevented;
                        },
                        preventDefault() {
                            prevented = true;
                        },
                    };
                    service.prop("onFocusOutside")?.(dismissEvent);
                    if (prevented) return;
                    service.prop("onInteractOutside")?.(dismissEvent);
                    if (prevented) return;
                    service.prop("onRequestDismiss")?.(dismissEvent);
                    if (prevented) return;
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
                "data-scope": "hover-card",
                "data-part": "positioner",
                style: {
                    position:
                        service.prop("positioning").strategy ?? "absolute",
                },
                ref: ctrl.setPositionerEl,
            };
        },

        getContentProps() {
            return {
                id: contentId,
                tabIndex: -1,
                "aria-label": service.prop("aria-label"),
                hidden: !api.open,
                "data-state": dataState,
                "data-placement": placement,
                "data-scope": "hover-card",
                "data-part": "content",
                onPointerEnter(event: PointerEvent) {
                    if (event.pointerType === "touch") return;
                    service.send({ type: "CONTENT.POINTER_ENTER" });
                    ctrl.sync();
                },
                onPointerLeave(event: PointerEvent) {
                    if (event.pointerType === "touch") return;
                    service.send({ type: "CONTENT.POINTER_LEAVE" });
                    ctrl.sync();
                },
                onFocus() {
                    service.send({ type: "CONTENT.FOCUS" });
                    ctrl.sync();
                },
                onBlur(event: FocusEvent) {
                    const related = event?.relatedTarget ?? null;
                    if (ctrl.isInside(related)) return;
                    if (
                        typeof Element !== "undefined" &&
                        related instanceof Element
                    ) {
                        ctrl.handledBlurTarget = related;
                        queueMicrotask(() => {
                            if (ctrl.handledBlurTarget === related) {
                                ctrl.handledBlurTarget = null;
                            }
                        });
                    }
                    dismissFromFocusExit(ctrl);
                },
                ref: ctrl.setContentEl,
            };
        },

        getArrowProps() {
            return {
                id: arrowId,
                "aria-hidden": true,
                "data-placement": placement,
                "data-scope": "hover-card",
                "data-part": "arrow",
                style: {
                    "--arrow-background": "currentColor",
                },
                ref: ctrl.setArrowEl,
            };
        },

        getArrowTipProps() {
            return {
                id: ids?.arrowTip ?? `hover-card:${id}:arrow-tip`,
                "data-scope": "hover-card",
                "data-part": "arrow-tip",
                style: getArrowTipStyle(),
            };
        },
    };
}
