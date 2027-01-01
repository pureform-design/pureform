// Web connector for `@pureform/machines/dialog`.
// Wires DOM events, LIFO dismiss layer, focus trap, scroll lock, and background aria-hidden.

import type {
    DialogApi,
    DialogService,
    DialogTriggerProps,
} from "@pureform/machines/dialog";
import { connect as createDialogApi } from "@pureform/machines/dialog";

import {
    hideBackgroundElements,
    lockBodyScroll,
    manageOverlayFocus,
    registerOverlayLayer,
} from "./overlay-dom";

export interface DialogWebApi extends DialogApi {
    readonly getTriggerProps: (
        props?: DialogTriggerProps,
    ) => Record<string, unknown>;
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
    triggerEls: Map<string, HTMLElement>;
    contentEl: HTMLElement | null;
    titleEl: HTMLElement | null;
    descriptionEl: HTMLElement | null;
    activeCleanup: (() => void) | null;
    connectRetryScheduled: boolean;
    readonly setTriggerEl: (el: HTMLElement | null, value?: string) => void;
    readonly getActiveTriggerEl: () => HTMLElement | null;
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
        triggerEls: new Map(),
        contentEl: null,
        titleEl: null,
        descriptionEl: null,
        activeCleanup: null,
        connectRetryScheduled: false,
        setTriggerEl(el, value) {
            if (value !== undefined) {
                if (el) {
                    ctrl!.triggerEls.set(value, el);
                } else {
                    ctrl!.triggerEls.delete(value);
                }
            } else {
                ctrl!.triggerEl = el;
            }
        },
        getActiveTriggerEl() {
            const tv = ctrl!.service.context.get("triggerValue");
            if (tv !== null) {
                const byValue = ctrl!.triggerEls.get(tv);
                if (byValue) return byValue;
            }
            return ctrl!.triggerEl;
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
                    getExcludeElements: () => {
                        const parent = ctrl!.contentEl?.parentElement;
                        const nestedPortals = parent?.hasAttribute(
                            "data-pf-portal-host",
                        )
                            ? Array.from(
                                  parent.querySelectorAll<HTMLElement>(
                                      ":scope > [data-pf-portal]",
                                  ),
                              )
                            : [];
                        return [
                            ctrl!.triggerEl,
                            ...ctrl!.triggerEls.values(),
                            ...nestedPortals,
                        ];
                    },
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

            const focusScope = content.parentElement?.hasAttribute(
                "data-pf-portal-host",
            )
                ? content.parentElement
                : content;
            cleanups.push(
                manageOverlayFocus(content, {
                    trap: modal && svc.prop("trapFocus"),
                    autoFocus: true,
                    scopeContainer: focusScope,
                    initialFocusEl: svc.prop("initialFocusEl"),
                    finalFocusEl: svc.prop("finalFocusEl"),
                    shouldRestoreFocus: () =>
                        ctrl!.service.prop("restoreFocus"),
                    fallbackRestoreEl: () => ctrl!.getActiveTriggerEl(),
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

    const resolveTriggerId = (value?: string) => {
        if (typeof ids?.trigger === "function") {
            return ids.trigger(value ?? "");
        }
        if (value !== undefined) {
            return ids?.trigger
                ? `${ids.trigger}:${value}`
                : `dialog:${id}:trigger:${value}`;
        }
        return ids?.trigger ?? `dialog:${id}:trigger`;
    };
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

        getTriggerProps(props?: DialogTriggerProps) {
            const value = props?.value;
            const current =
                value === undefined
                    ? api.open
                    : api.open && api.triggerValue === value;
            return {
                id: resolveTriggerId(value),
                type: "button",
                "aria-haspopup": "dialog",
                "aria-expanded": current ? "true" : "false",
                "aria-controls": contentId,
                "data-state": current ? "open" : "closed",
                "data-current": current ? "" : undefined,
                "data-value": value,
                "data-scope": "dialog",
                "data-part": "trigger",
                onClick() {
                    service.send({ type: "TOGGLE", value: value ?? null });
                    ctrl.sync();
                },
                ref: (el: HTMLElement | null) => ctrl.setTriggerEl(el, value),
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
                "data-pf-portal-host": "",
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
