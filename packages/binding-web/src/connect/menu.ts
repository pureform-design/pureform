// Web DOM connector for @pureform/machines/menu.
// Wires floating positioning (including context-menu anchor points), LIFO dismiss layers
// (with submenu exclusion), focus management (including returning focus to parent content),
// roving keyboard navigation, typeahead, and per-item interaction sources.

import { dataAttr } from "@pureform/fsm-web";
import { allocatePressId } from "@pureform/machines/interaction";
import * as menu from "@pureform/machines/menu";

import type { WebNormalizeProps } from "./button";
import {
    endItemInteractions,
    itemInteractionHandlers,
} from "./item-interaction";
import type { OverlayPlacement } from "./overlay-dom";
import {
    getArrowTipStyle,
    manageOverlayFocus,
    registerOverlayLayer,
    trackFloatingPosition,
} from "./overlay-dom";

const identityNormalize: WebNormalizeProps = (props) => props;

export interface MenuPolygonRect {
    readonly left: number;
    readonly right: number;
    readonly top: number;
    readonly bottom: number;
}

/** Ray-casting point-in-polygon check used for submenu pointer-intent safe triangles. */
export function isPointInPolygon(
    polygon: readonly menu.Point[],
    point: menu.Point,
): boolean {
    if (polygon.length < 3) return false;
    const { x, y } = point;
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i]!.x;
        const yi = polygon[i]!.y;
        const xj = polygon[j]!.x;
        const yj = polygon[j]!.y;
        const intersect =
            yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
        if (intersect) inside = !inside;
    }
    return inside;
}

/** Builds a safe-triangle intent polygon from a pointer origin to an open submenu rect. */
export function getIntentPolygon(
    pointer: menu.Point,
    submenuRect: MenuPolygonRect,
    placement?: string,
): readonly menu.Point[] {
    const { left, right, top, bottom } = submenuRect;
    const side = placement?.split("-")[0];

    if (
        (side === "right" && pointer.x <= left) ||
        (!side && pointer.x <= left)
    ) {
        return [
            { x: pointer.x, y: pointer.y },
            { x: left, y: top },
            { x: right, y: top },
            { x: right, y: bottom },
            { x: left, y: bottom },
        ];
    }

    if (
        (side === "left" && pointer.x >= right) ||
        (!side && pointer.x >= right)
    ) {
        return [
            { x: pointer.x, y: pointer.y },
            { x: right, y: bottom },
            { x: left, y: bottom },
            { x: left, y: top },
            { x: right, y: top },
        ];
    }

    if (
        (side === "bottom" && pointer.y <= top) ||
        (!side && pointer.y <= top)
    ) {
        return [
            { x: pointer.x, y: pointer.y },
            { x: right, y: top },
            { x: right, y: bottom },
            { x: left, y: bottom },
            { x: left, y: top },
        ];
    }

    if (
        (side === "top" && pointer.y >= bottom) ||
        (!side && pointer.y >= bottom)
    ) {
        return [
            { x: pointer.x, y: pointer.y },
            { x: left, y: bottom },
            { x: left, y: top },
            { x: right, y: top },
            { x: right, y: bottom },
        ];
    }

    // Fallback when placement doesn't match relative geometry or pointer is inside rect
    if (pointer.x <= left) {
        return [
            { x: pointer.x, y: pointer.y },
            { x: left, y: top },
            { x: right, y: top },
            { x: right, y: bottom },
            { x: left, y: bottom },
        ];
    }
    if (pointer.x >= right) {
        return [
            { x: pointer.x, y: pointer.y },
            { x: right, y: bottom },
            { x: left, y: bottom },
            { x: left, y: top },
            { x: right, y: top },
        ];
    }
    if (pointer.y <= top) {
        return [
            { x: pointer.x, y: pointer.y },
            { x: right, y: top },
            { x: right, y: bottom },
            { x: left, y: bottom },
            { x: left, y: top },
        ];
    }
    if (pointer.y >= bottom) {
        return [
            { x: pointer.x, y: pointer.y },
            { x: left, y: bottom },
            { x: left, y: top },
            { x: right, y: top },
            { x: right, y: bottom },
        ];
    }

    return [
        { x: left, y: top },
        { x: right, y: top },
        { x: right, y: bottom },
        { x: left, y: bottom },
    ];
}

export interface MenuWebApi extends menu.Api {
    readonly service: menu.Service;
    readonly getTriggerProps: (
        props?: menu.TriggerProps,
    ) => Record<string, unknown> & { id: string };
    readonly getContextTriggerProps: (
        props?: menu.ContextTriggerProps,
    ) => Record<string, unknown> & { id: string };
    readonly getIndicatorProps: () => Record<string, unknown>;
    readonly getPositionerProps: () => Record<string, unknown> & { id: string };
    readonly getContentProps: () => Record<string, unknown> & { id: string };
    readonly getArrowProps: () => Record<string, unknown>;
    readonly getArrowTipProps: () => Record<string, unknown>;
    readonly getSeparatorProps: () => Record<string, unknown>;
    readonly getItemGroupProps: (
        props: menu.ItemGroupProps,
    ) => Record<string, unknown>;
    readonly getItemGroupLabelProps: (
        props: menu.ItemGroupLabelProps,
    ) => Record<string, unknown>;
    readonly getItemProps: (props: menu.ItemProps) => Record<string, unknown>;
    readonly getOptionItemProps: (
        props: menu.OptionItemProps,
    ) => Record<string, unknown>;
    readonly getItemIndicatorProps: (
        props: menu.OptionItemProps | menu.ItemProps,
    ) => Record<string, unknown>;
    readonly getItemTextProps: (
        props: menu.OptionItemProps | menu.ItemProps,
    ) => Record<string, unknown>;
    readonly getTriggerItemProps: (
        childApi: MenuWebApi,
    ) => Record<string, unknown>;
}

