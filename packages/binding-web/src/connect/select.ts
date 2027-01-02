// Web DOM connector for @pureform/machines/select.
// Maps the platform-agnostic select FSM onto ARIA combobox/listbox DOM props.

import type {
    PointerKind,
    PressOrigin,
} from "@pureform/binding-core/interaction";
import * as select from "@pureform/machines/select";

import type { WebNormalizeProps } from "./button";
import {
    registerOverlayLayer,
    trackFloatingPosition,
    type OverlayPlacement,
} from "./overlay-dom";

export interface SelectWebApi<T = unknown> extends select.Api<T> {
    getRootProps(): Record<string, unknown>;
    getLabelProps(): Record<string, unknown>;
    getControlProps(): Record<string, unknown>;
    getTriggerProps(): Record<string, unknown>;
    getClearTriggerProps(): Record<string, unknown>;
    getValueTextProps(): Record<string, unknown>;
    getIndicatorProps(): Record<string, unknown>;
    getPositionerProps(): Record<string, unknown>;
    getContentProps(): Record<string, unknown>;
    getListProps(): Record<string, unknown>;
    getHiddenSelectProps(): Record<string, unknown>;
    getItemGroupProps(props: {
        readonly id: string;
        readonly labelled?: boolean | undefined;
    }): Record<string, unknown>;
    getItemGroupLabelProps(props: {
        readonly htmlFor: string;
    }): Record<string, unknown>;
    getItemProps(props: select.ItemProps<T>): Record<string, unknown>;
    getItemTextProps(props: { readonly item: T }): Record<string, unknown>;
    getItemIndicatorProps(props: { readonly item: T }): Record<string, unknown>;
}

const VISUALLY_HIDDEN_STYLE: Record<string, string | number> = {
    border: 0,
    clip: "rect(0 0 0 0)",
    height: "1px",
    margin: "-1px",
    overflow: "hidden",
    padding: 0,
    position: "absolute",
    width: "1px",
    whiteSpace: "nowrap",
    wordWrap: "normal",
};

function pointerKindOf(pointerType: string | undefined): PointerKind {
    if (pointerType === "touch" || pointerType === "pen") return pointerType;
    return "mouse";
}

function originOf(event: { clientX?: number; clientY?: number }): PressOrigin {
    if (
        typeof event.clientX === "number" &&
        typeof event.clientY === "number"
    ) {
        return { x: event.clientX, y: event.clientY };
    }
    return "center";
}

function isPrintableKey(event: {
    key: string;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
}): boolean {
    return (
        event.key.length === 1 &&
        event.key !== " " &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
    );
}

interface SelectDomController {
    service: select.Service<unknown>;
    controlEl: HTMLElement | null;
    triggerEl: HTMLElement | null;
    positionerEl: HTMLElement | null;
    contentEl: HTMLElement | null;
    stopLayer: (() => void) | null;
    stopPositioning: (() => void) | null;
    setControlEl: (el: HTMLElement | null) => void;
    setTriggerEl: (el: HTMLElement | null) => void;
    setPositionerEl: (el: HTMLElement | null) => void;
    setContentEl: (el: HTMLElement | null) => void;
    reposition: (overrides?: Partial<select.PositioningOptions>) => void;
    sync: () => void;
}

const selectControllers = new WeakMap<object, SelectDomController>();

