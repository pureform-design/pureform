// Web DOM connector for the pure tags-input machine.
// Zero Zag imports.

import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import { dataAttr, trackFormControl } from "@pureform/fsm-web";
import { createApi } from "@pureform/machines/tags-input";
import type {
    ChipProps,
    TagsInputApi,
    TagsInputService,
} from "@pureform/machines/tags-input";

import type { WebNormalizeProps } from "./button";
import {
    chainHandler,
    endItemInteractions,
    itemInteractionHandlers,
} from "./item-interaction";
import { registerOverlayLayer } from "./overlay-dom";

export interface TagsInputWebOptions {
    readonly itemInteractionSource?:
        | ((id: string) => MutableInteractionSource | undefined)
        | undefined;
}

export interface TagsInputWebApi extends TagsInputApi {
    getRootProps(): Record<string, unknown>;
    getLabelProps(): Record<string, unknown>;
    getControlProps(): Record<string, unknown>;
    getContainerProps(): Record<string, unknown>;
    getInputProps(): Record<string, unknown>;
    getHiddenInputProps(): Record<string, unknown>;
    getClearTriggerProps(): Record<string, unknown>;
    getChipItemProps(props: ChipProps): Record<string, unknown>;
    getChipProps(props: ChipProps): Record<string, unknown>;
    getItemInputProps(props: ChipProps): Record<string, unknown>;
    getChipLabelProps(props: ChipProps): Record<string, unknown>;
    getChipRemoveProps(props: ChipProps): Record<string, unknown>;
    getChipDecorationProps(): Record<string, unknown>;
}

interface TagsInputDomState {
    service: TagsInputService;
    rootEl: HTMLElement | null;
    inputEl: HTMLInputElement | null;
    autoFocusedEl: HTMLInputElement | null;
    hoveredTagId: string | null;
    hoveredSource: MutableInteractionSource | undefined;
    stopFormControl: (() => void) | null;
    stopOverlayLayer: (() => void) | null;
    liveRegionEl: HTMLElement | null;
    initializedAnnouncements: boolean;
    prevValue: readonly string[];
    prevHighlightedTagId: string | null;
    focusedEditId: string | null;
    readonly rootRef: (el: HTMLElement | null) => void;
    readonly inputRef: (el: HTMLInputElement | null) => void;
    readonly cleanupOverlay: () => void;
    readonly cleanupLiveRegion: () => void;
    readonly announce: (message: string) => void;
}

const domByService = new WeakMap<object, TagsInputDomState>();

function createLiveRegion(doc: Document): HTMLElement {
    const el = doc.createElement("div");
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.setAttribute("aria-atomic", "true");
    el.setAttribute("data-scope", "tags-input");
    el.setAttribute("data-part", "live-region");
    el.style.position = "absolute";
    el.style.width = "1px";
    el.style.height = "1px";
    el.style.overflow = "hidden";
    el.style.clip = "rect(0 0 0 0)";
    el.style.whiteSpace = "nowrap";
    el.style.border = "0";
    el.style.padding = "0";
    el.style.margin = "-1px";
    doc.body?.appendChild(el);
    return el;
}

