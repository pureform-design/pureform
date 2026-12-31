export type TreeCollectionOptions<T> = {
    readonly rootNode: T;
    readonly nodeToValue?: ((node: T) => string) | undefined;
    readonly nodeToString?: ((node: T) => string) | undefined;
    readonly nodeToChildren?: ((node: T) => T[] | undefined) | undefined;
    readonly nodeToChildrenCount?:
        | ((node: T) => number | undefined)
        | undefined;
    readonly isNodeDisabled?: ((node: T) => boolean) | undefined;
};

export type TreeNodeEntry<T> = {
    readonly node: T;
    readonly value: string;
    readonly indexPath: number[];
    readonly depth: number;
    readonly isBranch: boolean;
    readonly disabled: boolean;
    readonly parentValue: string | null;
};

export type VisibleTreeNode<T> = TreeNodeEntry<T>;

export class TreeCollection<T = unknown> {
    readonly rootNode: T;
    private readonly nodeToValueFn: (node: T) => string;
    private readonly nodeToStringFn: (node: T) => string;
    private readonly nodeToChildrenFn: (node: T) => T[] | undefined;
    private readonly nodeToChildrenCountFn:
        | ((node: T) => number | undefined)
        | undefined;
    private readonly isNodeDisabledFn: (node: T) => boolean;
    private readonly loadedChildrenMap: Readonly<Record<string, T[]>>;

    constructor(
        options: TreeCollectionOptions<T>,
        loadedChildren: Readonly<Record<string, T[]>> = {},
    ) {
        this.rootNode = options.rootNode;
        this.nodeToValueFn =
            options.nodeToValue ??
            ((node) =>
                String(
                    (node as { id?: unknown; value?: unknown }).value ??
                        (node as { id?: unknown }).id ??
                        "",
                ));
        this.nodeToStringFn =
            options.nodeToString ??
            ((node) =>
                String(
                    (node as { name?: unknown; label?: unknown }).name ??
                        (node as { label?: unknown }).label ??
                        this.nodeToValueFn(node),
                ));
        this.nodeToChildrenFn =
            options.nodeToChildren ??
            ((node) => (node as { children?: T[] }).children);
        this.nodeToChildrenCountFn = options.nodeToChildrenCount;
        this.isNodeDisabledFn =
            options.isNodeDisabled ??
            ((node) => Boolean((node as { disabled?: unknown }).disabled));
        this.loadedChildrenMap = loadedChildren;
    }

    withLoadedChildren(
        loadedChildren: Readonly<Record<string, T[]>>,
    ): TreeCollection<T> {
        if (Object.keys(loadedChildren).length === 0) return this;
        return new TreeCollection<T>(
            {
                rootNode: this.rootNode,
                nodeToValue: this.nodeToValueFn,
                nodeToString: this.nodeToStringFn,
                nodeToChildren: this.nodeToChildrenFn,
                nodeToChildrenCount: this.nodeToChildrenCountFn,
                isNodeDisabled: this.isNodeDisabledFn,
            },
            loadedChildren,
        );
    }

    getNodeValue(node: T): string {
        return this.nodeToValueFn(node);
    }

    getNodeString(node: T): string {
        return this.nodeToStringFn(node);
    }

    getNodeChildren(node: T): T[] {
        const direct = this.nodeToChildrenFn(node);
        if (direct && direct.length > 0) return direct;
        const value = this.getNodeValue(node);
        if (
            value &&
            Object.prototype.hasOwnProperty.call(this.loadedChildrenMap, value)
        ) {
            return this.loadedChildrenMap[value]!;
        }
        return direct ?? [];
    }

    getNodeChildrenCount(node: T): number {
        const children = this.getNodeChildren(node);
        if (children.length > 0) return children.length;
        return this.nodeToChildrenCountFn?.(node) ?? 0;
    }

