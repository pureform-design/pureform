// Web connector for `@pureform/machines/dialog`.
// Wires DOM events, LIFO dismiss layer, focus trap, scroll lock, and background aria-hidden.

import type { DialogApi, DialogService } from "@pureform/machines/dialog";
import { connect as createDialogApi } from "@pureform/machines/dialog";

import {
    hideBackgroundElements,
    lockBodyScroll,
    manageOverlayFocus,
    registerOverlayLayer,
} from "./overlay-dom";

export interface DialogWebApi extends DialogApi {
    readonly getTriggerProps: () => Record<string, unknown>;
    readonly getBackdropProps: () => Record<string, unknown>;
    readonly getPositionerProps: () => Record<string, unknown>;
    readonly getContentProps: () => Record<string, unknown>;
    readonly getTitleProps: () => Record<string, unknown>;
    readonly getDescriptionProps: () => Record<string, unknown>;
    readonly getCloseTriggerProps: () => Record<string, unknown>;
}

interface DialogController {
    service: DialogService;
    triggerEl: HTMLElement | null;
    contentEl: HTMLElement | null;
    titleEl: HTMLElement | null;
    descriptionEl: HTMLElement | null;
    activeCleanup: (() => void) | null;
    connectRetryScheduled: boolean;
    readonly setTriggerEl: (el: HTMLElement | null) => void;
    readonly setContentEl: (el: HTMLElement | null) => void;
    readonly setTitleEl: (el: HTMLElement | null) => void;
    readonly setDescriptionEl: (el: HTMLElement | null) => void;
    sync(): void;
}

const controllers = new WeakMap<object, DialogController>();

function syncAriaRefs(service: DialogService, ctrl: DialogController): void {
    const content = ctrl.contentEl;
    if (!content || service.state.get() !== "open") return;
    const id = service.prop("id");
    const ids = service.prop("ids");
    const titleId = ids?.title ?? `dialog:${id}:title`;
    const descriptionId = ids?.description ?? `dialog:${id}:description`;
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

function getController(service: DialogService): DialogController {
    let ctrl = controllers.get(service.refs);
    if (ctrl) {
        ctrl.service = service;
        return ctrl;
    }

    ctrl = {
        service,
        triggerEl: null,
        contentEl: null,
        titleEl: null,
        descriptionEl: null,
        activeCleanup: null,
        connectRetryScheduled: false,
        setTriggerEl(el) {
            ctrl!.triggerEl = el;
        },
        setContentEl(el) {
            if (ctrl!.contentEl === el) return;
            ctrl!.contentEl = el;
            ctrl!.sync();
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
        sync() {
            const svc = ctrl!.service;
            const isOpen = svc.state.get() === "open";
            const content = ctrl!.contentEl;

            syncAriaRefs(svc, ctrl!);

            if (!isOpen || !content) {
                ctrl!.activeCleanup?.();
                ctrl!.activeCleanup = null;
                return;
            }

            if (!content.isConnected) {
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

            if (ctrl!.activeCleanup) return;

            const doc = content.ownerDocument;
            const cleanups: (() => void)[] = [];

            cleanups.push(
                registerOverlayLayer(doc, {
                    getContent: () => ctrl!.contentEl,
                    getExcludeElements: () => [ctrl!.triggerEl],
                    closeOnEscape: () => ctrl!.service.prop("closeOnEscape"),
                    closeOnInteractOutside: () =>
                        ctrl!.service.prop("closeOnInteractOutside"),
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
            if (modal && svc.prop("preventScroll")) {
                cleanups.push(lockBodyScroll(doc));
            }

            if (modal) {
                const container = content.parentElement ?? content;
                cleanups.push(hideBackgroundElements(container));
            }

            cleanups.push(
                manageOverlayFocus(content, {
                    trap: modal && svc.prop("trapFocus"),
                    autoFocus: true,
                    initialFocusEl: svc.prop("initialFocusEl"),
                    finalFocusEl: svc.prop("finalFocusEl"),
                    shouldRestoreFocus: () =>
                        ctrl!.service.prop("restoreFocus"),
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

export function connectDialogWeb(service: DialogService): DialogWebApi {
    const api = createDialogApi(service);
    const ctrl = getController(service);
    ctrl.sync();
    const id = service.prop("id");
    const ids = service.prop("ids");

    const triggerId = ids?.trigger ?? `dialog:${id}:trigger`;
    const backdropId = ids?.backdrop ?? `dialog:${id}:backdrop`;
    const positionerId = ids?.positioner ?? `dialog:${id}:positioner`;
    const contentId = ids?.content ?? `dialog:${id}:content`;
    const titleId = ids?.title ?? `dialog:${id}:title`;
    const descriptionId = ids?.description ?? `dialog:${id}:description`;
    const closeTriggerId = ids?.closeTrigger ?? `dialog:${id}:close`;

    const dataState = api.open ? "open" : "closed";
    const modal = service.prop("modal");
    const role = service.prop("role");

    return {
        ...api,

        getTriggerProps() {
            return {
                id: triggerId,
                type: "button",
                "aria-haspopup": "dialog",
                "aria-expanded": api.open ? "true" : "false",
                "aria-controls": contentId,
                "data-state": dataState,
                "data-scope": "dialog",
                "data-part": "trigger",
                onClick() {
                    service.send({ type: "TOGGLE" });
                    ctrl.sync();
                },
                ref: ctrl.setTriggerEl,
            };
        },

        getBackdropProps() {
            return {
                id: backdropId,
                hidden: !api.open,
                "data-state": dataState,
                "data-scope": "dialog",
                "data-part": "backdrop",
            };
        },

        getPositionerProps() {
            return {
                id: positionerId,
                "data-state": dataState,
                "data-scope": "dialog",
                "data-part": "positioner",
                style: api.open ? undefined : { pointerEvents: "none" },
            };
        },

        getContentProps() {
            const hasTitle =
                !api.open || !ctrl.contentEl || Boolean(ctrl.titleEl);
            const hasDescription =
                !api.open || !ctrl.contentEl || Boolean(ctrl.descriptionEl);
            return {
                id: contentId,
                role,
                tabIndex: -1,
                "aria-label": service.prop("aria-label"),
                "aria-modal": modal ? "true" : undefined,
                "aria-labelledby": hasTitle ? titleId : undefined,
                "aria-describedby": hasDescription ? descriptionId : undefined,
                hidden: !api.open,
                "data-state": dataState,
                "data-scope": "dialog",
                "data-part": "content",
                ref: ctrl.setContentEl,
            };
        },

        getTitleProps() {
            return {
                id: titleId,
                "data-scope": "dialog",
                "data-part": "title",
                ref: ctrl.setTitleEl,
            };
        },

        getDescriptionProps() {
            return {
                id: descriptionId,
                "data-scope": "dialog",
                "data-part": "description",
                ref: ctrl.setDescriptionEl,
            };
        },

        getCloseTriggerProps() {
            return {
                id: closeTriggerId,
                type: "button",
                "data-scope": "dialog",
                "data-part": "close-trigger",
                onClick() {
                    service.send({ type: "CLOSE" });
                    ctrl.sync();
                },
            };
        },
    };
}
