// Web DOM connector for the pure tags-input machine.
// Zero Zag imports.

import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import { dataAttr } from "@pureform/fsm-web";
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
    getChipItemProps(props: ChipProps): Record<string, unknown>;
    getChipProps(props: ChipProps): Record<string, unknown>;
    getChipLabelProps(props: ChipProps): Record<string, unknown>;
    getChipRemoveProps(props: ChipProps): Record<string, unknown>;
    getChipDecorationProps(): Record<string, unknown>;
}

interface TagsInputDomState {
    rootEl: HTMLElement | null;
    inputEl: HTMLInputElement | null;
    hoveredTagId: string | null;
    hoveredSource: MutableInteractionSource | undefined;
    readonly rootRef: (el: HTMLElement | null) => void;
    readonly inputRef: (el: HTMLInputElement | null) => void;
}

const domByService = new WeakMap<object, TagsInputDomState>();

function getDomState(service: object): TagsInputDomState {
    const key = (service as { readonly refs?: object }).refs ?? service;
    let state = domByService.get(key);
    if (!state) {
        const entry: TagsInputDomState = {
            rootEl: null,
            inputEl: null,
            hoveredTagId: null,
            hoveredSource: undefined,
            rootRef(el: HTMLElement | null) {
                entry.rootEl = el;
                if (el === null) {
                    syncHighlightHover(entry, null, undefined);
                    endItemInteractions(service);
                }
            },
            inputRef(el: HTMLInputElement | null) {
                entry.inputEl = el;
            },
        };
        state = entry;
        domByService.set(key, state);
    }
    return state;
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

    syncHighlightHover(
        dom,
        api.disabled ? null : api.highlightedTagId,
        getSource,
    );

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
