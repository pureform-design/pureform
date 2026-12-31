// Web connector for `@pureform/machines/popover`.
// Wires floating positioning, arrow placement, LIFO dismiss layer, focus management, and optional modal isolation.

import type {
    PopoverApi,
    PopoverPositioningOptions,
    PopoverService,
    PopoverTriggerProps,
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
    readonly getTriggerProps: (
        props?: PopoverTriggerProps,
    ) => Record<string, unknown>;
    readonly getIndicatorProps: () => Record<string, unknown>;
    readonly getPositionerProps: () => Record<string, unknown>;
    readonly getContentProps: () => Record<string, unknown>;
    readonly getArrowProps: () => Record<string, unknown>;
    readonly getArrowTipProps: () => Record<string, unknown>;
    readonly getTitleProps: () => Record<string, unknown>;
    readonly getDescriptionProps: () => Record<string, unknown>;
    readonly getCloseTriggerProps: () => Record<string, unknown>;
}

const PORTALLED_TABBABLE_SELECTOR = [
    "a[href]",
    "area[href]",
    "button:not([disabled])",
    "input:not([disabled]):not([type='hidden'])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "iframe",
    "[tabindex]:not([tabindex='-1'])",
    "[contenteditable='true']",
].join(",");

function isRenderedVisible(el: HTMLElement, win: Window | null): boolean {
    let current: HTMLElement | null = el;
    while (current) {
        if (current.hidden || current.hasAttribute("inert")) return false;
        if (win) {
            const style = win.getComputedStyle(current);
            if (style.display === "none") return false;
            if (
                current === el &&
                (style.visibility === "hidden" ||
                    style.visibility === "collapse")
            ) {
                return false;
            }
        }
        current = current.parentElement;
    }
    return true;
}

function getTabbableElements(root: ParentNode): HTMLElement[] {
    const candidates: HTMLElement[] = [];
    const doc =
        root instanceof Document ? root : (root.ownerDocument ?? undefined);
    const win = doc?.defaultView ?? null;
    for (const el of root.querySelectorAll<HTMLElement>(
        PORTALLED_TABBABLE_SELECTOR,
    )) {
        if (
            el.tabIndex < 0 ||
            el.matches(":disabled") ||
            el.closest("[hidden], [inert], fieldset:disabled") ||
            !isRenderedVisible(el, win)
        ) {
            continue;
        }
        candidates.push(el);
    }
    const radioTabStop = new Map<string, HTMLInputElement>();
    const scopeIds = new WeakMap<object, number>();
    let nextScopeId = 1;
    const radioGroupKey = (radio: HTMLInputElement): string => {
        const scope: object = radio.form ?? root;
        let id = scopeIds.get(scope);
        if (id === undefined) {
            id = nextScopeId++;
            scopeIds.set(scope, id);
        }
        return `${id}:${radio.name}`;
    };
    const activeEl = doc?.activeElement ?? null;
    for (const el of candidates) {
        if (
            typeof HTMLInputElement !== "undefined" &&
            el instanceof HTMLInputElement &&
            el.type === "radio" &&
            el.name
        ) {
            const key = radioGroupKey(el);
            const prev = radioTabStop.get(key);
            if (!prev || el.checked || (el === activeEl && !prev.checked)) {
                radioTabStop.set(key, el);
            }
        }
    }
    return candidates.filter((el) => {
        if (
            typeof HTMLInputElement !== "undefined" &&
            el instanceof HTMLInputElement &&
            el.type === "radio" &&
            el.name
        ) {
            return radioTabStop.get(radioGroupKey(el)) === el;
        }
        return true;
    });
}

interface PortalledTabProxyEntry {
    readonly getTrigger: () => HTMLElement | null;
    readonly getContent: () => HTMLElement | null;
}

const portalledTabProxyStacks = new WeakMap<
    Document,
    PortalledTabProxyEntry[]
>();

