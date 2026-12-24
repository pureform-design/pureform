// Web connector for `@pureform/machines/popover`.
// Wires floating positioning, arrow placement, LIFO dismiss layer, focus management, and optional modal isolation.

import type {
    PopoverApi,
    PopoverPositioningOptions,
    PopoverService,
} from "@pureform/machines/popover";
import { connect as createPopoverApi } from "@pureform/machines/popover";

import type { OverlayPlacement } from "./overlay-dom";
import {
    getArrowTipStyle,
    hideBackgroundElements,
    lockBodyScroll,
    manageOverlayFocus,
    registerOverlayLayer,
    trackFloatingPosition,
} from "./overlay-dom";

export interface PopoverCloseOptions {
    readonly restoreFocus?: boolean;
}

export interface PopoverWebApi extends PopoverApi {
    readonly setOpen: (open: boolean, options?: PopoverCloseOptions) => void;
    readonly reposition: (options?: Partial<PopoverPositioningOptions>) => void;
    readonly getAnchorProps: () => Record<string, unknown>;
    readonly getTriggerProps: () => Record<string, unknown>;
    readonly getIndicatorProps: () => Record<string, unknown>;
    readonly getPositionerProps: () => Record<string, unknown>;
    readonly getContentProps: () => Record<string, unknown>;
    readonly getArrowProps: () => Record<string, unknown>;
    readonly getArrowTipProps: () => Record<string, unknown>;
    readonly getTitleProps: () => Record<string, unknown>;
    readonly getDescriptionProps: () => Record<string, unknown>;
    readonly getCloseTriggerProps: () => Record<string, unknown>;
}

interface PopoverController {
    service: PopoverService;
    anchorEl: HTMLElement | null;
    triggerEl: HTMLElement | null;
    positionerEl: HTMLElement | null;
    contentEl: HTMLElement | null;
    arrowEl: HTMLElement | null;
    titleEl: HTMLElement | null;
    descriptionEl: HTMLElement | null;
    skipRestoreFocusOnce: boolean;
    activeCleanup: (() => void) | null;
    positionCleanup: (() => void) | null;
    connectRetryScheduled: boolean;
    readonly setAnchorEl: (el: HTMLElement | null) => void;
    readonly setTriggerEl: (el: HTMLElement | null) => void;
    readonly setPositionerEl: (el: HTMLElement | null) => void;
    readonly setContentEl: (el: HTMLElement | null) => void;
    readonly setArrowEl: (el: HTMLElement | null) => void;
    readonly setTitleEl: (el: HTMLElement | null) => void;
    readonly setDescriptionEl: (el: HTMLElement | null) => void;
    sync(): void;
    reposition(overrides?: Partial<PopoverPositioningOptions>): void;
}

const controllers = new WeakMap<object, PopoverController>();

function syncAriaRefs(service: PopoverService, ctrl: PopoverController): void {
    const content = ctrl.contentEl;
    if (!content || service.state.get() !== "open") return;
    const id = service.prop("id");
    const ids = service.prop("ids");
    const titleId = ids?.title ?? `popover:${id}:title`;
    const descriptionId = ids?.description ?? `popover:${id}:description`;
    const doc = content.ownerDocument;

    if (ctrl.titleEl || doc.getElementById(titleId)) {
        content.setAttribute("aria-labelledby", titleId);
    } else {
        content.removeAttribute("aria-labelledby");
    }

    if (ctrl.descriptionEl || doc.getElementById(descriptionId)) {
        content.setAttribute("aria-describedby", descriptionId);
    } else {
        content.removeAttribute("aria-describedby");
    }
}

