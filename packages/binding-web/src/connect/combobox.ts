// Web DOM connector for @pureform/machines/combobox.
// Maps the platform-agnostic combobox FSM onto ARIA combobox/listbox DOM props,
// floating positioning, outside-dismiss layering (when !disableLayer), and
// per-item pointer & keyboard interaction emitters.

import * as combobox from "@pureform/machines/combobox";
import { allocatePressId } from "@pureform/machines/interaction";

import type { WebNormalizeProps } from "./button";
import {
    endItemInteractions,
    itemInteractionHandlers,
} from "./item-interaction";
import {
    registerOverlayLayer,
    trackFloatingPosition,
    type OverlayPlacement,
} from "./overlay-dom";

const identityNormalize: WebNormalizeProps = (props) => props;

export interface ComboboxWebApi<T = unknown> extends combobox.Api<T> {
    readonly service: combobox.Service<T>;
    readonly focus: () => void;
    readonly getRootProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
    readonly getControlProps: () => Record<string, unknown>;
    readonly getInputProps: () => Record<string, unknown>;
    readonly getTriggerProps: () => Record<string, unknown>;
    readonly getClearTriggerProps: () => Record<string, unknown>;
    readonly getPositionerProps: () => Record<string, unknown>;
    readonly getContentProps: () => Record<string, unknown>;
    readonly getItemGroupProps: (props: {
        readonly id: string;
        readonly labelled?: boolean | undefined;
    }) => Record<string, unknown>;
    readonly getItemGroupLabelProps: (props: {
        readonly htmlFor: string;
    }) => Record<string, unknown>;
    readonly getItemProps: (
        props: combobox.ComboboxItemProps<T>,
    ) => Record<string, unknown>;
    readonly getItemTextProps: (
        props: combobox.ComboboxItemProps<T>,
    ) => Record<string, unknown>;
    readonly getItemIndicatorProps: (
        props: combobox.ComboboxItemProps<T>,
    ) => Record<string, unknown>;
}

const dataAttr = (value: boolean | undefined): "" | undefined =>
    value ? "" : undefined;

interface ComboboxDomController {
    service: combobox.Service<unknown>;
    controlEl: HTMLElement | null;
    inputEl: HTMLInputElement | null;
    positionerEl: HTMLElement | null;
    contentEl: HTMLElement | null;
    stopPositioning: (() => void) | null;
    stopLayer: (() => void) | null;
    setControlEl: (el: HTMLElement | null) => void;
    setInputEl: (el: HTMLInputElement | null) => void;
    setPositionerEl: (el: HTMLElement | null) => void;
    setContentEl: (el: HTMLElement | null) => void;
    sync: () => void;
}

const controllers = new WeakMap<object, ComboboxDomController>();