interface MenuController {
    service: menu.Service;
    triggerEl: HTMLElement | null;
    triggerEls: Map<string, HTMLElement>;
    contextTriggerEl: HTMLElement | null;
    contextTriggerEls: Map<string, HTMLElement>;
    positionerEl: HTMLElement | null;
    contentEl: HTMLElement | null;
    arrowEl: HTMLElement | null;
    skipRestoreFocusOnce: boolean;
    activeCleanup: (() => void) | null;
    positionCleanup: (() => void) | null;
    connectRetryScheduled: boolean;
    longPressTimer: ReturnType<typeof setTimeout> | null;
    typeaheadBuffer: string;
    typeaheadTimer: ReturnType<typeof setTimeout> | null;
    intentPolygon: readonly menu.Point[] | null;
    intentSubmenu: menu.Service | null;
    readonly setTriggerEl: (el: HTMLElement | null, value?: string) => void;
    readonly setContextTriggerEl: (
        el: HTMLElement | null,
        value?: string,
    ) => void;
    readonly getActiveTriggerEl: () => HTMLElement | null;
    readonly getActiveContextTriggerEl: () => HTMLElement | null;
    readonly setPositionerEl: (el: HTMLElement | null) => void;
    readonly setContentEl: (el: HTMLElement | null) => void;
    readonly setArrowEl: (el: HTMLElement | null) => void;
    sync(): void;
    reposition(overrides?: Partial<menu.PositioningOptions>): void;
}

const controllers = new WeakMap<object, MenuController>();

function ownMenuItems(
    content: HTMLElement | null,
    contentId: string,
): HTMLElement[] {
    if (!content) return [];
    return [
        ...content.querySelectorAll<HTMLElement>(
            `[data-ownedby="${CSS.escape(contentId)}"]:not([data-disabled])`,
        ),
    ];
}

function collectSubtreeElements(service: menu.Service): (HTMLElement | null)[] {
    const result: (HTMLElement | null)[] = [];
    for (const child of service.refs.get("children")) {
        const childCtrl = controllers.get(child.refs);
        if (childCtrl) {
            result.push(
                childCtrl.contentEl,
                childCtrl.positionerEl,
                childCtrl.triggerEl,
            );
        }
        result.push(...collectSubtreeElements(child));
    }
    return result;
}

function applyAnchorPointPosition(
    positioner: HTMLElement,
    point: menu.Point,
    options?: {
        readonly fitViewport?: boolean | undefined;
        readonly overflowPadding?: number | undefined;
    },
): void {
    const win = positioner.ownerDocument.defaultView;
    const vw = win?.innerWidth ?? 0;
    const vh = win?.innerHeight ?? 0;
    const fitViewport = options?.fitViewport === true;
    const padding = fitViewport ? (options?.overflowPadding ?? 8) : 0;
    const availableWidth = vw > 0 ? Math.max(0, vw - 2 * padding) : 0;
    const availableHeight = vh > 0 ? Math.max(0, vh - 2 * padding) : 0;
    const rect = positioner.getBoundingClientRect();
    const effectiveWidth =
        fitViewport && availableWidth > 0
            ? Math.min(rect.width, availableWidth)
            : rect.width;
    const effectiveHeight =
        fitViewport && availableHeight > 0
            ? Math.min(rect.height, availableHeight)
            : rect.height;
    const left =
        vw > 0 && effectiveWidth > 0
            ? Math.max(
                  padding,
                  Math.min(point.x, vw - effectiveWidth - padding),
              )
            : point.x;
    const top =
        vh > 0 && effectiveHeight > 0
            ? Math.max(
                  padding,
                  Math.min(point.y, vh - effectiveHeight - padding),
              )
            : point.y;
    positioner.style.position = "fixed";
    positioner.style.left = `${left}px`;
    positioner.style.top = `${top}px`;
    positioner.style.transform = "";
    if (fitViewport) {
        if (vw > 0) {
            positioner.style.setProperty(
                "--available-width",
                `${availableWidth}px`,
            );
        }
        if (vh > 0) {
            positioner.style.setProperty(
                "--available-height",
                `${availableHeight}px`,
            );
        }
    } else {
        positioner.style.removeProperty("--available-width");
        positioner.style.removeProperty("--available-height");
    }
}

function edgeProps(name: "first" | "last", value: boolean | undefined) {
    return value === undefined
        ? {}
        : {
              [`data-pf-${name}`]: String(value),
              ...(value ? { [`data-${name}`]: "" } : {}),
          };
}