function getDomState(service: TagsInputService): TagsInputDomState {
    const key = service.refs as object;
    let state = domByService.get(key);
    if (!state) {
        const cleanupFormControl = () => {
            entry.stopFormControl?.();
            entry.stopFormControl = null;
        };
        const cleanupOverlay = () => {
            entry.stopOverlayLayer?.();
            entry.stopOverlayLayer = null;
        };
        const cleanupLiveRegion = () => {
            entry.liveRegionEl?.remove();
            entry.liveRegionEl = null;
        };
        const entry: TagsInputDomState = {
            service,
            rootEl: null,
            inputEl: null,
            autoFocusedEl: null,
            hoveredTagId: null,
            hoveredSource: undefined,
            stopFormControl: null,
            stopOverlayLayer: null,
            liveRegionEl: null,
            initializedAnnouncements: false,
            prevValue: [],
            prevHighlightedTagId: null,
            focusedEditId: null,
            cleanupOverlay,
            cleanupLiveRegion,
            announce(message: string) {
                if (!message) return;
                const doc =
                    entry.rootEl?.ownerDocument ?? entry.inputEl?.ownerDocument;
                if (!doc) return;
                if (!entry.liveRegionEl || !entry.liveRegionEl.isConnected) {
                    entry.liveRegionEl = createLiveRegion(doc);
                }
                entry.liveRegionEl.textContent = "";
                entry.liveRegionEl.textContent = message;
            },
            rootRef(el: HTMLElement | null) {
                entry.rootEl = el;
                if (el === null) {
                    cleanupOverlay();
                    cleanupLiveRegion();
                    syncHighlightHover(entry, null, undefined);
                    endItemInteractions(service);
                }
            },
            inputRef(el: HTMLInputElement | null) {
                if (entry.inputEl === el) return;
                cleanupFormControl();
                entry.inputEl = el;
                if (el) {
                    entry.stopFormControl = trackFormControl(el, {
                        onFieldsetDisabledChange(disabled) {
                            const svc = entry.service;
                            svc.send({
                                type: "FIELDSET.DISABLED_CHANGE",
                                disabled,
                            });
                            if (
                                svc.context.get("fieldsetDisabled") !== disabled
                            ) {
                                setTimeout(() => {
                                    entry.service.send({
                                        type: "FIELDSET.DISABLED_CHANGE",
                                        disabled,
                                    });
                                }, 0);
                            }
                        },
                        onFormReset() {
                            entry.service.send({ type: "FORM.RESET" });
                        },
                    });
                    if (
                        entry.service.prop("autoFocus") &&
                        !entry.service.prop("disabled") &&
                        !entry.service.context.get("fieldsetDisabled") &&
                        entry.autoFocusedEl !== el
                    ) {
                        entry.autoFocusedEl = el;
                        if (el.isConnected) {
                            el.focus();
                        } else {
                            queueMicrotask(() => {
                                if (entry.inputEl === el && el.isConnected) {
                                    el.focus();
                                }
                            });
                        }
                    }
                } else {
                    entry.autoFocusedEl = null;
                }
            },
        };
        state = entry;
        domByService.set(key, state);
    } else {
        state.service = service;
    }
    return state;
}

function syncAnnouncements(
    dom: TagsInputDomState,
    api: TagsInputApi,
    service: TagsInputService,
): void {
    const translations = service.prop("translations");
    if (!dom.initializedAnnouncements) {
        dom.initializedAnnouncements = true;
        dom.prevValue = [...api.value];
        dom.prevHighlightedTagId = api.highlightedTagId;
        return;
    }

    const prev = dom.prevValue;
    const next = api.value;
    if (prev.length !== next.length || prev.some((v, i) => v !== next[i])) {
        if (next.length === prev.length + 1) {
            const added = next[next.length - 1]!;
            dom.announce(
                translations?.tagAdded?.(added) ?? `Added tag ${added}`,
            );
        } else if (next.length > prev.length + 1) {
            const addedItems = [...next.slice(prev.length)];
            dom.announce(
                translations?.tagsPasted?.(addedItems) ??
                    `Pasted ${addedItems.length} tags`,
            );
        } else if (next.length === 0 && prev.length > 0) {
            dom.announce(translations?.noTagsSelected ?? "No tags selected");
        } else if (next.length === prev.length - 1) {
            const removed =
                prev.find((v, i) => next[i] !== v) ?? prev[prev.length - 1]!;
            dom.announce(
                translations?.tagDeleted?.(removed) ?? `Deleted tag ${removed}`,
            );
        } else if (next.length === prev.length) {
            const updatedIdx = next.findIndex((v, i) => v !== prev[i]);
            if (updatedIdx !== -1) {
                const updated = next[updatedIdx]!;
                dom.announce(
                    translations?.tagUpdated?.(updated) ??
                        `Updated tag to ${updated}`,
                );
            }
        }
        dom.prevValue = [...next];
    }

    if (dom.prevHighlightedTagId !== api.highlightedTagId) {
        dom.prevHighlightedTagId = api.highlightedTagId;
        if (api.highlightedTagId !== null) {
            const idx = api.value.findIndex(
                (v, i) =>
                    api.ids.item({ value: v, index: i }) ===
                    api.highlightedTagId,
            );
            if (idx !== -1) {
                const selected = api.value[idx]!;
                dom.announce(
                    translations?.tagSelected?.(selected) ??
                        `Selected tag ${selected}`,
                );
            }
        }
    }
}