function getController<T>(service: combobox.Service<T>): ComboboxDomController {
    const key = service.refs as object;
    let ctrl = controllers.get(key);
    if (!ctrl) {
        const teardownOverlay = () => {
            ctrl!.stopPositioning?.();
            ctrl!.stopPositioning = null;
            ctrl!.stopLayer?.();
            ctrl!.stopLayer = null;
        };

        const teardown = () => {
            endItemInteractions(ctrl!.service.refs);
            teardownOverlay();
        };

        let lastPositioningKey = "";

        const positioningKeyFor = (srv: combobox.Service<unknown>): string => {
            const p = srv.prop("positioning");
            return [
                p.placement ?? "bottom-start",
                srv.prop("dir"),
                p.gutter ?? p.offset ?? 4,
                p.strategy ?? "absolute",
                p.sameWidth ?? "",
                p.flip ?? "",
                p.shift ?? "",
            ].join("|");
        };

        const sync = () => {
            const srv = ctrl!.service;
            const open = srv.state.hasTag("open");
            const disableLayer = srv.prop("disableLayer");

            if (!open) {
                teardown();
                return;
            }
            if (srv.prop("disabled")) {
                endItemInteractions(srv.refs);
            }
            if (disableLayer) {
                teardownOverlay();
                return;
            }

            if (ctrl!.controlEl && ctrl!.positionerEl) {
                const nextKey = positioningKeyFor(srv);
                if (ctrl!.stopPositioning && nextKey !== lastPositioningKey) {
                    ctrl!.stopPositioning();
                    ctrl!.stopPositioning = null;
                }
                if (!ctrl!.stopPositioning) {
                    const positioning = srv.prop("positioning");
                    lastPositioningKey = nextKey;
                    ctrl!.stopPositioning = trackFloatingPosition(
                        {
                            getAnchor: () => ctrl!.controlEl,
                            getPositioner: () => ctrl!.positionerEl,
                            getContent: () => ctrl!.contentEl,
                            onPlacementChange(placement: OverlayPlacement) {
                                if (
                                    srv.context.get("currentPlacement") !==
                                    placement
                                ) {
                                    srv.send({
                                        type: "PLACEMENT.SET",
                                        placement,
                                    });
                                }
                            },
                        },
                        {
                            placement: positioning.placement ?? "bottom-start",
                            dir: srv.prop("dir"),
                            gutter:
                                positioning.gutter ?? positioning.offset ?? 4,
                            strategy: positioning.strategy ?? "absolute",
                            sameWidth: positioning.sameWidth,
                            flip: positioning.flip,
                            shift: positioning.shift,
                        },
                    );
                }
            }

            if (ctrl!.contentEl && !ctrl!.stopLayer) {
                const doc = ctrl!.contentEl.ownerDocument;
                let dismissReason: "escape-key" | "interact-outside" =
                    "interact-outside";
                ctrl!.stopLayer = registerOverlayLayer(doc, {
                    getContent: () => ctrl!.contentEl,
                    getExcludeElements: () =>
                        [ctrl!.controlEl, ctrl!.inputEl].filter(
                            (e): e is HTMLElement => e !== null,
                        ),
                    closeOnEscape: () => true,
                    closeOnInteractOutside: () => true,
                    blockOutsidePointer: () => false,
                    onEscapeKeyDown() {
                        dismissReason = "escape-key";
                    },
                    onInteractOutside() {
                        dismissReason = "interact-outside";
                    },
                    onDismiss() {
                        srv.send({
                            type: "CLOSE",
                            reason: dismissReason,
                        });
                        ctrl!.sync();
                    },
                });
            }
        };

        ctrl = {
            service: service as combobox.Service<unknown>,
            controlEl: null,
            inputEl: null,
            positionerEl: null,
            contentEl: null,
            stopPositioning: null,
            stopLayer: null,
            setControlEl(el) {
                if (ctrl!.controlEl === el) return;
                ctrl!.controlEl = el;
                if (ctrl!.stopPositioning) {
                    ctrl!.stopPositioning();
                    ctrl!.stopPositioning = null;
                }
                sync();
            },
            setInputEl(el) {
                ctrl!.inputEl = el;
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
                if (el === null) {
                    endItemInteractions(ctrl!.service.refs);
                }
                sync();
            },
            sync,
        };
        controllers.set(key, ctrl);
    }
    ctrl.service = service as combobox.Service<unknown>;
    ctrl.sync();
    return ctrl;
}

function emitKeyboardPress<T>(
    service: combobox.Service<T>,
    value: string,
): void {
    const source = service.prop("itemInteractionSource")?.(value);
    if (!source) return;
    const id = allocatePressId();
    source.emit({
        type: "press",
        id,
        origin: "center",
        pointer: "keyboard",
    });
    source.emit({ type: "release", id });
}