function getController(service: PopoverService): PopoverController {
    let ctrl = controllers.get(service.refs);
    if (ctrl) {
        ctrl.service = service;
        return ctrl;
    }

    const positioningKeyFor = (
        svc: PopoverService,
        overrides?: Partial<PopoverPositioningOptions>,
    ): string => {
        const pos = {
            ...svc.prop("positioning"),
            ...overrides,
        };
        return JSON.stringify([
            pos.placement ?? "bottom-start",
            svc.prop("dir"),
            pos.strategy,
            pos.gutter,
            pos.offset,
            pos.flip,
            pos.shift,
            pos.sameWidth,
            pos.overflowPadding,
        ]);
    };

    let lastPositioningKey: string | null = null;

    const startPositioning = (
        overrides?: Partial<PopoverPositioningOptions>,
    ) => {
        const svc = ctrl!.service;
        ctrl!.positionCleanup?.();
        ctrl!.positionCleanup = null;
        lastPositioningKey = null;
        if (svc.state.get() !== "open") return;
        const pos = {
            ...svc.prop("positioning"),
            ...overrides,
        };
        lastPositioningKey = positioningKeyFor(svc, overrides);
        ctrl!.positionCleanup = trackFloatingPosition(
            {
                getAnchor: () => ctrl!.anchorEl ?? ctrl!.triggerEl,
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
                placement: pos.placement ?? "bottom-start",
                dir: svc.prop("dir"),
                strategy: pos.strategy,
                gutter: pos.gutter,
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
        anchorEl: null,
        triggerEl: null,
        positionerEl: null,
        contentEl: null,
        arrowEl: null,
        titleEl: null,
        descriptionEl: null,
        skipRestoreFocusOnce: false,
        activeCleanup: null,
        positionCleanup: null,
        connectRetryScheduled: false,
        setAnchorEl(el) {
            if (ctrl!.anchorEl === el) return;
            ctrl!.anchorEl = el;
            ctrl!.sync();
        },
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
            if (el && ctrl!.service.state.get() === "open") ctrl!.reposition();
        },
        setTitleEl(el) {
            if (ctrl!.titleEl === el) return;
            ctrl!.titleEl = el;
            syncAriaRefs(ctrl!.service, ctrl!);
        },
        setDescriptionEl(el) {
            if (ctrl!.descriptionEl === el) return;
            ctrl!.descriptionEl = el;
            syncAriaRefs(ctrl!.service, ctrl!);
        },
        reposition(overrides) {
            startPositioning(overrides);
        },
        sync() {
            const svc = ctrl!.service;
            const isOpen = svc.state.get() === "open";
            const content = ctrl!.contentEl;

            syncAriaRefs(svc, ctrl!);

            if (!isOpen || !content) {
                ctrl!.positionCleanup?.();
                ctrl!.positionCleanup = null;
                ctrl!.activeCleanup?.();
                ctrl!.activeCleanup = null;
                return;
            }

            if (!content.isConnected) {
                ctrl!.positionCleanup?.();
                ctrl!.positionCleanup = null;
                ctrl!.activeCleanup?.();
                ctrl!.activeCleanup = null;
                if (!ctrl!.connectRetryScheduled) {
                    ctrl!.connectRetryScheduled = true;
                    queueMicrotask(() => {
                        ctrl!.connectRetryScheduled = false;
                        if (ctrl!.contentEl?.isConnected) {
                            ctrl!.sync();
                        }
                    });
                }
                return;
            }

            if (ctrl!.positionerEl) {
                const nextKey = positioningKeyFor(svc);
                if (!ctrl!.positionCleanup || nextKey !== lastPositioningKey) {
                    startPositioning();
                }
            }

            if (ctrl!.activeCleanup) return;

            const doc = content.ownerDocument;
            const cleanups: (() => void)[] = [];

            cleanups.push(
                registerOverlayLayer(doc, {
                    getContent: () => ctrl!.contentEl,
                    getExcludeElements: () => [ctrl!.triggerEl, ctrl!.anchorEl],
                    closeOnEscape: () => ctrl!.service.prop("closeOnEscape"),
                    closeOnInteractOutside: () =>
                        ctrl!.service.prop("closeOnInteractOutside"),
                    blockOutsidePointer: () => ctrl!.service.prop("modal"),
                    onEscapeKeyDown: (event) =>
                        ctrl!.service.prop("onEscapeKeyDown")?.(event),
                    onInteractOutside: (event) =>
                        ctrl!.service.prop("onInteractOutside")?.(event),
                    onDismiss: () => {
                        ctrl!.service.send({ type: "CLOSE" });
                        ctrl!.sync();
                    },
                }),
            );

            const modal = svc.prop("modal");
            if (modal) {
                cleanups.push(lockBodyScroll(doc));
                const container = ctrl!.positionerEl ?? content;
                cleanups.push(hideBackgroundElements(container));
            }

            cleanups.push(
                manageOverlayFocus(content, {
                    trap: modal,
                    autoFocus: svc.prop("autoFocus"),
                    initialFocusEl: svc.prop("initialFocusEl"),
                    finalFocusEl: svc.prop("finalFocusEl"),
                    shouldRestoreFocus: () => {
                        if (ctrl!.skipRestoreFocusOnce) {
                            ctrl!.skipRestoreFocusOnce = false;
                            return false;
                        }
                        if (ctrl!.service.context.get("skipRestoreFocus")) {
                            return false;
                        }
                        return ctrl!.service.prop("restoreFocus");
                    },
                    fallbackRestoreEl: () => ctrl!.triggerEl,
                }),
            );

            ctrl!.activeCleanup = () => {
                for (let i = cleanups.length - 1; i >= 0; i--) {
                    cleanups[i]!();
                }
            };
        },
    };

    controllers.set(service.refs, ctrl);
    return ctrl;
}

export function connectPopoverWeb(service: PopoverService): PopoverWebApi {
    const api = createPopoverApi(service);
    const ctrl = getController(service);
    ctrl.sync();
    const id = service.prop("id");
    const ids = service.prop("ids");

    const anchorId = ids?.anchor ?? `popover:${id}:anchor`;
    const triggerId = ids?.trigger ?? `popover:${id}:trigger`;
    const positionerId = ids?.positioner ?? `popover:${id}:positioner`;
    const contentId = ids?.content ?? `popover:${id}:content`;
    const titleId = ids?.title ?? `popover:${id}:title`;
    const descriptionId = ids?.description ?? `popover:${id}:description`;
    const closeTriggerId = ids?.closeTrigger ?? `popover:${id}:close`;
    const arrowId = ids?.arrow ?? `popover:${id}:arrow`;

    const dataState = api.open ? "open" : "closed";
    const placement = api.currentPlacement;
    const modal = service.prop("modal");

    return {
        ...api,

        setOpen(nextOpen: boolean, options?: PopoverCloseOptions) {
            if (nextOpen) {
                ctrl.skipRestoreFocusOnce = false;
            } else if (
                options?.restoreFocus === false &&
                service.state.hasTag("open")
            ) {
                ctrl.skipRestoreFocusOnce = true;
            }
            api.setOpen(nextOpen);
            ctrl.sync();
        },

        close(options?: PopoverCloseOptions) {
            if (
                options?.restoreFocus === false &&
                service.state.hasTag("open")
            ) {
                ctrl.skipRestoreFocusOnce = true;
            }
            api.close(options);
            ctrl.sync();
        },

        reposition(options) {
            ctrl.reposition(options);
        },

        getAnchorProps() {
            return {
                id: anchorId,
                "data-scope": "popover",
                "data-part": "anchor",
                ref: ctrl.setAnchorEl,
            };
        },

        getTriggerProps() {
            return {
                id: triggerId,
                type: "button",
                "aria-haspopup": "dialog",
                "aria-expanded": api.open ? "true" : "false",
                "aria-controls": contentId,
                "data-state": dataState,
                "data-placement": placement,
                "data-scope": "popover",
                "data-part": "trigger",
                onClick() {
                    service.send({ type: "TOGGLE" });
                    ctrl.sync();
                },
                ref: ctrl.setTriggerEl,
            };
        },

        getIndicatorProps() {
            return {
                "data-state": dataState,
                "data-scope": "popover",
                "data-part": "indicator",
            };
        },

        getPositionerProps() {
            return {
                id: positionerId,
                hidden: !api.open,
                "data-state": dataState,
                "data-placement": placement,
                "data-scope": "popover",
                "data-part": "positioner",
                style: {
                    position:
                        service.prop("positioning").strategy ?? "absolute",
                },
                ref: ctrl.setPositionerEl,
            };
        },

        getContentProps() {
            const hasTitle =
                !api.open || !ctrl.contentEl || Boolean(ctrl.titleEl);
            const hasDescription =
                !api.open || !ctrl.contentEl || Boolean(ctrl.descriptionEl);
            return {
                id: contentId,
                role: "dialog",
                tabIndex: -1,
                "aria-modal": modal ? "true" : undefined,
                "aria-labelledby": hasTitle ? titleId : undefined,
                "aria-describedby": hasDescription ? descriptionId : undefined,
                hidden: !api.open,
                "data-state": dataState,
                "data-placement": placement,
                "data-scope": "popover",
                "data-part": "content",
                ref: ctrl.setContentEl,
            };
        },

        getArrowProps() {
            return {
                id: arrowId,
                "aria-hidden": true,
                "data-placement": placement,
                "data-scope": "popover",
                "data-part": "arrow",
                style: {
                    "--arrow-background": "currentColor",
                },
                ref: ctrl.setArrowEl,
            };
        },

        getArrowTipProps() {
            return {
                "data-scope": "popover",
                "data-part": "arrow-tip",
                style: getArrowTipStyle(),
            };
        },

        getTitleProps() {
            return {
                id: titleId,
                "data-scope": "popover",
                "data-part": "title",
                ref: ctrl.setTitleEl,
            };
        },

        getDescriptionProps() {
            return {
                id: descriptionId,
                "data-scope": "popover",
                "data-part": "description",
                ref: ctrl.setDescriptionEl,
            };
        },

        getCloseTriggerProps() {
            return {
                id: closeTriggerId,
                type: "button",
                "data-scope": "popover",
                "data-part": "close-trigger",
                onClick() {
                    service.send({ type: "CLOSE" });
                    ctrl.sync();
                },
            };
        },
    };
}