function getSelectController<T>(
    service: select.Service<T>,
): SelectDomController {
    const key = service.refs as object;
    let ctrl = selectControllers.get(key);
    if (!ctrl) {
        const teardown = () => {
            ctrl!.stopLayer?.();
            ctrl!.stopLayer = null;
            ctrl!.stopPositioning?.();
            ctrl!.stopPositioning = null;
        };

        const startPositioning = (
            overrides?: Partial<select.PositioningOptions>,
        ) => {
            const srv = ctrl!.service;
            if (srv.host.position) return;
            ctrl!.stopPositioning?.();
            ctrl!.stopPositioning = null;
            if (!srv.state.hasTag("open")) return;
            if (!ctrl!.triggerEl || !ctrl!.positionerEl) return;
            const positioning = {
                ...srv.prop("positioning"),
                ...overrides,
            };
            ctrl!.stopPositioning = trackFloatingPosition(
                {
                    getAnchor: () => ctrl!.triggerEl,
                    getPositioner: () => ctrl!.positionerEl,
                    getContent: () => ctrl!.contentEl,
                    onPlacementChange(placement: OverlayPlacement) {
                        if (srv.context.get("currentPlacement") !== placement) {
                            srv.context.set("currentPlacement", placement);
                        }
                    },
                },
                {
                    placement: positioning.placement ?? "bottom-start",
                    dir: srv.prop("dir"),
                    gutter: positioning.gutter ?? positioning.offset ?? 4,
                    strategy: positioning.strategy ?? "fixed",
                    sameWidth: positioning.sameWidth ?? true,
                    fitViewport: positioning.fitViewport,
                    overflowPadding: positioning.overflowPadding,
                    flip: positioning.flip,
                    shift: positioning.shift,
                },
            );
        };

        const sync = () => {
            const srv = ctrl!.service;
            if (!srv.state.hasTag("open")) {
                teardown();
                return;
            }
            if (
                !srv.host.position &&
                ctrl!.triggerEl &&
                ctrl!.positionerEl &&
                !ctrl!.stopPositioning
            ) {
                startPositioning();
            }
            if (!srv.host.dismissLayer && ctrl!.contentEl && !ctrl!.stopLayer) {
                const doc = ctrl!.contentEl.ownerDocument;
                let restoreFocus = false;
                ctrl!.stopLayer = registerOverlayLayer(doc, {
                    getContent: () => ctrl!.contentEl,
                    getExcludeElements: () =>
                        [ctrl!.triggerEl, ctrl!.controlEl].filter(
                            (e): e is HTMLElement => e !== null,
                        ),
                    getPersistentElements: () => srv.prop("persistentElements"),
                    closeOnEscape: () => true,
                    closeOnInteractOutside: () => true,
                    blockOutsidePointer: () => false,
                    onEscapeKeyDown() {
                        restoreFocus = true;
                    },
                    onPointerDownOutside(event) {
                        restoreFocus = false;
                        srv.prop("onPointerDownOutside")?.(event);
                    },
                    onFocusOutside(event) {
                        restoreFocus = false;
                        srv.prop("onFocusOutside")?.(event);
                    },
                    onInteractOutside(event) {
                        restoreFocus = false;
                        srv.prop("onInteractOutside")?.(event);
                    },
                    onRequestDismiss(event) {
                        srv.prop("onRequestDismiss")?.(event);
                    },
                    onDismiss() {
                        srv.send({ type: "CLOSE", restoreFocus });
                        ctrl!.sync();
                    },
                });
            }
        };

        ctrl = {
            service: service as select.Service<unknown>,
            controlEl: null,
            triggerEl: null,
            positionerEl: null,
            contentEl: null,
            stopLayer: null,
            stopPositioning: null,
            setControlEl(el) {
                if (ctrl!.controlEl === el) return;
                ctrl!.controlEl = el;
                sync();
            },
            setTriggerEl(el) {
                if (ctrl!.triggerEl === el) return;
                ctrl!.triggerEl = el;
                if (ctrl!.stopPositioning) {
                    ctrl!.stopPositioning();
                    ctrl!.stopPositioning = null;
                }
                sync();
            },
            setPositionerEl(el) {
                if (ctrl!.positionerEl === el) return;
                ctrl!.positionerEl = el;
                if (ctrl!.stopPositioning) {
                    ctrl!.stopPositioning();
                    ctrl!.stopPositioning = null;
                }
                sync();
            },
            setContentEl(el) {
                if (ctrl!.contentEl === el) return;
                ctrl!.contentEl = el;
                if (ctrl!.stopLayer) {
                    ctrl!.stopLayer();
                    ctrl!.stopLayer = null;
                }
                sync();
                if (el !== null) {
                    const svc = ctrl!.service;
                    const highlighted = svc.context.get("highlightedValue");
                    if (
                        !svc.prop("scrollToIndexFn") &&
                        svc.state.hasTag("open") &&
                        highlighted !== null &&
                        selectLastScrolledHighlight.get(svc.refs) !==
                            highlighted
                    ) {
                        const ids = svc.prop("ids");
                        const id = svc.prop("id");
                        const itemId =
                            ids?.item?.(highlighted) ??
                            `select:${id}:option:${highlighted}`;
                        if (scrollSelectItemWithinContainer(el, itemId)) {
                            selectLastScrolledHighlight.set(
                                svc.refs,
                                highlighted,
                            );
                        }
                    }
                }
            },
            reposition: startPositioning,
            sync,
        };
        selectControllers.set(key, ctrl);
    }
    ctrl.service = service as select.Service<unknown>;
    ctrl.sync();
    return ctrl;
}

