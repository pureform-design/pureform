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
    readonly rootRef: (el: HTMLElement | null) => void;
}

const domByService = new WeakMap<object, TreeViewDomState>();

function getDomState<T>(service: treeView.Service<T>): TreeViewDomState {
    const key = service.refs ?? service;
    let state = domByService.get(key);
    if (!state) {
        state = {
            rootRef(el: HTMLElement | null) {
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
    readonly getBranchTextProps: (
        props: treeView.NodeProps<T>,
    ) => Record<string, unknown>;
    readonly getBranchIndicatorProps: (
        props: treeView.NodeProps<T>,
    ) => Record<string, unknown>;
    readonly getBranchTriggerProps: (
        props: treeView.NodeProps<T>,
    ) => Record<string, unknown>;
}

const focusNodeEl = (doc: Document | null | undefined, id: string | null) => {
    if (!doc || !id) return;
    const el = doc.getElementById(id) as HTMLElement | null;
    el?.focus();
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
            focusNodeEl(doc, api.getNodeId(next));
        }
    };

    return {
        ...api,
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
                "aria-labelledby": api.labelId,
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
                        service.send({
                            type: "NODE.CLICK",
                            value: state.value,
                            isBranch: false,
                            shiftKey: event.shiftKey,
                            ctrlKey: event.ctrlKey,
                            metaKey: event.metaKey,
                        });
                    },
                ),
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
                "data-scope": "tree-view",
                "data-part": "branch-control",
                "data-value": state.value,
                "data-depth": state.depth,
                "data-path": state.indexPath.join("/"),
                "data-state": state.expanded ? "open" : "closed",
                "data-selected": dataAttr(state.selected),
                "data-focus": dataAttr(state.focused),
                "data-disabled": dataAttr(state.disabled),
                onClick: chainHandler(
                    interaction["onClick"] as
                        | ((e: MouseEvent) => void)
                        | undefined,
                    (event: MouseEvent) => {
                        if (state.disabled) return;
                        event.stopPropagation();
                        const doc = (event.currentTarget as Element | null)
                            ?.ownerDocument;
                        service.send({
                            type: "NODE.CLICK",
                            value: state.value,
                            isBranch: true,
                            shiftKey: event.shiftKey,
                            ctrlKey: event.ctrlKey,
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
    };
}
