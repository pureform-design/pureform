import * as treeView from "@pureform/machines/tree-view";

import type { WebNormalizeProps } from "./button";
import {
    chainHandler,
    endItemInteractions,
    itemInteractionHandlers,
} from "./item-interaction";

const dataAttr = (condition: boolean | undefined): "" | undefined =>
    condition ? "" : undefined;

const ariaAttr = (condition: boolean | undefined): "true" | undefined =>
    condition ? "true" : undefined;

const pressKey = (key: string) => key === "Enter" || key === " ";

const isEditableTarget = (target: EventTarget | null): boolean => {
    if (!target || typeof target !== "object") return false;
    const el =
        "tagName" in target
            ? (target as HTMLElement)
            : ((target as { parentElement?: HTMLElement | null })
                  .parentElement ?? null);
    if (!el) return false;
    const tag = el.tagName?.toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        return true;
    }
    const contentEditable = el.getAttribute?.("contenteditable");
    if (contentEditable === "false") return false;
    if (el.isContentEditable) return true;
    if (contentEditable !== null && contentEditable !== undefined) return true;
    return (
        typeof el.closest === "function" &&
        el.closest("[contenteditable]:not([contenteditable='false'])") !== null
    );
};

interface TreeViewDomState {
    rootEl: HTMLElement | null;
    readonly rootRef: (el: HTMLElement | null) => void;
}

const domByService = new WeakMap<object, TreeViewDomState>();

function getDomState<T>(service: treeView.Service<T>): TreeViewDomState {
    const key = service.refs ?? service;
    let state = domByService.get(key);
    if (!state) {
        state = {
            rootEl: null,
            rootRef(el: HTMLElement | null) {
                state!.rootEl = el;
                if (el === null) {
                    endItemInteractions(service);
                }
            },
        };
        domByService.set(key, state);
        service.refs.set("onStop", () => endItemInteractions(service));
    }
    return state;
}

export interface TreeViewWebApi<T = unknown> extends treeView.Api<T> {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
    readonly getTreeProps: () => Record<string, unknown>;
    readonly getItemProps: (
        props: treeView.NodeProps<T>,
    ) => Record<string, unknown>;
    readonly getItemIndicatorProps: (
        props: treeView.NodeProps<T>,
    ) => Record<string, unknown>;
    readonly getItemTextProps: (
        props: treeView.NodeProps<T>,
    ) => Record<string, unknown>;
    readonly getBranchProps: (
        props: treeView.NodeProps<T>,
    ) => Record<string, unknown>;
    readonly getBranchControlProps: (
        props: treeView.NodeProps<T>,
    ) => Record<string, unknown>;
    readonly getBranchContentProps: (
        props: treeView.NodeProps<T>,
    ) => Record<string, unknown>;
    readonly getBranchIndentGuideProps: (
        props: treeView.NodeProps<T>,
    ) => Record<string, unknown>;
    readonly getBranchTextProps: (
        props: treeView.NodeProps<T>,
    ) => Record<string, unknown>;
    readonly getBranchIndicatorProps: (
        props: treeView.NodeProps<T>,
    ) => Record<string, unknown>;
    readonly getBranchTriggerProps: (
        props: treeView.NodeProps<T>,
    ) => Record<string, unknown>;
    readonly getNodeCheckboxProps: (
        props: treeView.NodeProps<T>,
    ) => Record<string, unknown>;
    readonly getNodeRenameInputProps: (
        props: treeView.NodeProps<T>,
    ) => Record<string, unknown>;
}

const focusNodeEl = (
    doc: Document | null | undefined,
    id: string | null,
    shouldScroll = false,
) => {
    if (!doc || !id) return;
    const el = doc.getElementById(id) as HTMLElement | null;
    if (!el) return;
    el.focus();
    if (shouldScroll && typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ block: "nearest" });
    }
};

