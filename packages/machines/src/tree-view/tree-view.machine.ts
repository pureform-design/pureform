import { createMachine } from "@pureform/fsm-core";

import { TreeCollection } from "./tree-view.collection";
import type {
    CheckedState,
    LoadingStatus,
    TreeViewAbortController,
    TreeViewContext,
    TreeViewEvent,
    TreeViewProps,
    TreeViewRefs,
    TreeViewSchema,
} from "./tree-view.types";

function createAbortController(): TreeViewAbortController {
    const NativeAbortController = (
        globalThis as {
            AbortController?: new () => TreeViewAbortController;
        }
    ).AbortController;
    if (typeof NativeAbortController === "function") {
        return new NativeAbortController();
    }
    let aborted = false;
    let reason: unknown;
    const listeners = new Set<(...args: any[]) => any>();
    const signal: TreeViewAbortController["signal"] = {
        get aborted() {
            return aborted;
        },
        get reason() {
            return reason;
        },
        onabort: null,
        throwIfAborted() {
            if (aborted) {
                throw reason ?? new Error("Aborted");
            }
        },
        addEventListener(_type, listener) {
            listeners.add(listener);
        },
        removeEventListener(_type, listener) {
            listeners.delete(listener);
        },
        dispatchEvent(event) {
            signal.onabort?.call(signal, event);
            for (const listener of [...listeners]) {
                listener(event);
            }
            return true;
        },
    };
    return {
        signal,
        abort(nextReason?: unknown) {
            if (aborted) return;
            aborted = true;
            reason = nextReason;
            signal.dispatchEvent({ type: "abort" });
            listeners.clear();
        },
    };
}

const sameArray = (a: readonly string[], b: readonly string[]): boolean =>
    a.length === b.length && a.every((v, i) => v === b[i]);

const unique = (values: readonly string[]): string[] =>
    Array.from(new Set(values));

export const branchTextId = (nodeId: string): string => `${nodeId}:text`;

export function getEffectiveCollection<T>(
    baseCollection: TreeCollection<T>,
    loadedChildren: Readonly<Record<string, T[]>>,
): TreeCollection<T> {
    return baseCollection.withLoadedChildren(loadedChildren);
}

export function computeCheckedMap<T>(
    collection: TreeCollection<T>,
    checkedValue: readonly string[],
): Record<string, CheckedState> {
    const checkedSet = new Set(checkedValue);
    const map: Record<string, CheckedState> = Object.create(null);

    const walk = (parent: T, ancestorChecked: boolean): void => {
        for (const child of collection.getNodeChildren(parent)) {
            const value = collection.getNodeValue(child);
            const disabled = collection.isNodeDisabled(child);
            if (disabled) {
                map[value] = false;
                if (collection.isBranchNode(child)) {
                    walk(child, false);
                }
                continue;
            }
            const selfChecked = checkedSet.has(value);
            const isBranch = collection.isBranchNode(child);
            const children = isBranch ? collection.getNodeChildren(child) : [];
            const nonDisabledChildren = children.filter(
                (c) => !collection.isNodeDisabled(c),
            );

            if (!isBranch || nonDisabledChildren.length === 0) {
                map[value] = ancestorChecked || selfChecked;
                if (isBranch && children.length > 0) {
                    walk(child, false);
                }
                continue;
            }

            const nextAncestorChecked = ancestorChecked || selfChecked;
            walk(child, nextAncestorChecked);

            let checkedCount = 0;
            let indeterminateCount = 0;
            for (const c of nonDisabledChildren) {
                const cState = map[collection.getNodeValue(c)];
                if (cState === true) checkedCount += 1;
                else if (cState === "indeterminate") indeterminateCount += 1;
            }

            if (checkedCount === nonDisabledChildren.length) {
                map[value] = true;
            } else if (checkedCount > 0 || indeterminateCount > 0) {
                map[value] = "indeterminate";
            } else {
                map[value] = false;
            }
        }
    };

    walk(collection.rootNode, false);
    return map;
}

type ActionHelpers = {
    context: {
        get: <K extends keyof TreeViewContext>(key: K) => TreeViewContext[K];
        set: <K extends keyof TreeViewContext>(
            key: K,
            value: TreeViewContext[K],
        ) => void;
    };
    prop: <K extends keyof TreeViewProps>(key: K) => TreeViewProps[K];
    refs: {
        get: <K extends keyof TreeViewRefs>(key: K) => TreeViewRefs[K];
        set: <K extends keyof TreeViewRefs>(
            key: K,
            value: TreeViewRefs[K],
        ) => void;
    };
    send: (event: TreeViewEvent) => void;
};

function abortLoadForNode(
    value: string,
    { context, refs }: Pick<ActionHelpers, "context" | "refs">,
) {
    const controllers = refs.get("abortControllers");
    const controller = controllers.get(value);
    if (controller) {
        controller.abort();
        controllers.delete(value);
    }
    const prevLoading = context.get("loadingValues");
    if (prevLoading.includes(value)) {
        context.set(
            "loadingValues",
            prevLoading.filter((v) => v !== value),
        );
    }
    const prevStatus = context.get("loadingStatus");
    if (prevStatus[value] === "loading") {
        context.set("loadingStatus", {
            ...prevStatus,
            [value]: "idle",
        });
    }
}