    isBranchNode(node: T): boolean {
        const children = this.nodeToChildrenFn(node);
        if (Array.isArray(children)) return true;
        if ((this.nodeToChildrenCountFn?.(node) ?? 0) > 0) return true;
        const value = this.getNodeValue(node);
        return Boolean(
            value &&
            Object.prototype.hasOwnProperty.call(this.loadedChildrenMap, value),
        );
    }

    isNodeDisabled(node: T): boolean {
        return this.isNodeDisabledFn(node);
    }

    findNode(value: string): TreeNodeEntry<T> | undefined {
        const walk = (
            parent: T,
            parentValue: string | null,
            parentPath: number[],
        ): TreeNodeEntry<T> | undefined => {
            const children = this.getNodeChildren(parent);
            for (let i = 0; i < children.length; i += 1) {
                const child = children[i]!;
                const childValue = this.getNodeValue(child);
                const indexPath = [...parentPath, i];
                const isBranch = this.isBranchNode(child);
                const disabled = this.isNodeDisabled(child);
                if (childValue === value) {
                    return {
                        node: child,
                        value: childValue,
                        indexPath,
                        depth: indexPath.length,
                        isBranch,
                        disabled,
                        parentValue,
                    };
                }
                if (isBranch) {
                    const nested = walk(child, childValue, indexPath);
                    if (nested) return nested;
                }
            }
            return undefined;
        };
        return walk(this.rootNode, null, []);
    }

    getParentValue(value: string): string | null {
        return this.findNode(value)?.parentValue ?? null;
    }

    getAncestorValues(value: string): string[] {
        const ancestors: string[] = [];
        let current = this.getParentValue(value);
        while (current !== null) {
            ancestors.push(current);
            current = this.getParentValue(current);
        }
        return ancestors;
    }

    getDescendantValues(
        value: string,
        options?: { includeDisabled?: boolean | undefined },
    ): string[] {
        const includeDisabled = options?.includeDisabled ?? false;
        const entry = this.findNode(value);
        if (!entry || !entry.isBranch) return [];
        const result: string[] = [];
        const walk = (parent: T) => {
            for (const child of this.getNodeChildren(parent)) {
                const disabled = this.isNodeDisabled(child);
                if (!includeDisabled && disabled) continue;
                result.push(this.getNodeValue(child));
                if (this.isBranchNode(child)) {
                    walk(child);
                }
            }
        };
        walk(entry.node);
        return result;
    }

    at(indexPath: readonly number[]): T | undefined {
        let current: T = this.rootNode;
        for (const index of indexPath) {
            const children = this.getNodeChildren(current);
            const next = children[index];
            if (next === undefined) return undefined;
            current = next;
        }
        return current;
    }

    getBranchValues(): string[] {
        const branches: string[] = [];
        const walk = (node: T) => {
            for (const child of this.getNodeChildren(node)) {
                if (this.isBranchNode(child)) {
                    branches.push(this.getNodeValue(child));
                    walk(child);
                }
            }
        };
        walk(this.rootNode);
        return branches;
    }

    getVisibleNodes(expandedValues: readonly string[]): VisibleTreeNode<T>[] {
        const expanded = new Set(expandedValues);
        const result: VisibleTreeNode<T>[] = [];
        const walk = (
            parent: T,
            parentValue: string | null,
            parentPath: number[],
        ) => {
            const children = this.getNodeChildren(parent);
            for (let i = 0; i < children.length; i += 1) {
                const child = children[i]!;
                const value = this.getNodeValue(child);
                const indexPath = [...parentPath, i];
                const isBranch = this.isBranchNode(child);
                const disabled = this.isNodeDisabled(child);
                result.push({
                    node: child,
                    value,
                    indexPath,
                    depth: indexPath.length,
                    isBranch,
                    disabled,
                    parentValue,
                });
                if (isBranch && expanded.has(value)) {
                    walk(child, value, indexPath);
                }
            }
        };
        walk(this.rootNode, null, []);
        return result;
    }

    findVisibleNode(
        value: string,
        expandedValues: readonly string[],
    ): VisibleTreeNode<T> | undefined {
        return this.getVisibleNodes(expandedValues).find(
            (entry) => entry.value === value,
        );
    }

