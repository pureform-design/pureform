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
    readonly getTriggerProps: (
        props?: combobox.ComboboxTriggerProps,
    ) => Record<string, unknown>;
    readonly getClearTriggerProps: () => Record<string, unknown>;
    readonly getPositionerProps: () => Record<string, unknown>;
    readonly getContentProps: () => Record<string, unknown>;
    readonly getListProps: () => Record<string, unknown>;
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
    liveRegionEl: HTMLElement | null;
    lastAnnouncement: string | null;
    stopPositioning: (() => void) | null;
    stopLayer: (() => void) | null;
    setControlEl: (el: HTMLElement | null) => void;
    setInputEl: (el: HTMLInputElement | null) => void;
    setPositionerEl: (el: HTMLElement | null) => void;
    setContentEl: (el: HTMLElement | null) => void;
    reposition: (
        overrides?: Partial<combobox.ComboboxPositioningOptions>,
    ) => void;
    sync: () => void;
}

const controllers = new WeakMap<object, ComboboxDomController>();

function formatCountAnnouncement(
    count: number,
    translations: combobox.ComboboxTranslations | undefined,
): string {
    if (translations?.countAnnouncement) {
        return translations.countAnnouncement(count);
    }
    if (count === 0) {
        return translations?.noResultsAnnouncement ?? "No results found";
    }
    return `${count} ${count === 1 ? "result" : "results"} available`;
}