function getController(service: menu.Service): MenuController {
    let ctrl = controllers.get(service.refs);
    if (ctrl) {
        ctrl.service = service;
        return ctrl;
    }

    const positioningKeyFor = (
        svc: menu.Service,
        overrides?: Partial<menu.PositioningOptions>,
    ): string => {
        const pos = {
            ...svc.prop("positioning"),
            ...overrides,
        };
        const point = svc.context.get("anchorPoint");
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
            pos.fitViewport,
            pos.overflowPadding,
            point ? [point.x, point.y] : null,
        ]);
    };

    let lastPositioningKey: string | null = null;
    let positioningOverrides: Partial<menu.PositioningOptions> | undefined;

    const startPositioning = (overrides?: Partial<menu.PositioningOptions>) => {
        const svc = ctrl!.service;
        ctrl!.positionCleanup?.();
        ctrl!.positionCleanup = null;
        lastPositioningKey = null;
        if (!svc.state.hasTag("open")) return;
        const effective = overrides ?? positioningOverrides;
        const point = svc.context.get("anchorPoint");
        const pos = {
            ...svc.prop("positioning"),
            ...effective,
        };
        lastPositioningKey = positioningKeyFor(svc, effective);
        if (point && ctrl!.positionerEl) {
            const posEl = ctrl!.positionerEl;
            const pointOpts = {
                fitViewport: pos.fitViewport,
                overflowPadding: pos.overflowPadding,
            };
            applyAnchorPointPosition(posEl, point, pointOpts);
            const raf = requestAnimationFrame(() =>
                applyAnchorPointPosition(posEl, point, pointOpts),
            );
            ctrl!.positionCleanup = () => {
                cancelAnimationFrame(raf);
                posEl.style.removeProperty("--available-width");
                posEl.style.removeProperty("--available-height");
            };
            return;
        }
        ctrl!.positionCleanup = trackFloatingPosition(
            {
                getAnchor: () =>
                    ctrl!.getActiveTriggerEl() ??
                    ctrl!.getActiveContextTriggerEl(),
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
                fitViewport: pos.fitViewport,
                overflowPadding: pos.overflowPadding,
            },
        );
    };

    ctrl = {
        service,
        triggerEl: null,
        triggerEls: new Map(),
        contextTriggerEl: null,
        contextTriggerEls: new Map(),
        positionerEl: null,
        contentEl: null,
        arrowEl: null,
        skipRestoreFocusOnce: false,
        activeCleanup: null,
        positionCleanup: null,
        connectRetryScheduled: false,
        longPressTimer: null,
        typeaheadBuffer: "",
        typeaheadTimer: null,
        intentPolygon: null,
        intentSubmenu: null,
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
        setContextTriggerEl(el, value) {
            if (value !== undefined) {
                if (el) {
                    ctrl!.contextTriggerEls.set(value, el);
                } else {
                    ctrl!.contextTriggerEls.delete(value);
                }
                if (!el && ctrl!.longPressTimer !== null) {
                    clearTimeout(ctrl!.longPressTimer);
                    ctrl!.longPressTimer = null;
                }
                ctrl!.sync();
                return;
            }
            if (ctrl!.contextTriggerEl === el) return;
            ctrl!.contextTriggerEl = el;
            if (!el && ctrl!.longPressTimer !== null) {
                clearTimeout(ctrl!.longPressTimer);
                ctrl!.longPressTimer = null;
            }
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
        getActiveContextTriggerEl() {
            const tv = ctrl!.service.context.get("triggerValue");
            if (tv !== null) {
                const byValue = ctrl!.contextTriggerEls.get(tv);
                if (byValue) return byValue;
            }
            return ctrl!.contextTriggerEl;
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
            if (el && ctrl!.service.state.hasTag("open")) {
                startPositioning(positioningOverrides);
            }
        },
        reposition(overrides) {
            positioningOverrides = overrides;
            startPositioning(overrides);
        },
        sync() {
            const svc = ctrl!.service;
            const isOpen = svc.state.hasTag("open");
            const content = ctrl!.contentEl;

            if (!isOpen || !content) {
                if (!isOpen) {
                    positioningOverrides = undefined;
                }
                if (!isOpen && content) {
                    const parent = svc.refs.get("parent");
                    const active = content.ownerDocument.activeElement;
                    if (parent && active && content.contains(active)) {
                        const parentCtrl = controllers.get(parent.refs);
                        parentCtrl?.contentEl?.focus({ preventScroll: true });
                    }
                }
                if (ctrl!.typeaheadTimer !== null) {
                    clearTimeout(ctrl!.typeaheadTimer);
                    ctrl!.typeaheadTimer = null;
                }
                ctrl!.typeaheadBuffer = "";
                ctrl!.intentPolygon = null;
                ctrl!.intentSubmenu = null;
                endItemInteractions(svc.refs);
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
                const nextKey = positioningKeyFor(svc, positioningOverrides);
                if (!ctrl!.positionCleanup || nextKey !== lastPositioningKey) {
                    startPositioning(positioningOverrides);
                }
            }

            const openHighlight = svc.context.get("openHighlight");
            if (openHighlight) {
                const api = menu.createApi(svc);
                const items = ownMenuItems(content, api.contentId);
                const target =
                    openHighlight === "first"
                        ? items[0]
                        : items[items.length - 1];
                const val = target?.getAttribute("data-value") ?? null;
                if (val !== null) {
                    svc.send({ type: "HIGHLIGHTED_VALUE.SET", value: val });
                }
                svc.context.set("openHighlight", null);
                if (ctrl!.activeCleanup) {
                    content.focus({ preventScroll: true });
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
                        ...ctrl!.triggerEls.values(),
                        ...collectSubtreeElements(ctrl!.service),
                    ],
                    getPersistentElements: () =>
                        ctrl!.service.prop("persistentElements"),
                    closeOnEscape: () => true,
                    closeOnInteractOutside: () => true,
                    blockOutsidePointer: () => false,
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

            cleanups.push(
                manageOverlayFocus(content, {
                    trap: false,
                    autoFocus: true,
                    initialFocusEl:
                        svc.prop("initialFocusEl") ?? (() => ctrl!.contentEl),
                    finalFocusEl: svc.prop("finalFocusEl"),
                    shouldRestoreFocus: () => {
                        if (ctrl!.skipRestoreFocusOnce) {
                            ctrl!.skipRestoreFocusOnce = false;
                            return false;
                        }
                        if (ctrl!.service.context.get("skipRestoreFocus")) {
                            return false;
                        }
                        if (ctrl!.service.refs.get("parent")) {
                            return false;
                        }
                        return true;
                    },
                    fallbackRestoreEl: () =>
                        ctrl!.getActiveTriggerEl() ??
                        ctrl!.getActiveContextTriggerEl(),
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

function emitKeyboardPress(service: menu.Service, value: string): void {
    const source = service.prop("itemInteractionSource")?.(value);
    if (!source) return;
    const id = allocatePressId();
    source.emit({ type: "press", id, origin: "center", pointer: "keyboard" });
    source.emit({ type: "release", id });
}

export function connectMenuWeb(
    service: menu.Service,
    normalize: WebNormalizeProps = identityNormalize,
): MenuWebApi {
    const api = menu.createApi(service);
    const ctrl = getController(service);
    ctrl.sync();

    const id = service.prop("id");
    const ids = service.prop("ids");
    const itemInteractionSource = service.prop("itemInteractionSource");
    const dataState = api.open ? "open" : "closed";
    const placement = api.currentPlacement;

    const resolveTriggerId = (value?: string) => {
        if (typeof ids?.trigger === "function") {
            return ids.trigger(value ?? "");
        }
        if (value !== undefined) {
            return ids?.trigger
                ? `${ids.trigger}:${value}`
                : `menu:${id}:trigger:${value}`;
        }
        return ids?.trigger ?? `menu:${id}:trigger`;
    };

    const resolveContextTriggerId = (value?: string) => {
        if (typeof ids?.contextTrigger === "function") {
            return ids.contextTrigger(value ?? "");
        }
        if (value !== undefined) {
            return ids?.contextTrigger
                ? `${ids.contextTrigger}:${value}`
                : `menu:${id}:ctx-trigger:${value}`;
        }
        return ids?.contextTrigger ?? `menu:${id}:ctx-trigger`;
    };

    const isMovingTowardSubmenu = (event: PointerEvent): boolean => {
        const polygon = ctrl.intentPolygon;
        const submenu = ctrl.intentSubmenu;
        const submenuContent = submenu
            ? controllers.get(submenu.refs)?.contentEl
            : null;
        if (
            !polygon ||
            !submenu ||
            !submenu.state.hasTag("open") ||
            !submenuContent?.isConnected
        ) {
            ctrl.intentPolygon = null;
            ctrl.intentSubmenu = null;
            return false;
        }
        if (
            isPointInPolygon(polygon, {
                x: event.clientX,
                y: event.clientY,
            })
        ) {
            return true;
        }
        ctrl.intentPolygon = null;
        ctrl.intentSubmenu = null;
        return false;
    };

    const maybeNavigate = (event: MouseEvent, value: string): void => {
        const navigate = service.prop("navigate");
        if (!navigate) return;
        const node = event.currentTarget;
        if (!(node instanceof HTMLElement)) return;
        const href = node.getAttribute("href");
        if (!href) return;
        event.preventDefault();
        navigate({ value, node, href });
    };

    const closeOpenChildrenExcept = (keep?: menu.Service) => {
        for (const child of service.refs.get("children")) {
            if (child !== keep && child.state.hasTag("open")) {
                child.send({ type: "CLOSE", restoreFocus: false });
                controllers.get(child.refs)?.sync();
            }
        }
    };

    const findChildByTriggerId = (triggerId: string): menu.Service | null => {
        for (const child of service.refs.get("children")) {
            if (menu.createApi(child).triggerId === triggerId) {
                return child;
            }
        }
        return null;
    };

    return {
        ...api,
        service,

        setOpen(nextOpen, options) {
            if (nextOpen) {
                ctrl.skipRestoreFocusOnce = false;
            } else if (
                options?.restoreFocus === false &&
                service.state.hasTag("open")
            ) {
                ctrl.skipRestoreFocusOnce = true;
            }
            api.setOpen(nextOpen, options);
            ctrl.sync();
        },

        close(options) {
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

        getTriggerProps(props?: menu.TriggerProps) {
            const value = props?.value;
            const current = api.open && api.triggerValue === (value ?? null);
            return normalize({
                id: resolveTriggerId(value),
                type: "button",
                dir: api.dir,
                "aria-haspopup": "menu",
                "aria-expanded": current,
                "aria-controls": current ? api.contentId : undefined,
                "data-state": current ? "open" : "closed",
                "data-current": current ? "" : undefined,
                "data-value": value,
                "data-placement": placement,
                "data-scope": "menu",
                "data-part": "trigger",
                ref: (el: HTMLElement | null) => ctrl.setTriggerEl(el, value),
                onClick(event: MouseEvent) {
                    if (event.defaultPrevented) return;
                    service.send({ type: "TOGGLE", value: value ?? null });
                    ctrl.sync();
                },
                onKeyDown(event: KeyboardEvent) {
                    if (event.defaultPrevented) return;
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        if (current) {
                            service.send({ type: "CLOSE" });
                        } else {
                            service.send({
                                type: "OPEN",
                                highlight: "first",
                                value: value ?? null,
                            });
                        }
                        ctrl.sync();
                    } else if (event.key === "ArrowDown") {
                        event.preventDefault();
                        service.send({
                            type: "OPEN",
                            highlight: "first",
                            value: value ?? null,
                        });
                        ctrl.sync();
                    } else if (event.key === "ArrowUp") {
                        event.preventDefault();
                        service.send({
                            type: "OPEN",
                            highlight: "last",
                            value: value ?? null,
                        });
                        ctrl.sync();
                    }
                },
            }) as Record<string, unknown> & { id: string };
        },

        getContextTriggerProps(props?: menu.ContextTriggerProps) {
            const value = props?.value;
            const clearLongPress = () => {
                if (ctrl.longPressTimer !== null) {
                    clearTimeout(ctrl.longPressTimer);
                    ctrl.longPressTimer = null;
                }
            };
            return normalize({
                id: resolveContextTriggerId(value),
                dir: api.dir,
                "data-value": value,
                "data-scope": "menu",
                "data-part": "context-trigger",
                ref: (el: HTMLElement | null) =>
                    ctrl.setContextTriggerEl(el, value),
                onContextMenu(event: MouseEvent) {
                    if (event.defaultPrevented) return;
                    event.preventDefault();
                    service.send({
                        type: "CONTEXT_MENU",
                        point: { x: event.clientX, y: event.clientY },
                        value: value ?? null,
                    });
                    ctrl.sync();
                },
                onPointerDown(event: PointerEvent) {
                    if (event.pointerType !== "touch") return;
                    clearLongPress();
                    const point = { x: event.clientX, y: event.clientY };
                    ctrl.longPressTimer = setTimeout(() => {
                        ctrl.longPressTimer = null;
                        service.send({
                            type: "CONTEXT_MENU",
                            point,
                            value: value ?? null,
                        });
                        ctrl.sync();
                    }, 500);
                },
                onPointerMove: clearLongPress,
                onPointerUp: clearLongPress,
                onPointerCancel: clearLongPress,
                onKeyDown(event: KeyboardEvent) {
                    if (event.defaultPrevented || !menu.isContextMenuKey(event))
                        return;
                    const target = event.target as Element | null;
                    const rect = target?.getBoundingClientRect();
                    service.send({
                        type: "CONTEXT_MENU",
                        point: rect
                            ? { x: rect.left, y: rect.bottom }
                            : { x: 0, y: 0 },
                        value: value ?? null,
                    });
                    ctrl.sync();
                    event.preventDefault();
                },
            }) as Record<string, unknown> & { id: string };
        },

        getIndicatorProps() {
            return normalize({
                dir: api.dir,
                "data-state": dataState,
                "data-scope": "menu",
                "data-part": "indicator",
            });
        },

        getPositionerProps() {
            return normalize({
                id: api.positionerId,
                dir: api.dir,
                hidden: !api.open,
                "data-state": dataState,
                "data-placement": placement,
                "data-scope": "menu",
                "data-part": "positioner",
                style: {
                    position:
                        service.prop("positioning").strategy ?? "absolute",
                },
                ref: ctrl.setPositionerEl,
            }) as Record<string, unknown> & { id: string };
        },

        getArrowProps() {
            return normalize({
                id: api.arrowId,
                dir: api.dir,
                "aria-hidden": true,
                "data-placement": placement,
                "data-scope": "menu",
                "data-part": "arrow",
                style: {
                    "--arrow-background": "currentColor",
                },
                ref: ctrl.setArrowEl,
            });
        },

        getArrowTipProps() {
            return normalize({
                dir: api.dir,
                "data-scope": "menu",
                "data-part": "arrow-tip",
                style: getArrowTipStyle(),
            });
        },

        getSeparatorProps() {
            return normalize({
                role: "separator",
                dir: api.dir,
                "aria-orientation": "horizontal",
                "data-scope": "menu",
                "data-part": "separator",
            });
        },

        getContentProps() {
            const ariaLabel = service.prop("aria-label");
            const highlightedId =
                api.highlightedValue !== null
                    ? findChildByTriggerId(api.highlightedValue)
                        ? api.highlightedValue
                        : api.itemId(api.highlightedValue)
                    : undefined;
            const activeTriggerId =
                api.triggerValue !== null
                    ? resolveTriggerId(api.triggerValue)
                    : api.triggerId;
            return normalize({
                id: api.contentId,
                role: "menu",
                tabIndex: 0,
                dir: api.dir,
                hidden: !api.open,
                "aria-label": ariaLabel,
                "aria-labelledby": ariaLabel ? undefined : activeTriggerId,
                "aria-activedescendant": highlightedId,
                "data-state": dataState,
                "data-placement": placement,
                "data-nested": dataAttr(api.isSubmenu),
                "data-has-nested": dataAttr(api.hasChildren),
                "data-scope": "menu",
                "data-part": "content",
                ref: ctrl.setContentEl,
                onPointerEnter() {
                    const parent = service.refs.get("parent");
                    if (parent) {
                        const parentCtrl = controllers.get(parent.refs);
                        if (parentCtrl) {
                            parentCtrl.intentPolygon = null;
                            parentCtrl.intentSubmenu = null;
                        }
                    }
                },
                onKeyDown(event: KeyboardEvent) {
                    if (event.defaultPrevented) return;
                    const content = ctrl.contentEl;
                    if (!content) return;
                    // Ignore events bubbled from a nested submenu's content.
                    const targetContent = (
                        event.target as Element | null
                    )?.closest('[data-scope="menu"][data-part="content"]');
                    if (targetContent && targetContent !== content) return;

                    const items = ownMenuItems(content, api.contentId);
                    const currentValue = api.highlightedValue;
                    const currentIndex = items.findIndex(
                        (el) => el.getAttribute("data-value") === currentValue,
                    );
                    const loop = service.prop("loopFocus");
                    const isRtl = api.dir === "rtl";
                    const openSubmenuKey = isRtl ? "ArrowLeft" : "ArrowRight";
                    const closeSubmenuKey = isRtl ? "ArrowRight" : "ArrowLeft";

                    if (event.key === "ArrowDown") {
                        event.preventDefault();
                        event.stopPropagation();
                        if (items.length === 0) return;
                        const next =
                            currentIndex < 0
                                ? 0
                                : currentIndex + 1 < items.length
                                  ? currentIndex + 1
                                  : loop
                                    ? 0
                                    : items.length - 1;
                        const val =
                            items[next]?.getAttribute("data-value") ?? null;
                        api.setHighlightedValue(val);
                        return;
                    }
                    if (event.key === "ArrowUp") {
                        event.preventDefault();
                        event.stopPropagation();
                        if (items.length === 0) return;
                        const prev =
                            currentIndex < 0
                                ? items.length - 1
                                : currentIndex - 1 >= 0
                                  ? currentIndex - 1
                                  : loop
                                    ? items.length - 1
                                    : 0;
                        const val =
                            items[prev]?.getAttribute("data-value") ?? null;
                        api.setHighlightedValue(val);
                        return;
                    }
                    if (event.key === "Home") {
                        event.preventDefault();
                        event.stopPropagation();
                        const val =
                            items[0]?.getAttribute("data-value") ?? null;
                        api.setHighlightedValue(val);
                        return;
                    }
                    if (event.key === "End") {
                        event.preventDefault();
                        event.stopPropagation();
                        const val =
                            items[items.length - 1]?.getAttribute(
                                "data-value",
                            ) ?? null;
                        api.setHighlightedValue(val);
                        return;
                    }
                    if (event.key === openSubmenuKey) {
                        if (currentValue !== null) {
                            const child = findChildByTriggerId(currentValue);
                            if (child) {
                                event.preventDefault();
                                event.stopPropagation();
                                child.send({
                                    type: "OPEN",
                                    highlight: "first",
                                });
                                controllers.get(child.refs)?.sync();
                            }
                        }
                        return;
                    }
                    if (event.key === closeSubmenuKey) {
                        const parent = service.refs.get("parent");
                        if (parent) {
                            event.preventDefault();
                            event.stopPropagation();
                            service.send({ type: "CLOSE" });
                            ctrl.sync();
                            controllers
                                .get(parent.refs)
                                ?.contentEl?.focus({ preventScroll: true });
                        }
                        return;
                    }
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        event.stopPropagation();
                        if (currentValue === null) return;
                        emitKeyboardPress(service, currentValue);
                        const child = findChildByTriggerId(currentValue);
                        if (child) {
                            child.send({ type: "OPEN", highlight: "first" });
                            controllers.get(child.refs)?.sync();
                            return;
                        }
                        const el = items[currentIndex];
                        el?.dispatchEvent(
                            new MouseEvent("click", {
                                bubbles: true,
                                cancelable: true,
                                shiftKey: event.shiftKey,
                                ctrlKey: event.ctrlKey,
                                metaKey: event.metaKey,
                                altKey: event.altKey,
                            }),
                        );
                        return;
                    }
                    if (event.key === "Tab") {
                        const hasTabbableItems =
                            ctrl.contentEl?.querySelector(
                                '[role^="menuitem"][tabindex]:not([tabindex="-1"]):not([data-disabled])',
                            ) != null;
                        if (hasTabbableItems) return;
                        let root: menu.Service = service;
                        let p = root.refs.get("parent");
                        while (p) {
                            root = p;
                            p = root.refs.get("parent");
                        }
                        root.send({ type: "CLOSE", restoreFocus: false });
                        controllers.get(root.refs)?.sync();
                        return;
                    }
                    if (
                        service.prop("typeahead") &&
                        event.key.length === 1 &&
                        !event.ctrlKey &&
                        !event.metaKey &&
                        !event.altKey
                    ) {
                        if (ctrl.typeaheadTimer !== null) {
                            clearTimeout(ctrl.typeaheadTimer);
                        }
                        ctrl.typeaheadBuffer += event.key.toLowerCase();
                        ctrl.typeaheadTimer = setTimeout(() => {
                            ctrl.typeaheadBuffer = "";
                            ctrl.typeaheadTimer = null;
                        }, 350);
                        const query = ctrl.typeaheadBuffer;
                        const match = items.find((el) => {
                            const text = (
                                el.getAttribute("data-valuetext") ??
                                el.textContent ??
                                ""
                            )
                                .trim()
                                .toLowerCase();
                            return text.startsWith(query);
                        });
                        if (match) {
                            const val = match.getAttribute("data-value");
                            if (val !== null) api.setHighlightedValue(val);
                        }
                    }
                },
            }) as Record<string, unknown> & { id: string };
        },

        getItemGroupProps({ id, labelled, first, last }: menu.ItemGroupProps) {
            return normalize({
                id: api.itemGroupId(id),
                role: "group",
                dir: api.dir,
                "aria-labelledby":
                    labelled === false ? undefined : api.itemGroupLabelId(id),
                "data-scope": "menu",
                "data-part": "item-group",
                ...edgeProps("first", first),
                ...edgeProps("last", last),
            });
        },

        getItemGroupLabelProps({ htmlFor }: menu.ItemGroupLabelProps) {
            return normalize({
                id: api.itemGroupLabelId(htmlFor),
                dir: api.dir,
                "data-scope": "menu",
                "data-part": "item-group-label",
            });
        },

        getItemProps(props: menu.ItemProps) {
            const disabled = Boolean(props.disabled);
            const highlighted = api.highlightedValue === props.value;
            const handlers = itemInteractionHandlers({
                service: service.refs,
                key: props.value,
                disabled,
                getSource: () => itemInteractionSource?.(props.value),
            });
            return normalize({
                id: api.itemId(props.value),
                role: "menuitem",
                dir: api.dir,
                "aria-disabled": disabled || undefined,
                "data-disabled": dataAttr(disabled),
                "data-highlighted": dataAttr(highlighted),
                "data-value": props.value,
                "data-valuetext": props.valueText,
                "data-ownedby": api.contentId,
                "data-scope": "menu",
                "data-part": "item",
                ...handlers,
                onFocus(event: FocusEvent) {
                    (
                        handlers.onFocus as
                            | ((e: FocusEvent) => void)
                            | undefined
                    )?.(event);
                    if (disabled) return;
                    if (api.highlightedValue !== props.value) {
                        api.setHighlightedValue(props.value);
                    }
                },
                onPointerMove(event: PointerEvent) {
                    if (disabled) return;
                    if (isMovingTowardSubmenu(event)) return;
                    closeOpenChildrenExcept();
                    if (api.highlightedValue !== props.value) {
                        api.setHighlightedValue(props.value);
                    }
                },
                onPointerLeave() {
                    if (api.highlightedValue === props.value) {
                        api.setHighlightedValue(null);
                    }
                },
                onClick(event: MouseEvent) {
                    if (event.defaultPrevented || disabled) return;
                    maybeNavigate(event, props.value);
                    service.send({
                        type: "ITEM.SELECT",
                        value: props.value,
                        closeOnSelect: props.closeOnSelect,
                        modifiers: {
                            shiftKey: event.shiftKey,
                            ctrlKey: event.ctrlKey,
                            metaKey: event.metaKey,
                            altKey: event.altKey,
                        },
                    });
                    ctrl.sync();
                },
            });
        },

        getOptionItemProps(props: menu.OptionItemProps) {
            const disabled = Boolean(props.disabled);
            const checked = Boolean(props.checked);
            const highlighted = api.highlightedValue === props.value;
            const handlers = itemInteractionHandlers({
                service: service.refs,
                key: props.value,
                disabled,
                getSource: () => itemInteractionSource?.(props.value),
            });
            return normalize({
                id: api.itemId(props.value),
                role:
                    props.type === "radio"
                        ? "menuitemradio"
                        : "menuitemcheckbox",
                dir: api.dir,
                "aria-checked": checked,
                "aria-disabled": disabled || undefined,
                "data-state": checked ? "checked" : "unchecked",
                "data-disabled": dataAttr(disabled),
                "data-highlighted": dataAttr(highlighted),
                "data-value": props.value,
                "data-valuetext": props.valueText,
                "data-ownedby": api.contentId,
                "data-scope": "menu",
                "data-part": "item",
                ...handlers,
                onFocus(event: FocusEvent) {
                    (
                        handlers.onFocus as
                            | ((e: FocusEvent) => void)
                            | undefined
                    )?.(event);
                    if (disabled) return;
                    if (api.highlightedValue !== props.value) {
                        api.setHighlightedValue(props.value);
                    }
                },
                onPointerMove(event: PointerEvent) {
                    if (disabled) return;
                    if (isMovingTowardSubmenu(event)) return;
                    closeOpenChildrenExcept();
                    if (api.highlightedValue !== props.value) {
                        api.setHighlightedValue(props.value);
                    }
                },
                onPointerLeave() {
                    if (api.highlightedValue === props.value) {
                        api.setHighlightedValue(null);
                    }
                },
                onClick(event: MouseEvent) {
                    if (event.defaultPrevented || disabled) return;
                    maybeNavigate(event, props.value);
                    service.send({
                        type: "ITEM.SELECT",
                        value: props.value,
                        closeOnSelect: props.closeOnSelect,
                        optionType: props.type,
                        checked,
                        onCheckedChange: props.onCheckedChange,
                        modifiers: {
                            shiftKey: event.shiftKey,
                            ctrlKey: event.ctrlKey,
                            metaKey: event.metaKey,
                            altKey: event.altKey,
                        },
                    });
                    ctrl.sync();
                },
            });
        },

        getItemIndicatorProps(props: menu.OptionItemProps | menu.ItemProps) {
            const checked = "checked" in props ? Boolean(props.checked) : false;
            const disabled = Boolean(props.disabled);
            return normalize({
                dir: api.dir,
                "aria-hidden": true,
                hidden: !checked,
                "data-state": checked ? "checked" : "unchecked",
                "data-disabled": dataAttr(disabled),
                "data-scope": "menu",
                "data-part": "item-indicator",
            });
        },

        getItemTextProps(props: menu.OptionItemProps | menu.ItemProps) {
            const checked =
                "checked" in props ? Boolean(props.checked) : undefined;
            const disabled = Boolean(props.disabled);
            return normalize({
                dir: api.dir,
                "data-state":
                    checked === undefined
                        ? undefined
                        : checked
                          ? "checked"
                          : "unchecked",
                "data-disabled": dataAttr(disabled),
                "data-scope": "menu",
                "data-part": "item-text",
            });
        },

        getTriggerItemProps(childApi: MenuWebApi) {
            const triggerId = childApi.triggerId;
            const childCtrl = controllers.get(childApi.service.refs);
            const highlighted = api.highlightedValue === triggerId;
            const handlers = itemInteractionHandlers({
                service: service.refs,
                key: triggerId,
                disabled: false,
                getSource: () => itemInteractionSource?.(triggerId),
            });
            return normalize({
                id: triggerId,
                role: "menuitem",
                dir: api.dir,
                "aria-haspopup": "menu",
                "aria-expanded": childApi.open,
                "aria-controls": childApi.contentId,
                "data-state": childApi.open ? "open" : "closed",
                "data-highlighted": dataAttr(highlighted),
                "data-value": triggerId,
                "data-ownedby": api.contentId,
                "data-scope": "menu",
                "data-part": "trigger-item",
                ref: childCtrl?.setTriggerEl,
                ...handlers,
                onFocus(event: FocusEvent) {
                    (
                        handlers.onFocus as
                            | ((e: FocusEvent) => void)
                            | undefined
                    )?.(event);
                    if (api.highlightedValue !== triggerId) {
                        api.setHighlightedValue(triggerId);
                    }
                },
                onPointerMove(event: PointerEvent) {
                    if (
                        ctrl.intentSubmenu &&
                        ctrl.intentSubmenu !== childApi.service &&
                        isMovingTowardSubmenu(event)
                    ) {
                        return;
                    }
                    ctrl.intentPolygon = null;
                    ctrl.intentSubmenu = null;
                    closeOpenChildrenExcept(childApi.service);
                    if (api.highlightedValue !== triggerId) {
                        api.setHighlightedValue(triggerId);
                    }
                    if (!childApi.open) {
                        childApi.service.send({ type: "OPEN" });
                        childCtrl?.sync();
                    }
                },
                onPointerLeave(event: PointerEvent) {
                    if (
                        childApi.service.state.hasTag("open") &&
                        childCtrl?.contentEl
                    ) {
                        const rect =
                            childCtrl.contentEl.getBoundingClientRect();
                        if (rect.width > 0 || rect.height > 0) {
                            ctrl.intentPolygon = getIntentPolygon(
                                { x: event.clientX, y: event.clientY },
                                rect,
                                childApi.currentPlacement,
                            );
                            ctrl.intentSubmenu = childApi.service;
                        }
                    }
                },
                onClick(event: MouseEvent) {
                    if (event.defaultPrevented) return;
                    if (!childApi.open) {
                        childApi.service.send({ type: "OPEN" });
                        childCtrl?.sync();
                    }
                },
            });
        },
    };
}
