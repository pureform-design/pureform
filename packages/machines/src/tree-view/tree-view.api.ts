import type {
    NodeProps,
    NodeState,
    TreeViewApi,
    TreeViewService,
} from "./tree-view.types";

export function connect<T = unknown>(
    service: TreeViewService<T>,
): TreeViewApi<T> {
    const { context, prop, send } = service;
    const id = prop("id");
    const ids = prop("ids");
    const collection = prop("collection");
    const expandedValue = context.get("expandedValue");
    const selectedValue = context.get("selectedValue");
    const focusedValue = context.get("focusedValue");
    const firstVisibleValue =
        collection.getFirstNode(expandedValue)?.value ?? null;

    const getNodeId = (value: string): string =>
        ids?.node?.(value) ?? `tree:${id}:node:${value}`;

    return {
        collection,
        expandedValue,
        selectedValue,
        focusedValue,
        selectionMode: prop("selectionMode") ?? "single",
        dir: prop("dir") ?? "ltr",
        rootId: ids?.root ?? `tree:${id}`,
        treeId: ids?.tree ?? `tree:${id}:tree`,
        labelId: ids?.label ?? `tree:${id}:label`,
        firstVisibleValue,
        getNodeId,
        getNodeState(props: NodeProps<T>): NodeState {
            const value = collection.getNodeValue(props.node);
            const isBranch = collection.isBranchNode(props.node);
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
            };
        },
        expand(value?: string[]) {
            send({ type: "EXPANDED.EXPAND", value });
        },
        collapse(value?: string[]) {
            send({ type: "EXPANDED.COLLAPSE", value });
        },
        select(value?: string[]) {
            send({ type: "SELECTED.SELECT", value });
        },
        deselect(value?: string[]) {
            send({ type: "SELECTED.DESELECT", value });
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
    };
}