const selectLastScrolledHighlight = new WeakMap<object, string | null>();

function scrollSelectItemWithinContainer(
    container: HTMLElement | null,
    itemId: string,
): boolean {
    if (!container) return false;
    const item = container.ownerDocument.getElementById(itemId);
    if (!item || !container.contains(item)) return false;
    const containerRect = container.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    const visibleTop = containerRect.top + container.clientTop;
    const visibleBottom = visibleTop + container.clientHeight;
    const visibleLeft = containerRect.left + container.clientLeft;
    const visibleRight = visibleLeft + container.clientWidth;
    if (itemRect.top < visibleTop) {
        container.scrollTop -= visibleTop - itemRect.top;
    } else if (itemRect.bottom > visibleBottom) {
        container.scrollTop += itemRect.bottom - visibleBottom;
    }
    if (itemRect.left < visibleLeft) {
        container.scrollLeft -= visibleLeft - itemRect.left;
    } else if (itemRect.right > visibleRight) {
        container.scrollLeft += itemRect.right - visibleRight;
    }
    return true;
}

/** Connects a running select service to web DOM/ARIA prop getters. */
export function connectSelectWeb<T = unknown>(
    service: select.Service<T>,
    normalize: WebNormalizeProps,
): SelectWebApi<T> {
    const api = select.createApi(service);
    const ctrl = getSelectController(service);
    const id = service.prop("id");
    const dir = service.prop("dir");
    const ids = service.prop("ids");
    const translations = service.prop("translations");

    const rootId = ids?.root ?? `select:${id}`;
    const controlId = ids?.control ?? `select:${id}:control`;
    const labelId = ids?.label ?? `select:${id}:label`;
    const triggerId = ids?.trigger ?? `select:${id}:trigger`;
    const clearTriggerId = ids?.clearTrigger ?? `select:${id}:clear-trigger`;
    const positionerId = ids?.positioner ?? `select:${id}:positioner`;
    const contentId = ids?.content ?? `select:${id}:content`;
    const listId = ids?.list ?? `select:${id}:list`;
    const hiddenSelectId = ids?.hiddenSelect ?? `select:${id}:select`;
    const itemId = (value: string) =>
        ids?.item?.(value) ?? `select:${id}:option:${value}`;
    const itemGroupId = (groupId: string) =>
        ids?.itemGroup?.(groupId) ?? `select:${id}:optgroup:${groupId}`;
    const itemGroupLabelId = (groupId: string) =>
        ids?.itemGroupLabel?.(groupId) ??
        `select:${id}:optgroup-label:${groupId}`;

    const lastScrolledKey = service.refs;
    const lastScrolled =
        selectLastScrolledHighlight.get(lastScrolledKey) ?? null;
    if (api.highlightedValue === null) {
        selectLastScrolledHighlight.set(lastScrolledKey, null);
    } else if (api.highlightedValue !== lastScrolled) {
        if (service.prop("scrollToIndexFn")) {
            selectLastScrolledHighlight.set(
                lastScrolledKey,
                api.highlightedValue,
            );
        } else if (
            api.open &&
            scrollSelectItemWithinContainer(
                ctrl.contentEl,
                itemId(api.highlightedValue),
            )
        ) {
            selectLastScrolledHighlight.set(
                lastScrolledKey,
                api.highlightedValue,
            );
        }
    }

    const dataAttr = (cond: boolean) => (cond ? "" : undefined);

    return {
        ...api,

        reposition(options) {
            api.reposition(options);
            ctrl.reposition(options);
        },

        getRootProps() {
            return normalize({
                id: rootId,
                dir,
                "data-scope": "select",
                "data-part": "root",
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
            });
        },

        getLabelProps() {
            return normalize({
                id: labelId,
                htmlFor: hiddenSelectId,
                dir,
                "data-scope": "select",
                "data-part": "label",
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
                "data-required": dataAttr(api.required),
                onClick(event: { preventDefault(): void }) {
                    event.preventDefault();
                    if (!api.disabled) {
                        service.host.focus?.focus("trigger");
                    }
                },
            });
        },

        getControlProps() {
            return normalize({
                id: controlId,
                dir,
                "data-scope": "select",
                "data-part": "control",
                "data-state": api.open ? "open" : "closed",
                "data-focus": dataAttr(api.focused),
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
                ref: ctrl.setControlEl,
            });
        },

        getTriggerProps() {
            return normalize({
                id: triggerId,
                type: "button",
                role: "combobox",
                dir,
                disabled: api.disabled,
                "aria-controls": contentId,
                "aria-expanded": api.open,
                "aria-haspopup": "listbox",
                "aria-labelledby": labelId,
                "aria-invalid": api.invalid || undefined,
                "aria-required": api.required || undefined,
                "aria-readonly": api.readOnly || undefined,
                "data-scope": "select",
                "data-part": "trigger",
                "data-state": api.open ? "open" : "closed",
                "data-placeholder-shown": dataAttr(api.empty),
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
                "data-focus": dataAttr(api.focused),
                "data-placement": api.currentPlacement,
                ref: ctrl.setTriggerEl,
                onClick() {
                    service.send({ type: "TRIGGER.CLICK" });
                },
                onFocus() {
                    service.send({ type: "TRIGGER.FOCUS" });
                },
                onBlur() {
                    service.send({ type: "TRIGGER.BLUR" });
                },
                onKeyDown(event: {
                    key: string;
                    ctrlKey?: boolean;
                    metaKey?: boolean;
                    altKey?: boolean;
                    defaultPrevented?: boolean;
                    preventDefault(): void;
                }) {
                    if (event.defaultPrevented || api.disabled || api.readOnly)
                        return;
                    switch (event.key) {
                        case "ArrowDown":
                            event.preventDefault();
                            service.send({ type: "TRIGGER.ARROW_DOWN" });
                            break;
                        case "ArrowUp":
                            event.preventDefault();
                            service.send({ type: "TRIGGER.ARROW_UP" });
                            break;
                        case "ArrowLeft":
                            event.preventDefault();
                            service.send({ type: "TRIGGER.ARROW_LEFT" });
                            break;
                        case "ArrowRight":
                            event.preventDefault();
                            service.send({ type: "TRIGGER.ARROW_RIGHT" });
                            break;
                        case "Home":
                            event.preventDefault();
                            service.send({ type: "TRIGGER.HOME" });
                            break;
                        case "End":
                            event.preventDefault();
                            service.send({ type: "TRIGGER.END" });
                            break;
                        case "Enter":
                        case " ":
                            event.preventDefault();
                            service.send({ type: "TRIGGER.CLICK" });
                            break;
                        case "Escape":
                            if (api.open) {
                                event.preventDefault();
                                service.send({
                                    type: "CLOSE",
                                    restoreFocus: true,
                                });
                            }
                            break;
                        default:
                            if (isPrintableKey(event)) {
                                event.preventDefault();
                                service.send({
                                    type: "TRIGGER.TYPEAHEAD",
                                    key: event.key,
                                });
                            }
                            break;
                    }
                },
            });
        },

        getClearTriggerProps() {
            return normalize({
                id: clearTriggerId,
                type: "button",
                dir,
                hidden: !api.hasSelectedItems,
                disabled: api.disabled,
                "aria-label": translations?.clearTriggerLabel ?? "Clear value",
                "data-scope": "select",
                "data-part": "clear-trigger",
                "data-invalid": dataAttr(api.invalid),
                onClick(event: {
                    defaultPrevented?: boolean;
                    stopPropagation?: () => void;
                }) {
                    if (event.defaultPrevented || api.disabled || api.readOnly)
                        return;
                    event.stopPropagation?.();
                    api.clearValue();
                },
            });
        },

        getValueTextProps() {
            return normalize({
                dir,
                "data-scope": "select",
                "data-part": "value-text",
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-focus": dataAttr(api.focused),
            });
        },

        getIndicatorProps() {
            return normalize({
                dir,
                "aria-hidden": true,
                "data-scope": "select",
                "data-part": "indicator",
                "data-state": api.open ? "open" : "closed",
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
            });
        },

        getPositionerProps() {
            return normalize({
                id: positionerId,
                dir,
                "data-scope": "select",
                "data-part": "positioner",
                style: api.positionStyle,
                ref: ctrl.setPositionerEl,
            });
        },

        getContentProps() {
            return normalize({
                id: contentId,
                role: "listbox",
                dir,
                tabIndex: 0,
                hidden: !api.open,
                "aria-labelledby": labelId,
                "aria-multiselectable": api.multiple || undefined,
                "aria-activedescendant":
                    api.highlightedValue !== null
                        ? itemId(api.highlightedValue)
                        : undefined,
                "data-scope": "select",
                "data-part": "content",
                "data-state": api.open ? "open" : "closed",
                "data-placement": api.currentPlacement,
                "data-activedescendant":
                    api.highlightedValue !== null
                        ? itemId(api.highlightedValue)
                        : undefined,
                ref: ctrl.setContentEl,
                onPointerLeave() {
                    service.send({ type: "ITEM.POINTER_LEAVE" });
                },
                onKeyDown(event: {
                    key: string;
                    ctrlKey?: boolean;
                    metaKey?: boolean;
                    altKey?: boolean;
                    defaultPrevented?: boolean;
                    preventDefault(): void;
                }) {
                    if (event.defaultPrevented) return;
                    switch (event.key) {
                        case "ArrowDown":
                            event.preventDefault();
                            service.send({ type: "CONTENT.ARROW_DOWN" });
                            break;
                        case "ArrowUp":
                            event.preventDefault();
                            service.send({ type: "CONTENT.ARROW_UP" });
                            break;
                        case "Home":
                            event.preventDefault();
                            service.send({ type: "CONTENT.HOME" });
                            break;
                        case "End":
                            event.preventDefault();
                            service.send({ type: "CONTENT.END" });
                            break;
                        case "Enter":
                            event.preventDefault();
                            service.send({ type: "CONTENT.ENTER" });
                            break;
                        case " ":
                            event.preventDefault();
                            service.send({ type: "CONTENT.SPACE" });
                            break;
                        case "Escape":
                            event.preventDefault();
                            service.send({
                                type: "CLOSE",
                                restoreFocus: true,
                            });
                            break;
                        case "Tab":
                            service.send({ type: "CONTENT.TAB" });
                            break;
                        default:
                            if (isPrintableKey(event)) {
                                event.preventDefault();
                                service.send({
                                    type: "CONTENT.TYPEAHEAD",
                                    key: event.key,
                                });
                            }
                            break;
                    }
                },
            });
        },

        getListProps() {
            return normalize({
                id: listId,
                role: "listbox",
                dir,
                tabIndex: 0,
                "aria-labelledby": labelId,
                "aria-multiselectable": api.multiple || undefined,
                "aria-activedescendant":
                    api.highlightedValue !== null
                        ? itemId(api.highlightedValue)
                        : undefined,
                "data-scope": "select",
                "data-part": "list",
                "data-state": api.open ? "open" : "closed",
                "data-empty": dataAttr(api.empty),
            });
        },

        getHiddenSelectProps() {
            return normalize({
                id: hiddenSelectId,
                name: service.prop("name"),
                form: service.prop("form"),
                multiple: api.multiple || undefined,
                disabled: api.disabled,
                required: api.required,
                autoComplete: service.prop("autoComplete"),
                tabIndex: -1,
                "aria-hidden": true,
                "data-scope": "select",
                "data-part": "hidden-select",
                value: api.multiple ? api.value : (api.value[0] ?? ""),
                style: VISUALLY_HIDDEN_STYLE,
                onChange(event: {
                    currentTarget: {
                        value: string;
                        selectedIndex: number;
                        options: ArrayLike<{
                            value: string;
                            selected: boolean;
                        }>;
                        selectedOptions: ArrayLike<{ value: string }>;
                    };
                }) {
                    const target = event.currentTarget;
                    const selected = Array.from(target.selectedOptions).map(
                        (option) => option.value,
                    );
                    service.send({ type: "VALUE.SET", value: selected });
                    const effective = service.context.get("value");
                    if (effective.length === 0) {
                        target.selectedIndex = -1;
                    } else if (!api.multiple) {
                        target.value = effective[0] ?? "";
                    } else {
                        const effectiveSet = new Set(effective);
                        for (let i = 0; i < target.options.length; i++) {
                            const option = target.options[i];
                            if (option) {
                                option.selected = effectiveSet.has(
                                    option.value,
                                );
                            }
                        }
                    }
                },
            });
        },

        getItemGroupProps({ id: groupId, labelled }) {
            return normalize({
                id: itemGroupId(groupId),
                role: "group",
                dir,
                "aria-labelledby":
                    labelled === false ? undefined : itemGroupLabelId(groupId),
                "data-scope": "select",
                "data-part": "item-group",
                "data-disabled": dataAttr(api.disabled),
            });
        },

        getItemGroupLabelProps({ htmlFor }) {
            return normalize({
                id: itemGroupLabelId(htmlFor),
                role: "presentation",
                dir,
                "data-scope": "select",
                "data-part": "item-group-label",
            });
        },

        getItemProps({ item, persistFocus }) {
            const state = api.getItemState({ item });
            return normalize({
                id: itemId(state.value),
                role: "option",
                dir,
                "aria-selected": state.selected,
                "aria-disabled": state.disabled || undefined,
                "data-scope": "select",
                "data-part": "item",
                "data-value": state.value,
                "data-state": state.selected ? "checked" : "unchecked",
                "data-highlighted": dataAttr(state.highlighted),
                "data-disabled": dataAttr(state.disabled),
                ref(el: HTMLElement | null) {
                    if (
                        el !== null &&
                        !service.prop("scrollToIndexFn") &&
                        service.state.hasTag("open") &&
                        service.context.get("highlightedValue") ===
                            state.value &&
                        selectLastScrolledHighlight.get(service.refs) !==
                            state.value &&
                        scrollSelectItemWithinContainer(
                            ctrl.contentEl,
                            itemId(state.value),
                        )
                    ) {
                        selectLastScrolledHighlight.set(
                            service.refs,
                            state.value,
                        );
                    }
                },
                onPointerMove() {
                    if (state.disabled) return;
                    service.send({
                        type: "ITEM.POINTER_MOVE",
                        value: state.value,
                    });
                },
                onPointerDown(event: {
                    button?: number;
                    pointerType?: string;
                    clientX?: number;
                    clientY?: number;
                    currentTarget?: unknown;
                    preventDefault(): void;
                }) {
                    if (state.disabled || api.readOnly) return;
                    if (event.button !== undefined && event.button !== 0)
                        return;
                    if (persistFocus !== false) {
                        event.preventDefault();
                    }
                    service.send({
                        type: "ITEM.PRESS.START",
                        value: state.value,
                        origin: originOf(event),
                        pointer: pointerKindOf(event.pointerType),
                        target: event.currentTarget,
                    });
                },
                onClick() {
                    if (state.disabled || api.readOnly) return;
                    service.send({ type: "ITEM.CLICK", value: state.value });
                },
            });
        },

        getItemTextProps({ item }) {
            const state = api.getItemState({ item });
            return normalize({
                "data-scope": "select",
                "data-part": "item-text",
                "data-state": state.selected ? "checked" : "unchecked",
                "data-disabled": dataAttr(state.disabled),
                "data-highlighted": dataAttr(state.highlighted),
            });
        },

        getItemIndicatorProps({ item }) {
            const state = api.getItemState({ item });
            return normalize({
                "aria-hidden": true,
                hidden: !state.selected,
                "data-scope": "select",
                "data-part": "item-indicator",
                "data-state": state.selected ? "checked" : "unchecked",
            });
        },
    };
}

/** Scrolls the active option inside a select listbox into view without scrolling the page. */
export function scrollHighlightedOptionIntoView(
    content: HTMLElement | null,
): void {
    if (!content) return;
    const activeId = content.getAttribute("aria-activedescendant");
    if (!activeId) return;
    const item = content.ownerDocument.getElementById(activeId);
    if (!item || !content.contains(item)) return;
    const contentRect = content.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    if (itemRect.top < contentRect.top) {
        content.scrollTop -= contentRect.top - itemRect.top;
    } else if (itemRect.bottom > contentRect.bottom) {
        content.scrollTop += itemRect.bottom - contentRect.bottom;
    }
}