function maybeLoadChildrenForNode(
    value: string,
    { context, prop, refs, send }: ActionHelpers,
) {
    if (refs.get("stopped")) return;
    const loadChildren = prop("loadChildren");
    if (!loadChildren) return;

    const baseCollection = prop("collection");
    const loadedChildren = context.get("loadedChildren");
    if (Object.prototype.hasOwnProperty.call(loadedChildren, value)) return;

    const effectiveCollection = getEffectiveCollection(
        baseCollection,
        loadedChildren,
    );
    const entry = effectiveCollection.findNode(value);
    if (!entry || !entry.isBranch || entry.disabled) return;
    if (baseCollection.getNodeChildren(entry.node).length > 0) return;

    const controllers = refs.get("abortControllers");
    const existing = controllers.get(value);
    if (existing) {
        existing.abort();
        controllers.delete(value);
    }

    const controller = createAbortController();
    controllers.set(value, controller);

    const prevLoading = context.get("loadingValues");
    if (!prevLoading.includes(value)) {
        context.set("loadingValues", [...prevLoading, value]);
    }
    context.set("loadingStatus", {
        ...context.get("loadingStatus"),
        [value]: "loading",
    });

    let promise: Promise<any[]>;
    try {
        promise = Promise.resolve(
            loadChildren({
                value,
                indexPath: entry.indexPath,
                node: entry.node,
                signal: controller.signal,
            }),
        );
    } catch (error) {
        promise = Promise.reject(error);
    }

    promise.then(
        (children) => {
            if (
                controller.signal.aborted ||
                refs.get("stopped") ||
                refs.get("abortControllers").get(value) !== controller
            ) {
                return;
            }
            refs.get("abortControllers").delete(value);
            send({
                type: "LOAD_CHILDREN.COMPLETE",
                value,
                indexPath: entry.indexPath,
                node: entry.node,
                children,
            });
        },
        (error) => {
            if (
                controller.signal.aborted ||
                refs.get("stopped") ||
                refs.get("abortControllers").get(value) !== controller
            ) {
                return;
            }
            refs.get("abortControllers").delete(value);
            send({
                type: "LOAD_CHILDREN.ERROR",
                value,
                indexPath: entry.indexPath,
                node: entry.node,
                error,
            });
        },
    );
}

function reconcileExpandedLoads(helpers: ActionHelpers) {
    const prevExpanded = helpers.refs.get("lastExpanded");
    const nextExpanded = helpers.context.get("expandedValue");
    const added = nextExpanded.filter((v) => !prevExpanded.includes(v));
    const removed = prevExpanded.filter((v) => !nextExpanded.includes(v));
    helpers.refs.set("lastExpanded", [...nextExpanded]);

    for (const val of removed) {
        abortLoadForNode(val, helpers);
    }
    for (const val of added) {
        maybeLoadChildrenForNode(val, helpers);
    }
}

function applyExpandedTransition(
    helpers: ActionHelpers,
    prevExpanded: readonly string[],
    nextExpanded: string[],
    focusedValue: string | null,
) {
    if (!sameArray(prevExpanded, nextExpanded)) {
        helpers.context.set("expandedValue", nextExpanded);
        helpers.prop("onExpandedChange")?.({
            expandedValue: nextExpanded,
            focusedValue,
        });
    }

    reconcileExpandedLoads(helpers);
}