    getFirstNode(
        expandedValues: readonly string[],
    ): VisibleTreeNode<T> | undefined {
        return this.getVisibleNodes(expandedValues).find(
            (entry) => !entry.disabled,
        );
    }

    getLastNode(
        expandedValues: readonly string[],
    ): VisibleTreeNode<T> | undefined {
        const visible = this.getVisibleNodes(expandedValues);
        for (let i = visible.length - 1; i >= 0; i -= 1) {
            if (!visible[i]!.disabled) return visible[i];
        }
        return undefined;
    }

    getNextNode(
        value: string,
        expandedValues: readonly string[],
    ): VisibleTreeNode<T> | undefined {
        const visible = this.getVisibleNodes(expandedValues);
        const index = visible.findIndex((entry) => entry.value === value);
        if (index === -1) return this.getFirstNode(expandedValues);
        for (let i = index + 1; i < visible.length; i += 1) {
            if (!visible[i]!.disabled) return visible[i];
        }
        return undefined;
    }

    getPrevNode(
        value: string,
        expandedValues: readonly string[],
    ): VisibleTreeNode<T> | undefined {
        const visible = this.getVisibleNodes(expandedValues);
        const index = visible.findIndex((entry) => entry.value === value);
        if (index === -1) return this.getLastNode(expandedValues);
        for (let i = index - 1; i >= 0; i -= 1) {
            if (!visible[i]!.disabled) return visible[i];
        }
        return undefined;
    }

    getFirstChildValue(value: string): string | null {
        const findNode = (parent: T): T | undefined => {
            for (const child of this.getNodeChildren(parent)) {
                if (this.getNodeValue(child) === value) return child;
                const nested = findNode(child);
                if (nested) return nested;
            }
            return undefined;
        };
        const target = findNode(this.rootNode);
        if (!target) return null;
        for (const child of this.getNodeChildren(target)) {
            if (!this.isNodeDisabled(child)) return this.getNodeValue(child);
        }
        return null;
    }

    getSiblingBranchValues(
        value: string,
        expandedValues: readonly string[],
    ): string[] {
        const visible = this.getVisibleNodes(expandedValues);
        const entry = visible.find((item) => item.value === value);
        if (!entry) return [];
        return visible
            .filter(
                (item) =>
                    item.parentValue === entry.parentValue &&
                    item.isBranch &&
                    !item.disabled,
            )
            .map((item) => item.value);
    }

    getRangeValues(
        fromValue: string,
        toValue: string,
        expandedValues: readonly string[],
    ): string[] {
        const visible = this.getVisibleNodes(expandedValues);
        const fromIdx = visible.findIndex((entry) => entry.value === fromValue);
        const toIdx = visible.findIndex((entry) => entry.value === toValue);
        if (fromIdx === -1 || toIdx === -1) return [toValue];
        const start = Math.min(fromIdx, toIdx);
        const end = Math.max(fromIdx, toIdx);
        return visible
            .slice(start, end + 1)
            .filter((entry) => !entry.disabled)
            .map((entry) => entry.value);
    }

    searchByTypeahead(
        query: string,
        currentValue: string | null,
        expandedValues: readonly string[],
    ): VisibleTreeNode<T> | undefined {
        const needle = query.toLowerCase();
        const visible = this.getVisibleNodes(expandedValues).filter(
            (entry) => !entry.disabled,
        );
        if (visible.length === 0) return undefined;
        const startIndex = currentValue
            ? visible.findIndex((entry) => entry.value === currentValue)
            : -1;
        const ordered =
            startIndex >= 0
                ? [
                      ...visible.slice(startIndex + 1),
                      ...visible.slice(0, startIndex + 1),
                  ]
                : visible;
        return ordered.find((entry) =>
            this.getNodeString(entry.node).toLowerCase().startsWith(needle),
        );
    }
}

export function collection<T = unknown>(
    options: TreeCollectionOptions<T>,
): TreeCollection<T> {
    return new TreeCollection<T>(options);
}