function syncHighlightHover(
    dom: TagsInputDomState,
    highlightedTagId: string | null,
    getSource:
        | ((id: string) => MutableInteractionSource | undefined)
        | undefined,
): void {
    if (dom.hoveredTagId === highlightedTagId) return;
    if (dom.hoveredTagId !== null) {
        dom.hoveredSource?.emit({ type: "hoverExit" }, undefined);
        dom.hoveredTagId = null;
        dom.hoveredSource = undefined;
    }
    if (highlightedTagId !== null && getSource) {
        const source = getSource(highlightedTagId);
        dom.hoveredTagId = highlightedTagId;
        dom.hoveredSource = source;
        source?.emit({ type: "hoverEnter" }, undefined);
    }
}

export function connectTagsInputWeb(
    service: TagsInputService,
    normalize: WebNormalizeProps = (props) => props,
    options?: TagsInputWebOptions,
): TagsInputWebApi {
    const api = createApi(service);
    const dom = getDomState(service);
    const getSource = options?.itemInteractionSource;
    const translations = service.prop("translations");

    syncHighlightHover(
        dom,
        api.disabled ? null : api.highlightedTagId,
        getSource,
    );
    syncAnnouncements(dom, api, service);

    if (api.focused && dom.rootEl) {
        if (!dom.stopOverlayLayer) {
            const doc = dom.rootEl.ownerDocument;
            dom.stopOverlayLayer = registerOverlayLayer(doc, {
                getContent: () => dom.rootEl,
                getPersistentElements: () =>
                    dom.service.prop("persistentElements"),
                closeOnEscape: () => false,
                closeOnInteractOutside: () => true,
                onPointerDownOutside: (event) =>
                    dom.service.prop("onPointerDownOutside")?.(event),
                onFocusOutside: (event) =>
                    dom.service.prop("onFocusOutside")?.(event),
                onInteractOutside: (event) =>
                    dom.service.prop("onInteractOutside")?.(event),
                onRequestDismiss: (event) =>
                    dom.service.prop("onRequestDismiss")?.(event),
                onDismiss: () => dom.service.send({ type: "ROOT.BLUR" }),
            });
        }
    } else if (dom.stopOverlayLayer) {
        dom.cleanupOverlay();
    }

    if (!api.editing) {
        dom.focusedEditId = null;
    }

    const commonData = {
        "data-disabled": dataAttr(api.disabled),
        "data-invalid": dataAttr(api.invalid),
        "data-readonly": dataAttr(api.readOnly),
        "data-focus": dataAttr(api.focused),
        "data-empty": dataAttr(api.empty),
    };

    const getControlProps = () =>
        normalize({
            id: api.ids.control,
            dir: api.dir,
            "data-scope": "tags-input",
            "data-part": "control",
            ...commonData,
            onPointerDown(event: PointerEvent) {
                if (api.disabled) return;
                const target = event.target as HTMLElement | null;
                if (target?.closest("input, button")) return;
                event.preventDefault();
                dom.inputEl?.focus();
            },
        });

    return {
        ...api,

        focus() {
            if (dom.inputEl) {
                dom.inputEl.focus();
            } else {
                api.focus();
            }
        },

        getRootProps() {
            return normalize({
                ref: dom.rootRef,
                id: api.ids.root,
                dir: api.dir,
                "data-scope": "tags-input",
                "data-part": "root",
                ...commonData,
                onBlur(event: FocusEvent) {
                    const related = event.relatedTarget as Node | null;
                    if (related && dom.rootEl?.contains(related)) {
                        return;
                    }
                    service.send({ type: "ROOT.BLUR" });
                },
            });
        },

        getLabelProps() {
            return normalize({
                id: api.ids.label,
                htmlFor: api.ids.input,
                dir: api.dir,
                "data-scope": "tags-input",
                "data-part": "label",
                ...commonData,
            });
        },

        getControlProps,
        getContainerProps: getControlProps,

        getInputProps() {
            return normalize({
                ref: dom.inputRef,
                id: api.ids.input,
                type: "text",
                dir: api.dir,
                value: api.inputValue,
                placeholder: api.placeholder,
                disabled: api.disabled,
                readOnly: api.readOnly,
                "aria-required": api.required ? "true" : undefined,
                maxLength: api.maxLength,
                "aria-invalid": api.invalid ? "true" : undefined,
                "aria-label": translations?.inputLabel?.(api.count),
                "data-scope": "tags-input",
                "data-part": "input",
                ...commonData,
                onFocus() {
                    service.send({ type: "INPUT.FOCUS" });
                },
                onChange(event: { currentTarget: HTMLInputElement }) {
                    service.send({
                        type: "INPUT.CHANGE",
                        value: event.currentTarget.value,
                    });
                },
                onPaste(event: ClipboardEvent) {
                    if (!service.prop("addOnPaste")) return;
                    const text = event.clipboardData?.getData("text/plain");
                    if (!text) return;
                    event.preventDefault();
                    service.send({ type: "INPUT.PASTE", value: text });
                },
                onKeyDown(event: KeyboardEvent) {
                    if (api.disabled || event.isComposing) return;
                    const input = event.currentTarget as HTMLInputElement;
                    const atStart =
                        input.selectionStart === 0 && input.selectionEnd === 0;
                    const prevKey =
                        api.dir === "rtl" ? "ArrowRight" : "ArrowLeft";
                    const nextKey =
                        api.dir === "rtl" ? "ArrowLeft" : "ArrowRight";

                    if (event.key === "Enter") {
                        event.preventDefault();
                        service.send({ type: "INPUT.ENTER" });
                        return;
                    }
                    if (event.key === "Backspace" && atStart) {
                        event.preventDefault();
                        service.send({ type: "INPUT.BACKSPACE" });
                        return;
                    }
                    if (event.key === "Delete" && atStart) {
                        if (service.context.get("highlightedTagId") !== null) {
                            event.preventDefault();
                            service.send({ type: "INPUT.DELETE" });
                        }
                        return;
                    }
                    if (event.key === prevKey && atStart) {
                        event.preventDefault();
                        service.send({ type: "INPUT.ARROW_LEFT" });
                        return;
                    }
                    if (
                        event.key === nextKey &&
                        service.context.get("highlightedTagId") !== null
                    ) {
                        event.preventDefault();
                        service.send({ type: "INPUT.ARROW_RIGHT" });
                        return;
                    }
                    if (
                        event.key === "Home" &&
                        service.context.get("highlightedTagId") !== null
                    ) {
                        event.preventDefault();
                        service.send({ type: "INPUT.HOME" });
                        return;
                    }
                    if (
                        event.key === "End" &&
                        service.context.get("highlightedTagId") !== null
                    ) {
                        event.preventDefault();
                        service.send({ type: "INPUT.END" });
                        return;
                    }
                    if (event.key === "Escape") {
                        if (service.context.get("highlightedTagId") !== null) {
                            event.preventDefault();
                            service.send({ type: "INPUT.ESCAPE" });
                        }
                    }
                },
            });
        },

        getHiddenInputProps() {
            return normalize({
                id: api.ids.hiddenInput,
                type: "text",
                tabIndex: -1,
                "aria-hidden": "true",
                name: api.name,
                form: api.form,
                value: api.valueAsString,
                disabled: api.disabled,
                readOnly: api.readOnly,
                required: api.required,
                onChange() {},
                onInvalid(event: Event) {
                    const hidden = event.currentTarget as HTMLInputElement;
                    const target = dom.inputEl;
                    if (!target) return;
                    event.preventDefault();
                    target.setCustomValidity(hidden.validationMessage);
                    target.reportValidity();
                    target.setCustomValidity("");
                },
                style: {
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
                },
            });
        },

        getClearTriggerProps() {
            const triggerDisabled = api.disabled || api.readOnly;
            return normalize({
                id: api.ids.clearBtn,
                type: "button",
                dir: api.dir,
                hidden: api.empty,
                disabled: triggerDisabled,
                "aria-label":
                    translations?.clearTriggerLabel ?? "Clear all tags",
                "data-scope": "tags-input",
                "data-part": "clear-trigger",
                ...commonData,
                onPointerDown(event: PointerEvent) {
                    event.preventDefault();
                },
                onClick() {
                    if (triggerDisabled) return;
                    api.clearValue();
                    dom.inputEl?.focus();
                },
            });
        },

        getChipItemProps(props: ChipProps) {
            const state = api.getItemState(props);
            return normalize({
                "data-scope": "tags-input",
                "data-part": "item",
                "data-value": props.value,
                "data-disabled": dataAttr(state.disabled),
                style: { display: "contents" },
            });
        },

        getChipProps(props: ChipProps) {
            const state = api.getItemState(props);
            const handlers = itemInteractionHandlers({
                service,
                key: state.id,
                disabled: state.disabled,
                getSource: () => getSource?.(state.id),
            });
            return normalize({
                id: state.id,
                "data-scope": "tags-input",
                "data-part": "item-preview",
                "data-value": props.value,
                "data-disabled": dataAttr(state.disabled),
                "data-highlighted": dataAttr(state.highlighted),
                ...handlers,
                onClick: chainHandler(
                    handlers["onClick"] as
                        | ((event: MouseEvent) => void)
                        | undefined,
                    () => {
                        if (state.disabled) return;
                        service.send({ type: "TAG.CLICK", id: state.id });
                    },
                ),
                onDoubleClick() {
                    if (state.disabled) return;
                    service.send({
                        type: "TAG.DBLCLICK",
                        id: state.id,
                        value: props.value,
                    });
                },
            });
        },

        getItemInputProps(props: ChipProps) {
            const state = api.getItemState(props);
            return normalize({
                id: api.ids.itemInput(props),
                type: "text",
                dir: api.dir,
                tabIndex: -1,
                hidden: !state.editing,
                value: state.editing ? api.editedTagValue : props.value,
                disabled: state.disabled,
                readOnly: api.readOnly,
                "aria-label": translations?.tagEdited?.(props.value),
                "data-scope": "tags-input",
                "data-part": "item-input",
                "data-value": props.value,
                "data-disabled": dataAttr(state.disabled),
                "data-editing": dataAttr(state.editing),
                ref(el: HTMLInputElement | null) {
                    if (el && state.editing && dom.focusedEditId !== state.id) {
                        dom.focusedEditId = state.id;
                        el.focus();
                        el.select();
                    }
                },
                onInput(event: InputEvent) {
                    const target = event.currentTarget as HTMLInputElement;
                    service.send({
                        type: "TAG.INPUT.CHANGE",
                        value: target.value,
                    });
                },
                onChange(event: { currentTarget: HTMLInputElement }) {
                    service.send({
                        type: "TAG.INPUT.CHANGE",
                        value: event.currentTarget.value,
                    });
                },
                onKeyDown(event: KeyboardEvent) {
                    if (event.isComposing) return;
                    if (event.key === "Enter") {
                        event.preventDefault();
                        service.send({ type: "TAG.INPUT.COMMIT" });
                        dom.inputEl?.focus();
                    } else if (event.key === "Escape") {
                        event.preventDefault();
                        service.send({ type: "TAG.INPUT.CANCEL" });
                        dom.inputEl?.focus();
                    }
                },
                onBlur(event: FocusEvent) {
                    const related = event.relatedTarget as Node | null;
                    if (related && dom.rootEl?.contains(related)) {
                        service.send({ type: "TAG.INPUT.COMMIT" });
                    }
                },
            });
        },

        getChipLabelProps(props: ChipProps) {
            const state = api.getItemState(props);
            return normalize({
                "data-scope": "tags-input",
                "data-part": "item-text",
                "data-disabled": dataAttr(state.disabled),
                "data-highlighted": dataAttr(state.highlighted),
            });
        },

        getChipRemoveProps(props: ChipProps) {
            const state = api.getItemState(props);
            return normalize({
                id: api.ids.itemDeleteTrigger(props),
                type: "button",
                tabIndex: -1,
                disabled: state.disabled,
                "aria-label": api.getDeleteTagTriggerLabel(props.value),
                "data-scope": "tags-input",
                "data-part": "item-delete-trigger",
                "data-disabled": dataAttr(state.disabled),
                "data-highlighted": dataAttr(state.highlighted),
                onPointerDown(event: PointerEvent) {
                    event.preventDefault();
                },
                onClick(event: MouseEvent) {
                    event.stopPropagation();
                    if (state.disabled) return;
                    service.send({
                        type: "TAG.DELETE",
                        index: props.index,
                        value: props.value,
                    });
                },
            });
        },

        getChipDecorationProps() {
            return normalize({ "aria-hidden": "true" });
        },
    };
}