export const machine = createMachine<TreeViewSchema>({
    props({ props }) {
        return {
            id: "",
            dir: "ltr",
            collection: new TreeCollection({ rootNode: {} }),
            selectionMode: "single",
            expandOnClick: true,
            typeahead: true,
            ...props,
        };
    },

    refs() {
        return {
            anchorValue: null,
            typeaheadBuffer: "",
            typeaheadTimer: null,
            abortControllers: new Map<string, TreeViewAbortController>(),
            lastExpanded: [],
            stopped: false,
            onStop: null,
        };
    },

    effects: ["cleanupOnStop"],

    watch({ track, context, prop, refs, send }) {
        track(
            () => [prop("collection")],
            () => {
                const controllers = refs.get("abortControllers");
                for (const controller of controllers.values()) {
                    controller.abort();
                }
                controllers.clear();
                if (Object.keys(context.get("loadedChildren")).length > 0) {
                    context.set("loadedChildren", {});
                }
                if (context.get("loadingValues").length > 0) {
                    context.set("loadingValues", []);
                }
                if (Object.keys(context.get("loadingStatus")).length > 0) {
                    context.set("loadingStatus", {});
                }
                refs.set("lastExpanded", []);
                reconcileExpandedLoads({ context, prop, refs, send });
                const renamingValue = context.get("renamingValue");
                if (renamingValue !== null) {
                    const effectiveCollection = getEffectiveCollection(
                        prop("collection"),
                        context.get("loadedChildren"),
                    );
                    if (!effectiveCollection.findNode(renamingValue)) {
                        send({ type: "NODE.CANCEL_RENAME" });
                    }
                }
            },
        );
        track(
            () => [context.get("expandedValue")],
            () => {
                reconcileExpandedLoads({ context, prop, refs, send });
            },
        );
        track(
            () => [context.get("focusedValue")],
            () => {
                const focusedValue = context.get("focusedValue");
                const scrollToIndexFn = prop("scrollToIndexFn");
                if (focusedValue === null || !scrollToIndexFn) return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const visible = collection.getVisibleNodes(
                    context.get("expandedValue"),
                );
                const index = visible.findIndex(
                    (n) => n.value === focusedValue,
                );
                if (index >= 0) {
                    scrollToIndexFn({ index });
                }
            },
        );
    },

    context({ bindable, prop }) {
        return {
            expandedValue: bindable<string[]>(() => ({
                defaultValue: prop("defaultExpandedValue") ?? [],
                value: prop("expandedValue"),
            })),
            selectedValue: bindable<string[]>(() => ({
                defaultValue: prop("defaultSelectedValue") ?? [],
                value: prop("selectedValue"),
            })),
            focusedValue: bindable<string | null>(() => ({
                defaultValue: prop("defaultFocusedValue") ?? null,
                value: prop("focusedValue"),
            })),
            checkedValue: bindable<string[]>(() => ({
                defaultValue: prop("defaultCheckedValue") ?? [],
                value: prop("checkedValue"),
            })),
            loadingValues: bindable<string[]>(() => ({
                defaultValue: [],
            })),
            loadingStatus: bindable<Record<string, LoadingStatus>>(() => ({
                defaultValue: {},
            })),
            loadedChildren: bindable<Record<string, any[]>>(() => ({
                defaultValue: {},
            })),
            renamingValue: bindable<string | null>(() => ({
                defaultValue: null,
            })),
        };
    },

    initialState() {
        return "idle";
    },

    states: {
        idle: {
            on: {
                "NODE.CLICK": { actions: ["handleNodeClick"] },
                "NODE.FOCUS": { actions: ["setFocusedFromEvent"] },
                "NODE.BLUR": { actions: ["clearFocused"] },
                "NODE.ARROW_DOWN": { actions: ["focusNext"] },
                "NODE.ARROW_UP": { actions: ["focusPrev"] },
                "NODE.ARROW_RIGHT": { actions: ["handleArrowRight"] },
                "NODE.ARROW_LEFT": { actions: ["handleArrowLeft"] },
                "NODE.HOME": { actions: ["focusFirst"] },
                "NODE.END": { actions: ["focusLast"] },
                "NODE.SELECT": { actions: ["selectNode"] },
                "NODE.TOGGLE_EXPAND": { actions: ["toggleExpand"] },
                "NODE.EXPAND_SIBLINGS": { actions: ["expandSiblings"] },
                "NODE.SELECT_ALL": { actions: ["selectAll"] },
                "NODE.TYPEAHEAD": { actions: ["typeahead"] },
                "NODE.SELECT_PARENT": { actions: ["selectParent"] },
                "NODE.EXPAND_PARENT": { actions: ["expandParent"] },
                "NODE.TOGGLE_CHECKED": { actions: ["toggleChecked"] },
                "NODE.START_RENAME": {
                    guard: "canRenameNode",
                    target: "renaming",
                    actions: ["startRenaming"],
                },
                "EXPANDED.SET": { actions: ["setExpanded"] },
                "EXPANDED.EXPAND": { actions: ["expandNodes"] },
                "EXPANDED.COLLAPSE": { actions: ["collapseNodes"] },
                "SELECTED.SET": { actions: ["setSelected"] },
                "SELECTED.SELECT": { actions: ["selectNodes"] },
                "SELECTED.DESELECT": { actions: ["deselectNodes"] },
                "CHECKED.SET": { actions: ["setChecked"] },
                "FOCUSED.SET": { actions: ["setFocused"] },
                "FOCUSED.FOCUS": { actions: ["focusNode"] },
                "LOAD_CHILDREN.COMPLETE": { actions: ["handleLoadComplete"] },
                "LOAD_CHILDREN.ERROR": { actions: ["handleLoadError"] },
            },
        },
        renaming: {
            on: {
                "NODE.CANCEL_RENAME": {
                    target: "idle",
                    actions: ["cancelRenaming"],
                },
                "NODE.SUBMIT_RENAME": {
                    target: "idle",
                    actions: ["submitRenaming"],
                },
                "NODE.START_RENAME": {
                    guard: "canRenameNode",
                    target: "renaming",
                    actions: ["startRenaming"],
                },
                "EXPANDED.SET": { actions: ["setExpanded"] },
                "EXPANDED.EXPAND": { actions: ["expandNodes"] },
                "EXPANDED.COLLAPSE": { actions: ["collapseNodes"] },
                "SELECTED.SET": { actions: ["setSelected"] },
                "CHECKED.SET": { actions: ["setChecked"] },
                "LOAD_CHILDREN.COMPLETE": { actions: ["handleLoadComplete"] },
                "LOAD_CHILDREN.ERROR": { actions: ["handleLoadError"] },
            },
        },
    },

    implementations: {
        effects: {
            cleanupOnStop({ context, prop, refs, send }) {
                refs.set("stopped", false);
                reconcileExpandedLoads({ context, prop, refs, send });
                return () => {
                    refs.set("stopped", true);
                    const timer = refs.get("typeaheadTimer");
                    if (timer) {
                        clearTimeout(timer);
                        refs.set("typeaheadTimer", null);
                    }
                    refs.set("typeaheadBuffer", "");
                    const controllers = refs.get("abortControllers");
                    for (const controller of controllers.values()) {
                        controller.abort();
                    }
                    controllers.clear();
                    refs.set("lastExpanded", []);
                    if (context.get("loadingValues").length > 0) {
                        context.set("loadingValues", []);
                    }
                    const prevStatus = context.get("loadingStatus");
                    let hasLoading = false;
                    const nextStatus: Record<string, LoadingStatus> =
                        Object.create(null);
                    for (const [k, v] of Object.entries(prevStatus)) {
                        if (v === "loading") {
                            nextStatus[k] = "idle";
                            hasLoading = true;
                        } else {
                            nextStatus[k] = v;
                        }
                    }
                    if (hasLoading) {
                        context.set("loadingStatus", nextStatus);
                    }
                    refs.get("onStop")?.();
                };
            },
        },
        guards: {
            canRenameNode({ context, prop, event }) {
                if (event.type !== "NODE.START_RENAME") return false;
                const canRename = prop("canRename");
                if (!canRename) return false;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const entry = collection.findNode(event.value);
                if (!entry || entry.disabled) return false;
                return Boolean(canRename(entry.node, entry.indexPath));
            },
        },
        actions: {
            handleNodeClick({ context, prop, refs, event, send }) {
                if (event.type !== "NODE.CLICK") return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const expanded = context.get("expandedValue");
                const entry = collection.findVisibleNode(event.value, expanded);
                if (entry?.disabled) return;

                if (context.get("focusedValue") !== event.value) {
                    context.set("focusedValue", event.value);
                    prop("onFocusChange")?.({ focusedValue: event.value });
                }

                const mode = prop("selectionMode") ?? "single";
                const prevSelected = context.get("selectedValue");
                let nextSelected: string[];
                if (mode === "multiple") {
                    if (event.shiftKey && refs.get("anchorValue")) {
                        nextSelected = collection.getRangeValues(
                            refs.get("anchorValue")!,
                            event.value,
                            expanded,
                        );
                    } else if (event.ctrlKey || event.metaKey) {
                        nextSelected = prevSelected.includes(event.value)
                            ? prevSelected.filter((v) => v !== event.value)
                            : [...prevSelected, event.value];
                        refs.set("anchorValue", event.value);
                    } else {
                        nextSelected = [event.value];
                        refs.set("anchorValue", event.value);
                    }
                } else {
                    nextSelected = [event.value];
                    refs.set("anchorValue", event.value);
                }

                if (!sameArray(prevSelected, nextSelected)) {
                    context.set("selectedValue", nextSelected);
                    prop("onSelectionChange")?.({
                        selectedValue: nextSelected,
                        focusedValue: event.value,
                    });
                }

                if (event.isBranch && prop("expandOnClick") !== false) {
                    const nextExpanded = expanded.includes(event.value)
                        ? expanded.filter((v) => v !== event.value)
                        : [...expanded, event.value];
                    applyExpandedTransition(
                        { context, prop, refs, send },
                        expanded,
                        nextExpanded,
                        event.value,
                    );
                }
            },

            setFocusedFromEvent({ context, prop, event }) {
                if (event.type !== "NODE.FOCUS") return;
                if (context.get("focusedValue") === event.value) return;
                context.set("focusedValue", event.value);
                prop("onFocusChange")?.({ focusedValue: event.value });
            },

            clearFocused({ context, prop }) {
                if (context.get("focusedValue") === null) return;
                context.set("focusedValue", null);
                prop("onFocusChange")?.({ focusedValue: null });
            },

            focusNext({ context, prop, refs, event }) {
                if (event.type !== "NODE.ARROW_DOWN") return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const expanded = context.get("expandedValue");
                const current = context.get("focusedValue");
                const next = current
                    ? collection.getNextNode(current, expanded)
                    : collection.getFirstNode(expanded);
                if (!next) return;
                if (next.value !== current) {
                    context.set("focusedValue", next.value);
                    prop("onFocusChange")?.({ focusedValue: next.value });
                }
                if (
                    event.shiftKey &&
                    (prop("selectionMode") ?? "single") === "multiple"
                ) {
                    const anchor =
                        refs.get("anchorValue") ?? current ?? next.value;
                    if (refs.get("anchorValue") === null) {
                        refs.set("anchorValue", anchor);
                    }
                    const nextSelected = collection.getRangeValues(
                        anchor,
                        next.value,
                        expanded,
                    );
                    if (
                        !sameArray(context.get("selectedValue"), nextSelected)
                    ) {
                        context.set("selectedValue", nextSelected);
                        prop("onSelectionChange")?.({
                            selectedValue: nextSelected,
                            focusedValue: next.value,
                        });
                    }
                }
            },

            focusPrev({ context, prop, refs, event }) {
                if (event.type !== "NODE.ARROW_UP") return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const expanded = context.get("expandedValue");
                const current = context.get("focusedValue");
                const prev = current
                    ? collection.getPrevNode(current, expanded)
                    : collection.getLastNode(expanded);
                if (!prev) return;
                if (prev.value !== current) {
                    context.set("focusedValue", prev.value);
                    prop("onFocusChange")?.({ focusedValue: prev.value });
                }
                if (
                    event.shiftKey &&
                    (prop("selectionMode") ?? "single") === "multiple"
                ) {
                    const anchor =
                        refs.get("anchorValue") ?? current ?? prev.value;
                    if (refs.get("anchorValue") === null) {
                        refs.set("anchorValue", anchor);
                    }
                    const nextSelected = collection.getRangeValues(
                        anchor,
                        prev.value,
                        expanded,
                    );
                    if (
                        !sameArray(context.get("selectedValue"), nextSelected)
                    ) {
                        context.set("selectedValue", nextSelected);
                        prop("onSelectionChange")?.({
                            selectedValue: nextSelected,
                            focusedValue: prev.value,
                        });
                    }
                }
            },

            focusFirst({ context, prop, refs, event }) {
                if (event.type !== "NODE.HOME") return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const expanded = context.get("expandedValue");
                const current = context.get("focusedValue");
                const first = collection.getFirstNode(expanded);
                if (!first) return;
                if (first.value !== current) {
                    context.set("focusedValue", first.value);
                    prop("onFocusChange")?.({ focusedValue: first.value });
                }
                if (
                    event.shiftKey &&
                    (prop("selectionMode") ?? "single") === "multiple"
                ) {
                    const anchor =
                        refs.get("anchorValue") ?? current ?? first.value;
                    if (refs.get("anchorValue") === null) {
                        refs.set("anchorValue", anchor);
                    }
                    const nextSelected = collection.getRangeValues(
                        anchor,
                        first.value,
                        expanded,
                    );
                    if (
                        !sameArray(context.get("selectedValue"), nextSelected)
                    ) {
                        context.set("selectedValue", nextSelected);
                        prop("onSelectionChange")?.({
                            selectedValue: nextSelected,
                            focusedValue: first.value,
                        });
                    }
                }
            },

            focusLast({ context, prop, refs, event }) {
                if (event.type !== "NODE.END") return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const expanded = context.get("expandedValue");
                const current = context.get("focusedValue");
                const last = collection.getLastNode(expanded);
                if (!last) return;
                if (last.value !== current) {
                    context.set("focusedValue", last.value);
                    prop("onFocusChange")?.({ focusedValue: last.value });
                }
                if (
                    event.shiftKey &&
                    (prop("selectionMode") ?? "single") === "multiple"
                ) {
                    const anchor =
                        refs.get("anchorValue") ?? current ?? last.value;
                    if (refs.get("anchorValue") === null) {
                        refs.set("anchorValue", anchor);
                    }
                    const nextSelected = collection.getRangeValues(
                        anchor,
                        last.value,
                        expanded,
                    );
                    if (
                        !sameArray(context.get("selectedValue"), nextSelected)
                    ) {
                        context.set("selectedValue", nextSelected);
                        prop("onSelectionChange")?.({
                            selectedValue: nextSelected,
                            focusedValue: last.value,
                        });
                    }
                }
            },

            handleArrowRight({ context, prop, refs, send }) {
                const current = context.get("focusedValue");
                if (!current) return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const expanded = context.get("expandedValue");
                const entry = collection.findVisibleNode(current, expanded);
                if (!entry || !entry.isBranch || entry.disabled) return;
                if (!expanded.includes(current)) {
                    const nextExpanded = [...expanded, current];
                    applyExpandedTransition(
                        { context, prop, refs, send },
                        expanded,
                        nextExpanded,
                        current,
                    );
                } else {
                    const firstChild = collection.getFirstChildValue(current);
                    if (firstChild) {
                        context.set("focusedValue", firstChild);
                        prop("onFocusChange")?.({ focusedValue: firstChild });
                    }
                }
            },

            handleArrowLeft({ context, prop, refs, send }) {
                const current = context.get("focusedValue");
                if (!current) return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const expanded = context.get("expandedValue");
                const entry = collection.findVisibleNode(current, expanded);
                if (!entry) return;
                if (
                    entry.isBranch &&
                    !entry.disabled &&
                    expanded.includes(current)
                ) {
                    const nextExpanded = expanded.filter((v) => v !== current);
                    applyExpandedTransition(
                        { context, prop, refs, send },
                        expanded,
                        nextExpanded,
                        current,
                    );
                } else if (entry.parentValue) {
                    context.set("focusedValue", entry.parentValue);
                    prop("onFocusChange")?.({
                        focusedValue: entry.parentValue,
                    });
                }
            },

            selectNode({ context, prop, refs, event }) {
                if (event.type !== "NODE.SELECT") return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const expanded = context.get("expandedValue");
                const entry = collection.findVisibleNode(event.value, expanded);
                if (entry?.disabled) return;

                const mode = prop("selectionMode") ?? "single";
                const prevSelected = context.get("selectedValue");
                let nextSelected: string[];
                if (mode === "multiple") {
                    if (event.shiftKey && refs.get("anchorValue")) {
                        nextSelected = collection.getRangeValues(
                            refs.get("anchorValue")!,
                            event.value,
                            expanded,
                        );
                    } else if (event.toggle) {
                        nextSelected = prevSelected.includes(event.value)
                            ? prevSelected.filter((v) => v !== event.value)
                            : [...prevSelected, event.value];
                        refs.set("anchorValue", event.value);
                    } else {
                        nextSelected = [event.value];
                        refs.set("anchorValue", event.value);
                    }
                } else {
                    nextSelected = [event.value];
                    refs.set("anchorValue", event.value);
                }

                if (!sameArray(prevSelected, nextSelected)) {
                    context.set("selectedValue", nextSelected);
                    prop("onSelectionChange")?.({
                        selectedValue: nextSelected,
                        focusedValue: context.get("focusedValue"),
                    });
                }
            },

            toggleExpand({ context, prop, refs, event, send }) {
                if (event.type !== "NODE.TOGGLE_EXPAND") return;
                const expanded = context.get("expandedValue");
                const nextExpanded = expanded.includes(event.value)
                    ? expanded.filter((v) => v !== event.value)
                    : [...expanded, event.value];
                applyExpandedTransition(
                    { context, prop, refs, send },
                    expanded,
                    nextExpanded,
                    context.get("focusedValue"),
                );
            },

            expandSiblings({ context, prop, refs, event, send }) {
                if (event.type !== "NODE.EXPAND_SIBLINGS") return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const expanded = context.get("expandedValue");
                const siblings = collection.getSiblingBranchValues(
                    event.value,
                    expanded,
                );
                const nextExpanded = unique([...expanded, ...siblings]);
                if (sameArray(expanded, nextExpanded)) return;
                applyExpandedTransition(
                    { context, prop, refs, send },
                    expanded,
                    nextExpanded,
                    context.get("focusedValue"),
                );
            },

            selectAll({ context, prop }) {
                if ((prop("selectionMode") ?? "single") !== "multiple") return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const all = collection
                    .getVisibleNodes(context.get("expandedValue"))
                    .filter((entry) => !entry.disabled)
                    .map((entry) => entry.value);
                if (sameArray(context.get("selectedValue"), all)) return;
                context.set("selectedValue", all);
                prop("onSelectionChange")?.({
                    selectedValue: all,
                    focusedValue: context.get("focusedValue"),
                });
            },

            typeahead({ context, prop, refs, event }) {
                if (event.type !== "NODE.TYPEAHEAD") return;
                if (prop("typeahead") === false) return;
                const prevTimer = refs.get("typeaheadTimer");
                if (prevTimer) clearTimeout(prevTimer);
                const buffer = refs.get("typeaheadBuffer") + event.key;
                refs.set("typeaheadBuffer", buffer);
                refs.set(
                    "typeaheadTimer",
                    setTimeout(() => {
                        refs.set("typeaheadBuffer", "");
                        refs.set("typeaheadTimer", null);
                    }, 350),
                );
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const match = collection.searchByTypeahead(
                    buffer,
                    context.get("focusedValue"),
                    context.get("expandedValue"),
                );
                if (!match || match.value === context.get("focusedValue")) {
                    return;
                }
                context.set("focusedValue", match.value);
                prop("onFocusChange")?.({ focusedValue: match.value });
            },

            selectParent({ context, prop, refs, event }) {
                if (event.type !== "NODE.SELECT_PARENT") return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const parentValue = collection.getParentValue(event.value);
                if (!parentValue) return;
                const parentEntry = collection.findNode(parentValue);
                if (!parentEntry || parentEntry.disabled) return;
                const nextSelected = [parentValue];
                refs.set("anchorValue", parentValue);
                if (!sameArray(context.get("selectedValue"), nextSelected)) {
                    context.set("selectedValue", nextSelected);
                    prop("onSelectionChange")?.({
                        selectedValue: nextSelected,
                        focusedValue: context.get("focusedValue"),
                    });
                }
            },

            expandParent({ context, prop, refs, event, send }) {
                if (event.type !== "NODE.EXPAND_PARENT") return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const ancestors = collection.getAncestorValues(event.value);
                if (ancestors.length === 0) return;
                const prevExpanded = context.get("expandedValue");
                const nextExpanded = unique([...prevExpanded, ...ancestors]);
                if (sameArray(prevExpanded, nextExpanded)) return;
                applyExpandedTransition(
                    { context, prop, refs, send },
                    prevExpanded,
                    nextExpanded,
                    context.get("focusedValue"),
                );
            },

            toggleChecked({ context, prop, event }) {
                if (event.type !== "NODE.TOGGLE_CHECKED") return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const entry = collection.findNode(event.value);
                if (!entry || entry.disabled) return;

                const prevChecked = context.get("checkedValue");
                const currentMap = computeCheckedMap(collection, prevChecked);
                const shouldCheck = currentMap[event.value] !== true;

                const nextSet = new Set<string>();
                for (const [k, v] of Object.entries(currentMap)) {
                    if (v === true) nextSet.add(k);
                }
                for (const v of prevChecked) {
                    if (
                        !Object.prototype.hasOwnProperty.call(currentMap, v) ||
                        collection.findNode(v)?.disabled
                    ) {
                        nextSet.add(v);
                    }
                }

                const descendants = collection.getDescendantValues(
                    event.value,
                    { includeDisabled: false },
                );
                if (shouldCheck) {
                    nextSet.add(event.value);
                    for (const d of descendants) nextSet.add(d);
                } else {
                    nextSet.delete(event.value);
                    for (const d of descendants) nextSet.delete(d);
                }

                const ancestors = collection.getAncestorValues(event.value);
                for (const anc of ancestors) {
                    const ancEntry = collection.findNode(anc);
                    if (!ancEntry || ancEntry.disabled) continue;
                    const nonDisabledChildren = collection
                        .getNodeChildren(ancEntry.node)
                        .filter((c) => !collection.isNodeDisabled(c));
                    if (nonDisabledChildren.length === 0) continue;
                    const allChecked = nonDisabledChildren.every((c) =>
                        nextSet.has(collection.getNodeValue(c)),
                    );
                    if (allChecked) {
                        nextSet.add(anc);
                    } else {
                        nextSet.delete(anc);
                    }
                }

                const nextChecked = Array.from(nextSet);
                if (!sameArray(context.get("checkedValue"), nextChecked)) {
                    context.set("checkedValue", nextChecked);
                    prop("onCheckedChange")?.({ checkedValue: nextChecked });
                }
            },

            setChecked({ context, prop, event }) {
                if (event.type !== "CHECKED.SET") return;
                const next = unique(event.value);
                if (sameArray(context.get("checkedValue"), next)) return;
                context.set("checkedValue", next);
                prop("onCheckedChange")?.({ checkedValue: next });
            },

            startRenaming({ context, prop, event }) {
                if (event.type !== "NODE.START_RENAME") return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const entry = collection.findNode(event.value);
                if (!entry) return;
                context.set("renamingValue", event.value);
                prop("onRenameStart")?.({
                    value: event.value,
                    indexPath: entry.indexPath,
                });
            },

            cancelRenaming({ context }) {
                context.set("renamingValue", null);
            },

            submitRenaming({ context, prop, event }) {
                if (event.type !== "NODE.SUBMIT_RENAME") return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const entry = collection.findNode(event.value);
                if (!entry) {
                    context.set("renamingValue", null);
                    return;
                }
                const indexPath = entry.indexPath;
                const allowed = prop("onBeforeRename")?.({
                    value: event.value,
                    indexPath,
                    label: event.label,
                });
                context.set("renamingValue", null);
                if (allowed === false) return;
                prop("onRenameComplete")?.({
                    value: event.value,
                    indexPath,
                    label: event.label,
                });
            },

            setExpanded({ context, prop, refs, event, send }) {
                if (event.type !== "EXPANDED.SET") return;
                const prev = context.get("expandedValue");
                const next = unique(event.value);
                if (sameArray(prev, next)) return;
                applyExpandedTransition(
                    { context, prop, refs, send },
                    prev,
                    next,
                    context.get("focusedValue"),
                );
            },

            expandNodes({ context, prop, refs, event, send }) {
                if (event.type !== "EXPANDED.EXPAND") return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const prev = context.get("expandedValue");
                const targets = event.value ?? collection.getBranchValues();
                const next = unique([...prev, ...targets]);
                const alreadyExpandedTargets = targets.filter((v) =>
                    prev.includes(v),
                );
                applyExpandedTransition(
                    { context, prop, refs, send },
                    prev,
                    next,
                    context.get("focusedValue"),
                );
                const committedExpanded = context.get("expandedValue");
                for (const val of alreadyExpandedTargets) {
                    if (committedExpanded.includes(val)) {
                        maybeLoadChildrenForNode(val, {
                            context,
                            prop,
                            refs,
                            send,
                        });
                    }
                }
            },

            collapseNodes({ context, prop, refs, event, send }) {
                if (event.type !== "EXPANDED.COLLAPSE") return;
                const prev = context.get("expandedValue");
                const next =
                    event.value === undefined
                        ? []
                        : prev.filter((v) => !event.value!.includes(v));
                if (sameArray(prev, next)) return;
                applyExpandedTransition(
                    { context, prop, refs, send },
                    prev,
                    next,
                    context.get("focusedValue"),
                );
            },

            setSelected({ context, prop, event }) {
                if (event.type !== "SELECTED.SET") return;
                const next = unique(event.value);
                if (sameArray(context.get("selectedValue"), next)) return;
                context.set("selectedValue", next);
                prop("onSelectionChange")?.({
                    selectedValue: next,
                    focusedValue: context.get("focusedValue"),
                });
            },

            selectNodes({ context, prop, event }) {
                if (event.type !== "SELECTED.SELECT") return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const targets =
                    event.value ??
                    collection
                        .getVisibleNodes(context.get("expandedValue"))
                        .filter((entry) => !entry.disabled)
                        .map((entry) => entry.value);
                const next = unique([
                    ...context.get("selectedValue"),
                    ...targets,
                ]);
                if (sameArray(context.get("selectedValue"), next)) return;
                context.set("selectedValue", next);
                prop("onSelectionChange")?.({
                    selectedValue: next,
                    focusedValue: context.get("focusedValue"),
                });
            },

            deselectNodes({ context, prop, event }) {
                if (event.type !== "SELECTED.DESELECT") return;
                const prev = context.get("selectedValue");
                const next =
                    event.value === undefined
                        ? []
                        : prev.filter((v) => !event.value!.includes(v));
                if (sameArray(prev, next)) return;
                context.set("selectedValue", next);
                prop("onSelectionChange")?.({
                    selectedValue: next,
                    focusedValue: context.get("focusedValue"),
                });
            },

            setFocused({ context, prop, event }) {
                if (event.type !== "FOCUSED.SET") return;
                if (context.get("focusedValue") === event.value) return;
                context.set("focusedValue", event.value);
                prop("onFocusChange")?.({ focusedValue: event.value });
            },

            focusNode({ context, prop, event }) {
                if (event.type !== "FOCUSED.FOCUS") return;
                const collection = getEffectiveCollection(
                    prop("collection"),
                    context.get("loadedChildren"),
                );
                const expanded = context.get("expandedValue");
                let target: string | null = null;
                if (event.value !== undefined) {
                    const entry = collection.findNode(event.value);
                    if (!entry || entry.disabled) return;
                    target = entry.value;
                } else {
                    target = collection.getFirstNode(expanded)?.value ?? null;
                }
                if (target === null || context.get("focusedValue") === target) {
                    return;
                }
                context.set("focusedValue", target);
                prop("onFocusChange")?.({ focusedValue: target });
            },

            handleLoadComplete({ context, prop, refs, event, send }) {
                if (event.type !== "LOAD_CHILDREN.COMPLETE") return;
                context.set(
                    "loadingValues",
                    context
                        .get("loadingValues")
                        .filter((v) => v !== event.value),
                );
                const nextStatus: Record<string, LoadingStatus> = Object.assign(
                    Object.create(null),
                    context.get("loadingStatus"),
                );
                nextStatus[event.value] = "loaded";
                context.set("loadingStatus", nextStatus);
                const nextLoadedChildren: Record<string, any[]> = Object.assign(
                    Object.create(null),
                    context.get("loadedChildren"),
                );
                nextLoadedChildren[event.value] = event.children;
                context.set("loadedChildren", nextLoadedChildren);
                prop("onLoadChildrenComplete")?.({
                    value: event.value,
                    indexPath: event.indexPath,
                    node: event.node,
                    children: event.children,
                });
                if (refs.get("stopped")) return;

                const effectiveCollection = getEffectiveCollection(
                    prop("collection"),
                    nextLoadedChildren,
                );
                const expandedSet = new Set(context.get("expandedValue"));
                const controllers = refs.get("abortControllers");
                const descendants = effectiveCollection.getDescendantValues(
                    event.value,
                    { includeDisabled: false },
                );
                for (const descValue of descendants) {
                    if (!expandedSet.has(descValue)) continue;
                    if (
                        Object.prototype.hasOwnProperty.call(
                            nextLoadedChildren,
                            descValue,
                        )
                    ) {
                        continue;
                    }
                    if (controllers.has(descValue)) continue;
                    const status = Object.prototype.hasOwnProperty.call(
                        nextStatus,
                        descValue,
                    )
                        ? nextStatus[descValue]
                        : "idle";
                    if (status === "error") continue;
                    maybeLoadChildrenForNode(descValue, {
                        context,
                        prop,
                        refs,
                        send,
                    });
                }
            },

            handleLoadError({ context, prop, event }) {
                if (event.type !== "LOAD_CHILDREN.ERROR") return;
                context.set(
                    "loadingValues",
                    context
                        .get("loadingValues")
                        .filter((v) => v !== event.value),
                );
                context.set("loadingStatus", {
                    ...context.get("loadingStatus"),
                    [event.value]: "error",
                });
                prop("onLoadChildrenError")?.({
                    value: event.value,
                    indexPath: event.indexPath,
                    node: event.node,
                    error: event.error,
                });
            },
        },
    },
});
