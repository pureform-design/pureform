import { computeCheckedMap, getEffectiveCollection } from "./tree-view.machine";
import type {
    CheckedState,
    LoadingStatus,
    NodeProps,
    NodeState,
    TreeViewApi,
    TreeViewService,
} from "./tree-view.types";

export function connect<T = unknown>(
    service: TreeViewService<T>,
): TreeViewApi<T> {
    const { context, prop, send, state } = service;
    const id = prop("id");
    const ids = prop("ids");
    const loadedChildren = context.get("loadedChildren");
    const collection = getEffectiveCollection(
        prop("collection"),
        loadedChildren,
    );
    const expandedValue = context.get("expandedValue");
    const selectedValue = context.get("selectedValue");
    const focusedValue = context.get("focusedValue");
    const checkedValue = context.get("checkedValue");
    const loadingValues = context.get("loadingValues");
    const loadingStatus = context.get("loadingStatus");
    const renamingValue = context.get("renamingValue");
    const renaming = state.matches("renaming");
    const firstVisibleValue =
        collection.getFirstNode(expandedValue)?.value ?? null;

    let cachedCheckedMap: Record<string, CheckedState> | null = null;
    const getCheckedMap = (): Record<string, CheckedState> => {
        if (!cachedCheckedMap) {
            cachedCheckedMap = computeCheckedMap(collection, checkedValue);
        }
        return cachedCheckedMap;
    };

    const getNodeId = (value: string): string =>
        ids?.node?.(value) ?? `tree:${id}:node:${value}`;

    const getLoadingStatus = (value: string): LoadingStatus =>
        Object.prototype.hasOwnProperty.call(loadingStatus, value)
            ? loadingStatus[value]!
            : "idle";

    return {
        collection,
        expandedValue,
        selectedValue,
        focusedValue,
        checkedValue,
        loadingValues,
        loadingStatus,
        renamingValue,
        renaming,
        selectionMode: prop("selectionMode") ?? "single",
        dir: prop("dir") ?? "ltr",
        rootId: ids?.root ?? `tree:${id}`,
        treeId: ids?.tree ?? `tree:${id}:tree`,
        labelId: ids?.label ?? `tree:${id}:label`,
        firstVisibleValue,
        translations: prop("translations"),
        getNodeId,
        getNodeState(props: NodeProps<T>): NodeState {
            const value = collection.getNodeValue(props.node);
            const isBranch = collection.isBranchNode(props.node);
            const checkedMap = getCheckedMap();
            return {
                id: getNodeId(value),
                value,
                indexPath: props.indexPath,
                depth: props.indexPath.length,
                isBranch,
                expanded: isBranch && expandedValue.includes(value),
                selected: selectedValue.includes(value),
                focused: focusedValue === value,
                disabled: collection.isNodeDisabled(props.node),
                loading: loadingValues.includes(value),
                checked: checkedMap[value] ?? false,
                renaming: renaming && renamingValue === value,
            };
        },
        getVisibleNodes() {
            return collection.getVisibleNodes(expandedValue);
        },
        getCheckedMap,
        getLoadingStatus,
        focus(value?: string) {
            send({ type: "FOCUSED.FOCUS", value });
        },
        expand(value?: string[]) {
            send({ type: "EXPANDED.EXPAND", value });
        },
        collapse(value?: string[]) {
            send({ type: "EXPANDED.COLLAPSE", value });
        },
        expandParent(value: string) {
            send({ type: "NODE.EXPAND_PARENT", value });
        },
        select(value?: string[]) {
            send({ type: "SELECTED.SELECT", value });
        },
        deselect(value?: string[]) {
            send({ type: "SELECTED.DESELECT", value });
        },
        selectParent(value: string) {
            send({ type: "NODE.SELECT_PARENT", value });
        },
        toggleChecked(value: string) {
            send({ type: "NODE.TOGGLE_CHECKED", value });
        },
        startRenaming(value: string) {
            send({ type: "NODE.START_RENAME", value });
        },
        cancelRenaming() {
            send({ type: "NODE.CANCEL_RENAME" });
        },
        submitRenaming(value: string, label: string) {
            send({ type: "NODE.SUBMIT_RENAME", value, label });
        },
        setExpandedValue(value: string[]) {
            send({ type: "EXPANDED.SET", value });
        },
        setSelectedValue(value: string[]) {
            send({ type: "SELECTED.SET", value });
        },
        setFocusedValue(value: string | null) {
            send({ type: "FOCUSED.SET", value });
        },
        setCheckedValue(value: string[]) {
            send({ type: "CHECKED.SET", value });
        },
    };
}