function attachPortalledTabProxy(
    doc: Document,
    getTrigger: () => HTMLElement | null,
    getContent: () => HTMLElement | null,
    onCloseWithoutRestore: () => void,
): () => void {
    const entry: PortalledTabProxyEntry = { getTrigger, getContent };
    let stack = portalledTabProxyStacks.get(doc);
    if (!stack) {
        stack = [];
        portalledTabProxyStacks.set(doc, stack);
    }
    stack.push(entry);

    const isInnermostOwner = (active: HTMLElement | null): boolean => {
        if (!active) return false;
        const current = portalledTabProxyStacks.get(doc);
        if (!current) return true;
        // Prefer any open popover whose trigger currently holds focus,
        // regardless of mount/registration order.
        for (let i = current.length - 1; i >= 0; i--) {
            const candidate = current[i]!;
            if (active === candidate.getTrigger()) {
                return candidate === entry;
            }
        }
        // Otherwise choose the deepest popover content containing active.
        let owner: PortalledTabProxyEntry | null = null;
        let ownerContent: HTMLElement | null = null;
        for (let i = current.length - 1; i >= 0; i--) {
            const candidate = current[i]!;
            const c = candidate.getContent();
            if (!c || !c.contains(active)) continue;
            if (!owner || (ownerContent && ownerContent.contains(c))) {
                owner = candidate;
                ownerContent = c;
            }
        }
        return owner === entry;
    };

    const onKeyDown = (event: KeyboardEvent) => {
        if (
            event.defaultPrevented ||
            event.key !== "Tab" ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey
        ) {
            return;
        }
        const trigger = getTrigger();
        const content = getContent();
        if (!trigger || !content) return;
        const active = doc.activeElement as HTMLElement | null;
        if (!isInnermostOwner(active)) return;

        if (active === trigger && !event.shiftKey) {
            const inside = getTabbableElements(content);
            const target = inside[0] ?? content;
            event.preventDefault();
            target.focus();
            return;
        }

        if (active && content.contains(active)) {
            const inside = getTabbableElements(content);
            if (event.shiftKey) {
                if (
                    active === content ||
                    inside.length === 0 ||
                    active === inside[0]
                ) {
                    event.preventDefault();
                    trigger.focus();
                }
            } else if (
                inside.length === 0 ||
                active === inside[inside.length - 1]
            ) {
                const all = getTabbableElements(doc.body).filter(
                    (el) => !content.contains(el),
                );
                const triggerIdx = all.indexOf(trigger);
                const next = triggerIdx >= 0 ? all[triggerIdx + 1] : undefined;
                if (next) {
                    event.preventDefault();
                    onCloseWithoutRestore();
                    next.focus();
                }
            }
        }
    };

    doc.addEventListener("keydown", onKeyDown, true);
    return () => {
        doc.removeEventListener("keydown", onKeyDown, true);
        const current = portalledTabProxyStacks.get(doc);
        if (current) {
            const idx = current.indexOf(entry);
            if (idx !== -1) current.splice(idx, 1);
            if (current.length === 0) portalledTabProxyStacks.delete(doc);
        }
    };
}

interface PopoverController {
    service: PopoverService;
    anchorEl: HTMLElement | null;
    triggerEl: HTMLElement | null;
    triggerEls: Map<string, HTMLElement>;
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
    readonly setTriggerEl: (el: HTMLElement | null, value?: string) => void;
    readonly getActiveTriggerEl: () => HTMLElement | null;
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
            svc.context.get("triggerValue"),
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
                getAnchor: () => ctrl!.anchorEl ?? ctrl!.getActiveTriggerEl(),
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
        triggerEls: new Map(),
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
                    getExcludeElements: () => [
                        ctrl!.triggerEl,
                        ctrl!.anchorEl,
                        ...ctrl!.triggerEls.values(),
                    ],
                    getPersistentElements: () =>
                        ctrl!.service.prop("persistentElements"),
                    closeOnEscape: () => ctrl!.service.prop("closeOnEscape"),
                    closeOnInteractOutside: () =>
                        ctrl!.service.prop("closeOnInteractOutside"),
                    blockOutsidePointer: () => ctrl!.service.prop("modal"),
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
                        if (reason === "focus-outside") {
                            ctrl!.skipRestoreFocusOnce = true;
                            ctrl!.service.send({
                                type: "CLOSE",
                                restoreFocus: false,
                            });
                        } else {
                            ctrl!.skipRestoreFocusOnce = false;
                            ctrl!.service.send({ type: "CLOSE" });
                        }
                        ctrl!.sync();
                    },
                }),
            );

            const modal = svc.prop("modal");
            if (modal) {
                cleanups.push(lockBodyScroll(doc));
                const container = ctrl!.positionerEl ?? content;
                cleanups.push(hideBackgroundElements(container));
            } else if (svc.prop("portalled")) {
                cleanups.push(
                    attachPortalledTabProxy(
                        doc,
                        () => ctrl!.getActiveTriggerEl(),
                        () => ctrl!.contentEl,
                        () => {
                            ctrl!.skipRestoreFocusOnce = true;
                            ctrl!.service.send({
                                type: "CLOSE",
                                restoreFocus: false,
                            });
                            ctrl!.sync();
                        },
                    ),
                );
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

export function connectPopoverWeb(service: PopoverService): PopoverWebApi {
    const api = createPopoverApi(service);
    const ctrl = getController(service);
    ctrl.sync();
    const id = service.prop("id");
    const ids = service.prop("ids");

    const anchorId = ids?.anchor ?? `popover:${id}:anchor`;
    const resolveTriggerId = (value?: string) => {
        if (typeof ids?.trigger === "function") {
            return ids.trigger(value ?? "");
        }
        if (value !== undefined) {
            return ids?.trigger
                ? `${ids.trigger}:${value}`
                : `popover:${id}:trigger:${value}`;
        }
        return ids?.trigger ?? `popover:${id}:trigger`;
    };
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

        setTriggerValue(value: string | null) {
            api.setTriggerValue(value);
            ctrl.sync();
        },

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

        getTriggerProps(props?: PopoverTriggerProps) {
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
                "data-placement": placement,
                "data-scope": "popover",
                "data-part": "trigger",
                onClick() {
                    service.send({ type: "TOGGLE", value: value ?? null });
                    ctrl.sync();
                },
                ref: (el: HTMLElement | null) => ctrl.setTriggerEl(el, value),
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
            const closeLabel = service.prop("translations")?.closeTriggerLabel;
            return {
                id: closeTriggerId,
                type: "button",
                "aria-label": closeLabel,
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