/** Connects a running `@pureform/machines/combobox` service to web DOM/ARIA props. */
export function connectComboboxWeb<T = unknown>(
    service: combobox.Service<T>,
    normalize: WebNormalizeProps = identityNormalize,
): ComboboxWebApi<T> {
    const api = combobox.createApi(service);
    const ctrl = getController(service);
    const dataState = api.open ? "open" : "closed";
    const placement = api.currentPlacement;
    const disableLayer = service.prop("disableLayer");
    const itemInteractionSource = service.prop("itemInteractionSource");

    return {
        ...api,
        service,
        focus() {
            ctrl.inputEl?.focus();
        },

        setOpen(nextOpen, reason) {
            api.setOpen(nextOpen, reason);
            ctrl.sync();
        },

        getRootProps() {
            return normalize({
                id: api.rootId,
                dir: api.dir,
                "data-state": dataState,
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
                "data-scope": "combobox",
                "data-part": "root",
            });
        },

        getLabelProps() {
            return normalize({
                id: api.labelId,
                htmlFor: api.inputId,
                dir: api.dir,
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-required": dataAttr(api.required),
                "data-readonly": dataAttr(api.readOnly),
                "data-scope": "combobox",
                "data-part": "label",
            });
        },

        getControlProps() {
            return normalize({
                id: api.controlId,
                dir: api.dir,
                "data-state": dataState,
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
                "data-scope": "combobox",
                "data-part": "control",
                ref: ctrl.setControlEl,
            });
        },

        getInputProps() {
            const highlightedId =
                api.highlightedValue !== null
                    ? api.itemId(api.highlightedValue)
                    : undefined;
            return normalize({
                id: api.inputId,
                dir: api.dir,
                role: "combobox",
                type: "text",
                name: service.prop("name"),
                form: service.prop("form"),
                placeholder: service.prop("placeholder"),
                value: api.inputValue,
                disabled: api.disabled,
                readOnly: api.readOnly,
                required: api.required,
                autoComplete: "off",
                autoCorrect: "off",
                autoCapitalize: "none",
                spellCheck: false,
                "aria-autocomplete": "list",
                "aria-controls": api.contentId,
                "aria-expanded": api.open,
                "aria-haspopup": "listbox",
                "aria-activedescendant": highlightedId,
                "aria-invalid": api.invalid || undefined,
                "data-state": dataState,
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
                "data-scope": "combobox",
                "data-part": "input",
                ref: ctrl.setInputEl,
                onChange(event: { currentTarget: { value: string } }) {
                    service.send({
                        type: "INPUT.CHANGE",
                        value: event.currentTarget.value,
                    });
                    ctrl.sync();
                },
                onClick() {
                    if (
                        service.prop("openOnClick") &&
                        !api.open &&
                        !api.disabled &&
                        !api.readOnly
                    ) {
                        service.send({ type: "OPEN", reason: "input-click" });
                        ctrl.sync();
                    }
                },
                onBlur() {
                    service.send({ type: "INPUT.BLUR" });
                    if (!disableLayer) {
                        ctrl.sync();
                    }
                },
                onKeyDown(event: KeyboardEvent) {
                    const nativeEvent = (
                        event as KeyboardEvent & {
                            nativeEvent?: KeyboardEvent;
                        }
                    ).nativeEvent;
                    if (
                        event.defaultPrevented ||
                        event.isComposing ||
                        nativeEvent?.isComposing ||
                        event.keyCode === 229 ||
                        api.disabled ||
                        api.readOnly
                    ) {
                        return;
                    }
                    if (event.key === "ArrowDown") {
                        event.preventDefault();
                        if (!api.open && !service.prop("disableLayer")) {
                            service.send({
                                type: "OPEN",
                                reason: "input-click",
                            });
                            service.send({ type: "HIGHLIGHT.FIRST" });
                        } else {
                            service.send({ type: "HIGHLIGHT.NEXT" });
                        }
                        ctrl.sync();
                        return;
                    }
                    if (event.key === "ArrowUp") {
                        event.preventDefault();
                        if (!api.open && !service.prop("disableLayer")) {
                            service.send({
                                type: "OPEN",
                                reason: "input-click",
                            });
                            service.send({ type: "HIGHLIGHT.LAST" });
                        } else {
                            service.send({ type: "HIGHLIGHT.PREV" });
                        }
                        ctrl.sync();
                        return;
                    }
                    if (event.key === "Enter") {
                        const highlighted =
                            service.context.get("highlightedValue");
                        if (api.open && highlighted !== null) {
                            event.preventDefault();
                            emitKeyboardPress(service, highlighted);
                            service.send({
                                type: "ITEM.SELECT",
                                value: highlighted,
                            });
                            ctrl.sync();
                        }
                        return;
                    }
                    if (
                        event.key === "Escape" &&
                        api.open &&
                        !service.prop("disableLayer")
                    ) {
                        event.preventDefault();
                        service.send({
                            type: "CLOSE",
                            reason: "escape-key",
                        });
                        ctrl.sync();
                    }
                },
            });
        },

        getTriggerProps() {
            return normalize({
                id: api.triggerId,
                type: "button",
                tabIndex: -1,
                dir: api.dir,
                disabled: api.disabled,
                "aria-label": "Toggle suggestions",
                "aria-haspopup": "listbox",
                "aria-expanded": api.open,
                "aria-controls": api.contentId,
                "data-state": dataState,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-scope": "combobox",
                "data-part": "trigger",
                onPointerDown(event: PointerEvent) {
                    event.preventDefault();
                },
                onClick(event: MouseEvent) {
                    if (
                        event.defaultPrevented ||
                        api.disabled ||
                        api.readOnly
                    ) {
                        return;
                    }
                    service.send({ type: "TOGGLE" });
                    ctrl.sync();
                    ctrl.inputEl?.focus();
                },
            });
        },

        getClearTriggerProps() {
            return normalize({
                id: api.clearTriggerId,
                type: "button",
                tabIndex: -1,
                dir: api.dir,
                hidden: !api.inputValue && api.value.length === 0,
                disabled: api.disabled,
                "aria-label": "Clear value",
                "data-scope": "combobox",
                "data-part": "clear-trigger",
                onPointerDown(event: PointerEvent) {
                    event.preventDefault();
                },
                onClick(event: MouseEvent) {
                    if (
                        event.defaultPrevented ||
                        api.disabled ||
                        api.readOnly
                    ) {
                        return;
                    }
                    service.send({ type: "CLEAR" });
                    ctrl.inputEl?.focus();
                },
            });
        },

        getPositionerProps() {
            return normalize({
                id: api.positionerId,
                dir: api.dir,
                hidden: !api.open,
                "data-state": dataState,
                "data-placement": placement,
                "data-scope": "combobox",
                "data-part": "positioner",
                style: {
                    position:
                        service.prop("positioning").strategy ?? "absolute",
                },
                ref: ctrl.setPositionerEl,
            });
        },

        getContentProps() {
            return normalize({
                id: api.contentId,
                role: "listbox",
                tabIndex: -1,
                dir: api.dir,
                hidden: !api.open,
                "aria-labelledby": api.labelId,
                "data-state": dataState,
                "data-placement": placement,
                "data-scope": "combobox",
                "data-part": "content",
                ref: ctrl.setContentEl,
                onPointerDown(event: PointerEvent) {
                    // Keep focus on the input when interacting with the listbox.
                    event.preventDefault();
                },
            });
        },

        getItemGroupProps({
            id,
            labelled,
        }: {
            readonly id: string;
            readonly labelled?: boolean | undefined;
        }) {
            return normalize({
                id: api.itemGroupId(id),
                role: "group",
                dir: api.dir,
                "aria-labelledby":
                    labelled === false ? undefined : api.itemGroupLabelId(id),
                "data-scope": "combobox",
                "data-part": "item-group",
            });
        },

        getItemGroupLabelProps({ htmlFor }: { readonly htmlFor: string }) {
            return normalize({
                id: api.itemGroupLabelId(htmlFor),
                dir: api.dir,
                "data-scope": "combobox",
                "data-part": "item-group-label",
            });
        },

        getItemProps(props: combobox.ComboboxItemProps<T>) {
            const state = api.getItemState(props);
            const handlers = itemInteractionHandlers({
                service: service.refs,
                key: state.value,
                disabled: state.disabled,
                getSource: () => itemInteractionSource?.(state.value),
            });
            return normalize({
                id: api.itemId(state.value),
                role: "option",
                dir: api.dir,
                "aria-selected": state.selected,
                "aria-disabled": state.disabled || undefined,
                "data-state": state.selected ? "checked" : "unchecked",
                "data-highlighted": dataAttr(state.highlighted),
                "data-disabled": dataAttr(state.disabled),
                "data-value": state.value,
                "data-scope": "combobox",
                "data-part": "item",
                ...handlers,
                onPointerDown(event: PointerEvent) {
                    event.preventDefault();
                    (
                        handlers.onPointerDown as
                            | ((e: PointerEvent) => void)
                            | undefined
                    )?.(event);
                },
                onPointerMove() {
                    if (state.disabled) return;
                    if (api.highlightedValue !== state.value) {
                        service.send({
                            type: "ITEM.POINTER_MOVE",
                            value: state.value,
                        });
                    }
                },
                onPointerLeave() {
                    if (api.highlightedValue === state.value) {
                        service.send({ type: "ITEM.POINTER_LEAVE" });
                    }
                },
                onClick(event: MouseEvent) {
                    if (event.defaultPrevented || state.disabled) return;
                    service.send({ type: "ITEM.SELECT", value: state.value });
                    ctrl.sync();
                },
            });
        },

        getItemTextProps(props: combobox.ComboboxItemProps<T>) {
            const state = api.getItemState(props);
            return normalize({
                dir: api.dir,
                "data-state": state.selected ? "checked" : "unchecked",
                "data-disabled": dataAttr(state.disabled),
                "data-highlighted": dataAttr(state.highlighted),
                "data-scope": "combobox",
                "data-part": "item-text",
            });
        },

        getItemIndicatorProps(props: combobox.ComboboxItemProps<T>) {
            const state = api.getItemState(props);
            return normalize({
                dir: api.dir,
                "aria-hidden": true,
                hidden: !state.selected,
                "data-state": state.selected ? "checked" : "unchecked",
                "data-scope": "combobox",
                "data-part": "item-indicator",
            });
        },
    };
}