export function connectTreeViewWeb<T = unknown>(
    service: treeView.Service<T>,
    normalize: WebNormalizeProps,
): TreeViewWebApi<T> {
    const api = treeView.connect(service);
    const dom = getDomState(service);
    const getSource = (value: string) =>
        service.prop("itemInteractionSource")?.(value);

    const tabIndexFor = (value: string, disabled: boolean): number => {
        if (disabled) return -1;
        if (api.focusedValue !== null) {
            return api.focusedValue === value ? 0 : -1;
        }
        return api.firstVisibleValue === value ? 0 : -1;
    };

    const syncDomFocus = (doc: Document | null | undefined) => {
        const next = service.context.get("focusedValue");
        if (next !== null) {
            focusNodeEl(
                doc,
                api.getNodeId(next),
                !service.prop("scrollToIndexFn"),
            );
        }
    };

    const translations = api.translations;

    return {
        ...api,
        focus(value?: string) {
            api.focus(value);
            syncDomFocus(dom.rootEl?.ownerDocument);
        },
        getRootProps() {
            return normalize({
                ref: dom.rootRef,
                id: api.rootId,
                dir: api.dir,
                "data-scope": "tree-view",
                "data-part": "root",
            });
        },
        getLabelProps() {
            return normalize({
                id: api.labelId,
                dir: api.dir,
                "data-scope": "tree-view",
                "data-part": "label",
            });
        },
        getTreeProps() {
            return normalize({
                id: api.treeId,
                role: "tree",
                dir: api.dir,
                "aria-label": translations?.treeLabel,
                "aria-labelledby": translations?.treeLabel
                    ? undefined
                    : api.labelId,
                "aria-multiselectable":
                    api.selectionMode === "multiple" ? "true" : undefined,
                "data-scope": "tree-view",
                "data-part": "tree",
                onKeyDown(event: KeyboardEvent) {
                    if (event.defaultPrevented) return;
                    if (isEditableTarget(event.target)) return;
                    const doc = (event.currentTarget as Element | null)
                        ?.ownerDocument;
                    const focused = service.context.get("focusedValue");
                    const isRtl = api.dir === "rtl";

                    switch (event.key) {
                        case "F2": {
                            if (!focused) return;
                            const found = api.collection.findNode(focused);
                            if (!found || found.disabled) return;
                            const canRename = service.prop("canRename");
                            if (canRename?.(found.node, found.indexPath)) {
                                event.preventDefault();
                                api.startRenaming(focused);
                            }
                            return;
                        }
                        case "ArrowDown":
                            event.preventDefault();
                            service.send({
                                type: "NODE.ARROW_DOWN",
                                shiftKey: event.shiftKey,
                            });
                            syncDomFocus(doc);
                            return;
                        case "ArrowUp":
                            event.preventDefault();
                            service.send({
                                type: "NODE.ARROW_UP",
                                shiftKey: event.shiftKey,
                            });
                            syncDomFocus(doc);
                            return;
                        case "ArrowRight":
                            event.preventDefault();
                            service.send({
                                type: isRtl
                                    ? "NODE.ARROW_LEFT"
                                    : "NODE.ARROW_RIGHT",
                            });
                            syncDomFocus(doc);
                            return;
                        case "ArrowLeft":
                            event.preventDefault();
                            service.send({
                                type: isRtl
                                    ? "NODE.ARROW_RIGHT"
                                    : "NODE.ARROW_LEFT",
                            });
                            syncDomFocus(doc);
                            return;
                        case "Home":
                            event.preventDefault();
                            service.send({
                                type: "NODE.HOME",
                                shiftKey: event.shiftKey,
                            });
                            syncDomFocus(doc);
                            return;
                        case "End":
                            event.preventDefault();
                            service.send({
                                type: "NODE.END",
                                shiftKey: event.shiftKey,
                            });
                            syncDomFocus(doc);
                            return;
                        case "Enter": {
                            if (!focused) return;
                            event.preventDefault();
                            const entry = api.collection.findVisibleNode(
                                focused,
                                service.context.get("expandedValue"),
                            );
                            service.send({
                                type: "NODE.SELECT",
                                value: focused,
                                shiftKey: event.shiftKey,
                            });
                            if (
                                entry?.isBranch &&
                                service.prop("expandOnClick") !== false
                            ) {
                                service.send({
                                    type: "NODE.TOGGLE_EXPAND",
                                    value: focused,
                                });
                            }
                            return;
                        }
                        case " ": {
                            if (!focused) return;
                            event.preventDefault();
                            const entry = api.collection.findVisibleNode(
                                focused,
                                service.context.get("expandedValue"),
                            );
                            service.send({
                                type: "NODE.SELECT",
                                value: focused,
                                shiftKey: event.shiftKey,
                                toggle: api.selectionMode === "multiple",
                            });
                            if (
                                entry?.isBranch &&
                                service.prop("expandOnClick") !== false
                            ) {
                                service.send({
                                    type: "NODE.TOGGLE_EXPAND",
                                    value: focused,
                                });
                            }
                            return;
                        }
                        case "*": {
                            if (!focused) return;
                            event.preventDefault();
                            service.send({
                                type: "NODE.EXPAND_SIBLINGS",
                                value: focused,
                            });
                            return;
                        }
                        default:
                            if (
                                (event.ctrlKey || event.metaKey) &&
                                event.key.toLowerCase() === "a" &&
                                api.selectionMode === "multiple"
                            ) {
                                event.preventDefault();
                                service.send({ type: "NODE.SELECT_ALL" });
                                return;
                            }
                            if (
                                event.key.length === 1 &&
                                !event.ctrlKey &&
                                !event.metaKey &&
                                !event.altKey
                            ) {
                                service.send({
                                    type: "NODE.TYPEAHEAD",
                                    key: event.key,
                                });
                                syncDomFocus(doc);
                            }
                    }
                },
            });
        },
        getItemProps(props: treeView.NodeProps<T>) {
            const state = api.getNodeState(props);
            const interaction = itemInteractionHandlers({
                service,
                key: state.value,
                disabled: state.disabled,
                getSource: () => getSource(state.value),
            });
            return normalize({
                ...interaction,
                id: state.id,
                role: "treeitem",
                tabIndex: tabIndexFor(state.value, state.disabled),
                "aria-selected": state.selected ? "true" : "false",
                "aria-current": ariaAttr(state.selected),
                "aria-disabled": ariaAttr(state.disabled),
                "aria-level": state.depth,
                "data-scope": "tree-view",
                "data-part": "item",
                "data-value": state.value,
                "data-depth": state.depth,
                "data-path": state.indexPath.join("/"),
                "data-selected": dataAttr(state.selected),
                "data-focus": dataAttr(state.focused),
                "data-disabled": dataAttr(state.disabled),
                "data-renaming": dataAttr(state.renaming),
                onFocus: chainHandler(
                    interaction["onFocus"] as
                        | ((e: FocusEvent) => void)
                        | undefined,
                    (event: FocusEvent) => {
                        if (event.target !== event.currentTarget) return;
                        if (!state.disabled) {
                            service.send({
                                type: "NODE.FOCUS",
                                value: state.value,
                            });
                        }
                    },
                ),
                onBlur: chainHandler(
                    interaction["onBlur"] as
                        | ((e: FocusEvent) => void)
                        | undefined,
                    (event: FocusEvent) => {
                        if (event.target !== event.currentTarget) return;
                        const related = event.relatedTarget as Element | null;
                        const treeEl = (event.currentTarget as Element).closest(
                            "[role='tree']",
                        );
                        if (!related || !treeEl?.contains(related)) {
                            service.send({ type: "NODE.BLUR" });
                        }
                    },
                ),
                onClick: chainHandler(
                    interaction["onClick"] as
                        | ((e: MouseEvent) => void)
                        | undefined,
                    (event: MouseEvent) => {
                        if (state.disabled) return;
                        event.stopPropagation();
                        const multi =
                            service.prop("selectionMode") === "multiple";
                        service.send({
                            type: "NODE.CLICK",
                            value: state.value,
                            isBranch: false,
                            shiftKey: event.shiftKey,
                            ctrlKey:
                                event.ctrlKey || (multi && !event.shiftKey),
                            metaKey: event.metaKey,
                        });
                    },
                ),
            });
        },
        getItemIndicatorProps(props: treeView.NodeProps<T>) {
            const state = api.getNodeState(props);
            return normalize({
                "aria-hidden": "true",
                hidden: !state.selected,
                "data-scope": "tree-view",
                "data-part": "item-indicator",
                "data-selected": dataAttr(state.selected),
                "data-disabled": dataAttr(state.disabled),
                "data-focus": dataAttr(state.focused),
            });
        },
        getItemTextProps(props: treeView.NodeProps<T>) {
            const state = api.getNodeState(props);
            return normalize({
                "data-scope": "tree-view",
                "data-part": "item-text",
                "data-disabled": dataAttr(state.disabled),
                "data-selected": dataAttr(state.selected),
                "data-focus": dataAttr(state.focused),
            });
        },
        getBranchProps(props: treeView.NodeProps<T>) {
            const state = api.getNodeState(props);
            const interaction = itemInteractionHandlers({
                service,
                key: state.value,
                disabled: state.disabled,
                getSource: () => getSource(state.value),
            });
            const own = (event: { target: unknown; currentTarget: unknown }) =>
                event.target === event.currentTarget;
            return normalize({
                id: state.id,
                role: "treeitem",
                tabIndex: tabIndexFor(state.value, state.disabled),
                "aria-expanded": state.expanded ? "true" : "false",
                "aria-selected": state.selected ? "true" : "false",
                "aria-disabled": ariaAttr(state.disabled),
                "aria-busy": ariaAttr(state.loading),
                "aria-level": state.depth,
                "aria-labelledby": treeView.branchTextId(state.id),
                "data-scope": "tree-view",
                "data-part": "branch",
                "data-value": state.value,
                "data-depth": state.depth,
                "data-path": state.indexPath.join("/"),
                "data-state": state.expanded ? "open" : "closed",
                "data-selected": dataAttr(state.selected),
                "data-focus": dataAttr(state.focused),
                "data-disabled": dataAttr(state.disabled),
                "data-loading": dataAttr(state.loading),
                "data-renaming": dataAttr(state.renaming),
                onFocus(event: FocusEvent) {
                    if (!own(event)) return;
                    if (!state.disabled) {
                        service.send({
                            type: "NODE.FOCUS",
                            value: state.value,
                        });
                    }
                    (
                        interaction["onFocus"] as
                            | ((e: FocusEvent) => void)
                            | undefined
                    )?.(event);
                },
                onBlur(event: FocusEvent) {
                    if (!own(event)) return;
                    (
                        interaction["onBlur"] as
                            | ((e: FocusEvent) => void)
                            | undefined
                    )?.(event);
                    const related = event.relatedTarget as Element | null;
                    const treeEl = (event.currentTarget as Element).closest(
                        "[role='tree']",
                    );
                    if (!related || !treeEl?.contains(related)) {
                        service.send({ type: "NODE.BLUR" });
                    }
                },
                onKeyDown(event: KeyboardEvent) {
                    if (!own(event) || state.disabled || !pressKey(event.key)) {
                        return;
                    }
                    (
                        interaction["onKeyDown"] as
                            | ((e: KeyboardEvent) => void)
                            | undefined
                    )?.(event);
                },
                onKeyUp(event: KeyboardEvent) {
                    if (!own(event) || !pressKey(event.key)) return;
                    (
                        interaction["onKeyUp"] as
                            | ((e: KeyboardEvent) => void)
                            | undefined
                    )?.(event);
                },
            });
        },
        getBranchControlProps(props: treeView.NodeProps<T>) {
            const state = api.getNodeState(props);
            const interaction = itemInteractionHandlers({
                service,
                key: state.value,
                disabled: state.disabled,
                getSource: () => getSource(state.value),
            });
            return normalize({
                ...interaction,
                onFocus: undefined,
                onBlur: undefined,
                "aria-current": ariaAttr(state.selected),
                "aria-busy": ariaAttr(state.loading),
                "data-scope": "tree-view",
                "data-part": "branch-control",
                "data-value": state.value,
                "data-depth": state.depth,
                "data-path": state.indexPath.join("/"),
                "data-state": state.expanded ? "open" : "closed",
                "data-selected": dataAttr(state.selected),
                "data-focus": dataAttr(state.focused),
                "data-disabled": dataAttr(state.disabled),
                "data-loading": dataAttr(state.loading),
                "data-renaming": dataAttr(state.renaming),
                onClick: chainHandler(
                    interaction["onClick"] as
                        | ((e: MouseEvent) => void)
                        | undefined,
                    (event: MouseEvent) => {
                        if (state.disabled) return;
                        event.stopPropagation();
                        const doc = (event.currentTarget as Element | null)
                            ?.ownerDocument;
                        const multi =
                            service.prop("selectionMode") === "multiple";
                        service.send({
                            type: "NODE.CLICK",
                            value: state.value,
                            isBranch: true,
                            shiftKey: event.shiftKey,
                            ctrlKey:
                                event.ctrlKey || (multi && !event.shiftKey),
                            metaKey: event.metaKey,
                        });
                        focusNodeEl(doc, state.id);
                    },
                ),
            });
        },
        getBranchContentProps(props: treeView.NodeProps<T>) {
            const state = api.getNodeState(props);
            return normalize({
                role: "group",
                hidden: !state.expanded,
                "data-scope": "tree-view",
                "data-part": "branch-content",
                "data-value": state.value,
                "data-depth": state.depth,
                "data-path": state.indexPath.join("/"),
                "data-state": state.expanded ? "open" : "closed",
            });
        },
        getBranchIndentGuideProps(props: treeView.NodeProps<T>) {
            const state = api.getNodeState(props);
            return normalize({
                "aria-hidden": "true",
                "data-scope": "tree-view",
                "data-part": "branch-indent-guide",
                "data-depth": state.depth,
                "data-value": state.value,
                "data-state": state.expanded ? "open" : "closed",
                "data-disabled": dataAttr(state.disabled),
            });
        },
        getBranchTextProps(props: treeView.NodeProps<T>) {
            const state = api.getNodeState(props);
            return normalize({
                id: treeView.branchTextId(state.id),
                "data-scope": "tree-view",
                "data-part": "branch-text",
                "data-disabled": dataAttr(state.disabled),
                "data-selected": dataAttr(state.selected),
                "data-focus": dataAttr(state.focused),
                "data-state": state.expanded ? "open" : "closed",
            });
        },
        getBranchIndicatorProps(props: treeView.NodeProps<T>) {
            const state = api.getNodeState(props);
            return normalize({
                "aria-hidden": "true",
                "data-scope": "tree-view",
                "data-part": "branch-indicator",
                "data-state": state.expanded ? "open" : "closed",
                "data-disabled": dataAttr(state.disabled),
                "data-selected": dataAttr(state.selected),
                "data-focus": dataAttr(state.focused),
                "data-loading": dataAttr(state.loading),
            });
        },
        getBranchTriggerProps(props: treeView.NodeProps<T>) {
            const state = api.getNodeState(props);
            return normalize({
                type: "button",
                tabIndex: -1,
                disabled: state.disabled,
                "data-scope": "tree-view",
                "data-part": "branch-trigger",
                "data-state": state.expanded ? "open" : "closed",
                onClick(event: MouseEvent) {
                    if (state.disabled) return;
                    event.stopPropagation();
                    service.send({
                        type: "NODE.TOGGLE_EXPAND",
                        value: state.value,
                    });
                },
            });
        },
        getNodeCheckboxProps(props: treeView.NodeProps<T>) {
            const state = api.getNodeState(props);
            const label = api.collection.getNodeString(props.node);
            const ariaChecked =
                state.checked === "indeterminate"
                    ? "mixed"
                    : state.checked
                      ? "true"
                      : "false";
            const dataState =
                state.checked === "indeterminate"
                    ? "indeterminate"
                    : state.checked
                      ? "checked"
                      : "unchecked";
            return normalize({
                role: "checkbox",
                tabIndex: state.disabled ? -1 : 0,
                "aria-checked": ariaChecked,
                "aria-disabled": ariaAttr(state.disabled),
                "aria-label": translations?.nodeCheckboxLabel?.(label),
                "data-scope": "tree-view",
                "data-part": "node-checkbox",
                "data-value": state.value,
                "data-state": dataState,
                "data-disabled": dataAttr(state.disabled),
                "data-selected": dataAttr(state.selected),
                "data-focus": dataAttr(state.focused),
                onFocus(event: FocusEvent) {
                    event.stopPropagation();
                    if (!state.disabled) {
                        service.send({
                            type: "NODE.FOCUS",
                            value: state.value,
                        });
                    }
                },
                onBlur(event: FocusEvent) {
                    event.stopPropagation();
                    const related = event.relatedTarget as Element | null;
                    const treeEl = (event.currentTarget as Element).closest(
                        "[role='tree']",
                    );
                    if (!related || !treeEl?.contains(related)) {
                        service.send({ type: "NODE.BLUR" });
                    }
                },
                onClick(event: MouseEvent) {
                    if (state.disabled) return;
                    event.stopPropagation();
                    api.toggleChecked(state.value);
                },
                onKeyDown(event: KeyboardEvent) {
                    if (state.disabled) return;
                    if (event.key === " " || event.key === "Enter") {
                        event.preventDefault();
                        event.stopPropagation();
                        api.toggleChecked(state.value);
                    }
                },
            });
        },
        getNodeRenameInputProps(props: treeView.NodeProps<T>) {
            const state = api.getNodeState(props);
            const label = api.collection.getNodeString(props.node);
            return normalize({
                type: "text",
                autoFocus: true,
                defaultValue: label,
                ref(el: HTMLInputElement | null) {
                    if (!el || !state.renaming) return;
                    const focusEl = () => {
                        if (el.ownerDocument.activeElement !== el) {
                            el.focus();
                            el.select?.();
                        }
                    };
                    if (el.isConnected !== false) {
                        focusEl();
                    } else {
                        queueMicrotask(() => {
                            if (el.isConnected) focusEl();
                        });
                    }
                },
                "aria-label":
                    translations?.renameInputLabel?.(label) ??
                    `Rename ${label}`,
                "data-scope": "tree-view",
                "data-part": "node-rename-input",
                "data-value": state.value,
                "data-renaming": dataAttr(state.renaming),
                onKeyDown(event: KeyboardEvent) {
                    event.stopPropagation();
                    if (event.isComposing || event.keyCode === 229) return;
                    if (event.key === "Enter") {
                        event.preventDefault();
                        const target =
                            event.currentTarget as HTMLInputElement | null;
                        api.submitRenaming(state.value, target?.value ?? label);
                        focusNodeEl(target?.ownerDocument, state.id);
                    } else if (event.key === "Escape") {
                        event.preventDefault();
                        const target =
                            event.currentTarget as HTMLInputElement | null;
                        api.cancelRenaming();
                        focusNodeEl(target?.ownerDocument, state.id);
                    }
                },
                onBlur(event: FocusEvent) {
                    if (service.context.get("renamingValue") !== state.value) {
                        return;
                    }
                    const target =
                        event.currentTarget as HTMLInputElement | null;
                    api.submitRenaming(state.value, target?.value ?? label);
                },
                onClick(event: MouseEvent) {
                    event.stopPropagation();
                },
            });
        },
    };
}