function getController<T>(service: combobox.Service<T>): ComboboxDomController {
    const key = service.refs as object;
    let ctrl = controllers.get(key);
    if (!ctrl) {
        const teardownLiveRegion = () => {
            if (ctrl!.liveRegionEl) {
                ctrl!.liveRegionEl.remove();
                ctrl!.liveRegionEl = null;
            }
            ctrl!.lastAnnouncement = null;
        };

        const teardownOverlay = () => {
            ctrl!.stopPositioning?.();
            ctrl!.stopPositioning = null;
            ctrl!.stopLayer?.();
            ctrl!.stopLayer = null;
        };

        const teardown = () => {
            endItemInteractions(ctrl!.service.refs);
            teardownOverlay();
            teardownLiveRegion();
        };

        let lastPositioningKey = "";

        const positioningKeyFor = (
            srv: combobox.Service<unknown>,
            overrides?: Partial<combobox.ComboboxPositioningOptions>,
        ): string => {
            const p = { ...srv.prop("positioning"), ...overrides };
            return [
                p.placement ?? "bottom-start",
                srv.prop("dir"),
                p.gutter ?? p.offset ?? 4,
                p.strategy ?? "absolute",
                p.sameWidth ?? "",
                p.fitViewport ?? "",
                p.overflowPadding ?? "",
                p.flip ?? "",
                p.shift ?? "",
            ].join("|");
        };

        let positioningOverrides:
            | Partial<combobox.ComboboxPositioningOptions>
            | undefined;

        const startPositioning = (
            overrides?: Partial<combobox.ComboboxPositioningOptions>,
        ) => {
            const srv = ctrl!.service;
            ctrl!.stopPositioning?.();
            ctrl!.stopPositioning = null;
            if (!srv.state.hasTag("open") || srv.prop("disableLayer")) return;
            if (!ctrl!.controlEl || !ctrl!.positionerEl) return;
            const effective = overrides ?? positioningOverrides;
            const positioning = { ...srv.prop("positioning"), ...effective };
            lastPositioningKey = positioningKeyFor(srv, effective);
            ctrl!.stopPositioning = trackFloatingPosition(
                {
                    getAnchor: () => ctrl!.controlEl,
                    getPositioner: () => ctrl!.positionerEl,
                    getContent: () => ctrl!.contentEl,
                    onPlacementChange(placement: OverlayPlacement) {
                        if (srv.context.get("currentPlacement") !== placement) {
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
                    gutter: positioning.gutter ?? positioning.offset ?? 4,
                    strategy: positioning.strategy ?? "absolute",
                    sameWidth: positioning.sameWidth,
                    fitViewport: positioning.fitViewport,
                    overflowPadding: positioning.overflowPadding,
                    flip: positioning.flip,
                    shift: positioning.shift,
                },
            );
        };

        const syncLiveRegion = (srv: combobox.Service<unknown>) => {
            const hostEl = ctrl!.contentEl ?? ctrl!.inputEl ?? ctrl!.controlEl;
            const doc = hostEl?.ownerDocument;
            if (!doc?.body) {
                teardownLiveRegion();
                return;
            }
            const count = srv.prop("collection").size;
            const announcement = formatCountAnnouncement(
                count,
                srv.prop("translations"),
            );
            if (ctrl!.lastAnnouncement === announcement && ctrl!.liveRegionEl) {
                return;
            }
            if (!ctrl!.liveRegionEl) {
                const region = doc.createElement("div");
                region.setAttribute("role", "status");
                region.setAttribute("aria-live", "polite");
                region.setAttribute("aria-atomic", "true");
                region.setAttribute("data-scope", "combobox");
                region.setAttribute("data-part", "live-region");
                Object.assign(region.style, {
                    position: "absolute",
                    width: "1px",
                    height: "1px",
                    padding: "0",
                    margin: "-1px",
                    overflow: "hidden",
                    clip: "rect(0, 0, 0, 0)",
                    whiteSpace: "nowrap",
                    border: "0",
                });
                doc.body.appendChild(region);
                ctrl!.liveRegionEl = region;
            }
            ctrl!.lastAnnouncement = announcement;
            ctrl!.liveRegionEl.textContent = announcement;
        };

        const sync = () => {
            const srv = ctrl!.service;
            const open = srv.state.hasTag("open");
            const disableLayer = srv.prop("disableLayer");

            if (!open) {
                positioningOverrides = undefined;
                teardown();
                return;
            }
            if (srv.prop("disabled")) {
                endItemInteractions(srv.refs);
            }

            syncLiveRegion(srv);

            if (disableLayer) {
                teardownOverlay();
                return;
            }

            if (ctrl!.controlEl && ctrl!.positionerEl) {
                const nextKey = positioningKeyFor(srv, positioningOverrides);
                if (ctrl!.stopPositioning && nextKey !== lastPositioningKey) {
                    ctrl!.stopPositioning();
                    ctrl!.stopPositioning = null;
                }
                if (!ctrl!.stopPositioning) {
                    startPositioning(positioningOverrides);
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
                    getPersistentElements: () => srv.prop("persistentElements"),
                    closeOnEscape: () => true,
                    closeOnInteractOutside: () => true,
                    blockOutsidePointer: () => false,
                    onEscapeKeyDown() {
                        dismissReason = "escape-key";
                    },
                    onPointerDownOutside(event) {
                        dismissReason = "interact-outside";
                        srv.prop("onPointerDownOutside")?.(event);
                    },
                    onFocusOutside(event) {
                        dismissReason = "interact-outside";
                        srv.prop("onFocusOutside")?.(event);
                    },
                    onInteractOutside(event) {
                        dismissReason = "interact-outside";
                        srv.prop("onInteractOutside")?.(event);
                    },
                    onRequestDismiss(event) {
                        srv.prop("onRequestDismiss")?.(event);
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
            liveRegionEl: null,
            lastAnnouncement: null,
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
                const prev = ctrl!.inputEl;
                ctrl!.inputEl = el;
                if (
                    el &&
                    el !== prev &&
                    ctrl!.service.prop("autoFocus") &&
                    !ctrl!.service.prop("disabled")
                ) {
                    if (el.isConnected) {
                        el.focus();
                    } else {
                        queueMicrotask(() => {
                            if (ctrl!.inputEl === el && el.isConnected) {
                                el.focus();
                            }
                        });
                    }
                }
                if (el === null && prev !== null) {
                    sync();
                }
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
                if (el !== null) {
                    const svc = ctrl!.service;
                    const highlighted = svc.context.get("highlightedValue");
                    if (
                        !svc.prop("scrollToIndexFn") &&
                        svc.state.hasTag("open") &&
                        highlighted !== null &&
                        comboboxLastScrolledHighlight.get(svc.refs) !==
                            highlighted
                    ) {
                        const itemId = combobox
                            .createApi(svc)
                            .itemId(highlighted);
                        if (scrollItemWithinContainer(el, itemId)) {
                            comboboxLastScrolledHighlight.set(
                                svc.refs,
                                highlighted,
                            );
                        }
                    }
                }
            },
            reposition(overrides) {
                positioningOverrides = overrides;
                startPositioning(overrides);
            },
            sync,
        };
        controllers.set(key, ctrl);
    }
    ctrl.service = service as combobox.Service<unknown>;
    ctrl.sync();
    return ctrl;
}

function scrollItemWithinContainer(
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

const comboboxLastScrolledHighlight = new WeakMap<object, string | null>();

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
    const translations = service.prop("translations");
    const inputBehavior = service.prop("inputBehavior");

    const lastScrolledKey = service.refs;
    const lastScrolled =
        comboboxLastScrolledHighlight.get(lastScrolledKey) ?? null;
    if (api.highlightedValue === null) {
        comboboxLastScrolledHighlight.set(lastScrolledKey, null);
    } else if (api.highlightedValue !== lastScrolled) {
        if (service.prop("scrollToIndexFn")) {
            comboboxLastScrolledHighlight.set(
                lastScrolledKey,
                api.highlightedValue,
            );
        } else if (
            api.open &&
            scrollItemWithinContainer(
                ctrl.contentEl,
                api.itemId(api.highlightedValue),
            )
        ) {
            comboboxLastScrolledHighlight.set(
                lastScrolledKey,
                api.highlightedValue,
            );
        }
    }

    const maybeNavigate = (
        itemValue: string,
        target?: Element | null,
        event?: Event,
    ) => {
        const navigate = service.prop("navigate");
        if (!navigate) return;
        const node =
            (target as HTMLElement | null | undefined) ??
            ctrl.contentEl?.ownerDocument.getElementById(
                api.itemId(itemValue),
            ) ??
            null;
        if (!node) return;
        const href = node.getAttribute("href");
        if (href) {
            event?.preventDefault();
            navigate({ value: itemValue, node, href });
        }
    };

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

        reposition(options) {
            api.reposition(options);
            ctrl.reposition(options);
        },

        getRootProps() {
            return normalize({
                id: api.rootId,
                dir: api.dir,
                "data-state": dataState,
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
                "data-loading": dataAttr(api.loading),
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
                "data-focus": dataAttr(api.focused),
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
                "data-loading": dataAttr(api.loading),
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
                autoFocus: service.prop("autoFocus") || undefined,
                autoComplete: "off",
                autoCorrect: "off",
                autoCapitalize: "none",
                spellCheck: false,
                "aria-autocomplete":
                    inputBehavior === "autocomplete" ? "both" : "list",
                "aria-controls": api.contentId,
                "aria-expanded": api.open,
                "aria-haspopup": "listbox",
                "aria-activedescendant": highlightedId,
                "aria-invalid": api.invalid || undefined,
                "data-state": dataState,
                "data-focus": dataAttr(api.focused),
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
                "data-loading": dataAttr(api.loading),
                "data-scope": "combobox",
                "data-part": "input",
                ref: ctrl.setInputEl,
                onFocus() {
                    service.send({ type: "INPUT.FOCUS" });
                },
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
                        if (!api.open) {
                            if (
                                service.prop("openOnKeyPress") &&
                                !service.prop("disableLayer")
                            ) {
                                service.send({
                                    type: "OPEN",
                                    reason: "input-click",
                                });
                                service.send({ type: "HIGHLIGHT.FIRST" });
                            }
                        } else {
                            service.send({ type: "HIGHLIGHT.NEXT" });
                        }
                        ctrl.sync();
                        return;
                    }
                    if (event.key === "ArrowUp") {
                        event.preventDefault();
                        if (!api.open) {
                            if (
                                service.prop("openOnKeyPress") &&
                                !service.prop("disableLayer")
                            ) {
                                service.send({
                                    type: "OPEN",
                                    reason: "input-click",
                                });
                                service.send({ type: "HIGHLIGHT.LAST" });
                            }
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
                            if (!service.prop("alwaysSubmitOnEnter")) {
                                event.preventDefault();
                            }
                            emitKeyboardPress(service, highlighted);
                            maybeNavigate(highlighted);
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

        getTriggerProps(props?: combobox.ComboboxTriggerProps) {
            return normalize({
                id: api.triggerId,
                type: "button",
                tabIndex: props?.focusable ? 0 : -1,
                dir: api.dir,
                disabled: api.disabled,
                "aria-label":
                    translations?.triggerLabel ?? "Toggle suggestions",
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
                "aria-label": translations?.clearTriggerLabel ?? "Clear value",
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
                "aria-busy": api.loading || undefined,
                "data-state": dataState,
                "data-placement": placement,
                "data-loading": dataAttr(api.loading),
                "data-scope": "combobox",
                "data-part": "content",
                ref: ctrl.setContentEl,
                onPointerDown(event: PointerEvent) {
                    // Keep focus on the input when interacting with the listbox.
                    event.preventDefault();
                },
            });
        },

        getListProps() {
            return normalize({
                id: api.listId,
                role: "listbox",
                dir: api.dir,
                "aria-labelledby": api.labelId,
                "aria-multiselectable": api.multiple || undefined,
                "aria-busy": api.loading || undefined,
                "data-state": dataState,
                "data-empty": dataAttr(api.collection.size === 0),
                "data-loading": dataAttr(api.loading),
                "data-scope": "combobox",
                "data-part": "list",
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
                ref(el: HTMLElement | null) {
                    if (
                        el !== null &&
                        !service.prop("scrollToIndexFn") &&
                        service.state.hasTag("open") &&
                        service.context.get("highlightedValue") ===
                            state.value &&
                        comboboxLastScrolledHighlight.get(service.refs) !==
                            state.value &&
                        scrollItemWithinContainer(
                            ctrl.contentEl,
                            api.itemId(state.value),
                        )
                    ) {
                        comboboxLastScrolledHighlight.set(
                            service.refs,
                            state.value,
                        );
                    }
                },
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
                    maybeNavigate(
                        state.value,
                        event.currentTarget as Element | null,
                        event,
                    );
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
