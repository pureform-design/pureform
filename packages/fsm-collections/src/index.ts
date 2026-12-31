// Portable list collection and non-reactive selection memory (replaces @zag-js/collection).

export interface CollectionOptions<T> {
    readonly items: readonly T[];
    readonly itemToValue?: ((item: T) => string) | undefined;
    readonly itemToString?: ((item: T) => string) | undefined;
    readonly isItemDisabled?: ((item: T) => boolean) | undefined;
    readonly groupBy?: ((item: T) => string) | undefined;
}

export interface ListCollection<T = unknown> {
    readonly items: readonly T[];
    readonly size: number;
    getItemValue(item: T | null | undefined): string | null;
    getItemDisabled(item: T | null | undefined): boolean;
    stringifyItem(item: T | null | undefined): string | null;
    stringify(value: string | null): string | null;
    stringifyMany(values: readonly string[]): string[];
    find(value: string | null | undefined): T | null;
    findMany(values: readonly string[]): T[];
    has(value: string | null | undefined): boolean;
    indexOf(value: string | null | undefined): number;
    at(index: number): T | null;
    firstValue: string | null;
    lastValue: string | null;
    getNextValue(
        value: string | null,
        step?: number,
        clamp?: boolean,
    ): string | null;
    getPreviousValue(
        value: string | null,
        step?: number,
        clamp?: boolean,
    ): string | null;
    getByTypeahead(query: string, currentValue: string | null): string | null;
    group(): Array<[string, T[]]>;
    filter(
        predicate: (itemString: string, index: number, item: T) => boolean,
    ): ListCollection<T>;
}

function defaultItemToValue<T>(item: T): string {
    if (typeof item === "string") return item;
    if (item && typeof item === "object") {
        if (
            "value" in item &&
            typeof (item as { value?: unknown }).value === "string"
        ) {
            return (item as { value: string }).value;
        }
        if ("id" in item && typeof (item as { id?: unknown }).id === "string") {
            return (item as { id: string }).id;
        }
    }
    return String(item);
}

function defaultItemToString<T>(item: T): string {
    if (typeof item === "string") return item;
    if (item && typeof item === "object") {
        if (
            "label" in item &&
            typeof (item as { label?: unknown }).label === "string"
        ) {
            return (item as { label: string }).label;
        }
        if (
            "value" in item &&
            typeof (item as { value?: unknown }).value === "string"
        ) {
            return (item as { value: string }).value;
        }
    }
    return String(item);
}

function defaultIsItemDisabled<T>(item: T): boolean {
    if (item && typeof item === "object" && "disabled" in item) {
        return Boolean((item as { disabled?: unknown }).disabled);
    }
    return false;
}

export function createListCollection<T>(
    options: CollectionOptions<T>,
): ListCollection<T> {
    const items = options.items;
    const itemToValue = options.itemToValue ?? defaultItemToValue;
    const itemToString = options.itemToString ?? defaultItemToString;
    const isItemDisabled = options.isItemDisabled ?? defaultIsItemDisabled;
    const groupBy = options.groupBy;

    const valueToIndex = new Map<string, number>();
    for (let i = 0; i < items.length; i++) {
        const val = itemToValue(items[i]!);
        if (!valueToIndex.has(val)) {
            valueToIndex.set(val, i);
        }
    }

    const getItemValue = (item: T | null | undefined): string | null =>
        item == null ? null : itemToValue(item);

    const getItemDisabled = (item: T | null | undefined): boolean =>
        item == null ? false : isItemDisabled(item);

    const stringifyItem = (item: T | null | undefined): string | null =>
        item == null ? null : itemToString(item);

    const find = (value: string | null | undefined): T | null => {
        if (value == null) return null;
        const idx = valueToIndex.get(value);
        return idx === undefined ? null : (items[idx] ?? null);
    };

    const indexOf = (value: string | null | undefined): number => {
        if (value == null) return -1;
        return valueToIndex.get(value) ?? -1;
    };

    const findFirstEnabled = (): string | null => {
        for (const item of items) {
            if (!isItemDisabled(item)) return itemToValue(item);
        }
        return null;
    };

    const findLastEnabled = (): string | null => {
        for (let i = items.length - 1; i >= 0; i--) {
            if (!isItemDisabled(items[i]!)) return itemToValue(items[i]!);
        }
        return null;
    };

    const getNextValue = (
        value: string | null,
        step = 1,
        clamp = false,
    ): string | null => {
        if (items.length === 0) return null;
        const startIdx = value == null ? -1 : indexOf(value);
        let idx = startIdx + step;
        while (idx < items.length) {
            if (idx >= 0 && !isItemDisabled(items[idx]!)) {
                return itemToValue(items[idx]!);
            }
            idx++;
        }
        return clamp ? findLastEnabled() : null;
    };

    const getPreviousValue = (
        value: string | null,
        step = 1,
        clamp = false,
    ): string | null => {
        if (items.length === 0) return null;
        const startIdx = value == null ? items.length : indexOf(value);
        let idx = startIdx - step;
        while (idx >= 0) {
            if (idx < items.length && !isItemDisabled(items[idx]!)) {
                return itemToValue(items[idx]!);
            }
            idx--;
        }
        return clamp ? findFirstEnabled() : null;
    };

    const getByTypeahead = (
        query: string,
        currentValue: string | null,
    ): string | null => {
        const normalized = query.trim().toLowerCase();
        if (!normalized || items.length === 0) return null;

        const currentIdx = currentValue != null ? indexOf(currentValue) : -1;
        const repeated =
            normalized.length > 1 &&
            normalized.split("").every((ch) => ch === normalized[0]);
        const needle = repeated ? normalized[0]! : normalized;
        const startOffset =
            repeated || normalized.length === 1
                ? (currentIdx + 1) % items.length
                : Math.max(0, currentIdx);

        for (let i = 0; i < items.length; i++) {
            const idx = (startOffset + i) % items.length;
            const item = items[idx]!;
            if (isItemDisabled(item)) continue;
            const label = itemToString(item).trim().toLowerCase();
            if (label.startsWith(needle)) {
                return itemToValue(item);
            }
        }
        return null;
    };

    return {
        items,
        size: items.length,
        getItemValue,
        getItemDisabled,
        stringifyItem,
        stringify(value) {
            return stringifyItem(find(value));
        },
        stringifyMany(values) {
            return values
                .map((v) => stringifyItem(find(v)))
                .filter((s): s is string => s !== null);
        },
        find,
        findMany(values) {
            return values
                .map((v) => find(v))
                .filter((item): item is T => item !== null);
        },
        has(value) {
            return value != null && valueToIndex.has(value);
        },
        indexOf,
        at(index) {
            return items[index] ?? null;
        },
        get firstValue() {
            return findFirstEnabled();
        },
        get lastValue() {
            return findLastEnabled();
        },
        getNextValue,
        getPreviousValue,
        getByTypeahead,
        group() {
            if (!groupBy) return [["", [...items]]];
            const map = new Map<string, T[]>();
            for (const item of items) {
                const key = groupBy(item);
                let bucket = map.get(key);
                if (!bucket) {
                    bucket = [];
                    map.set(key, bucket);
                }
                bucket.push(item);
            }
            return [...map.entries()];
        },
        filter(predicate) {
            const filtered = items.filter((item, index) =>
                predicate(itemToString(item), index, item),
            );
            return createListCollection({
                items: filtered,
                itemToValue,
                itemToString,
                isItemDisabled,
                groupBy,
            });
        },
    };
}

export interface GridCollectionOptions<T> extends CollectionOptions<T> {
    readonly columnCount: number;
}

export interface GridCollection<T = unknown> extends ListCollection<T> {
    readonly columnCount: number;
    getRowCount(): number;
    getNextRowValue(value: string | null, loop?: boolean): string | null;
    getPreviousRowValue(value: string | null, loop?: boolean): string | null;
    getFirstInRow(value: string | null): string | null;
    getLastInRow(value: string | null): string | null;
    filter(
        predicate: (itemString: string, index: number, item: T) => boolean,
    ): GridCollection<T>;
}

export function createGridCollection<T>(
    options: GridCollectionOptions<T>,
): GridCollection<T> {
    const base = createListCollection(options);
    const columnCount = Math.max(1, Math.floor(options.columnCount));
    const items = base.items;

    const getRowCount = (): number => Math.ceil(items.length / columnCount);

    const getNextRowValue = (
        value: string | null,
        loop = false,
    ): string | null => {
        if (items.length === 0) return null;
        if (value == null) return base.firstValue;
        const idx = base.indexOf(value);
        if (idx === -1) return base.firstValue;

        const col = idx % columnCount;
        let nextIdx = idx + columnCount;
        while (nextIdx < items.length) {
            const item = items[nextIdx]!;
            if (!base.getItemDisabled(item)) {
                return base.getItemValue(item);
            }
            nextIdx += columnCount;
        }
        if (loop) {
            let wrapIdx = col;
            while (wrapIdx < idx && wrapIdx < items.length) {
                const item = items[wrapIdx]!;
                if (!base.getItemDisabled(item)) {
                    return base.getItemValue(item);
                }
                wrapIdx += columnCount;
            }
        }
        return null;
    };

    const getPreviousRowValue = (
        value: string | null,
        loop = false,
    ): string | null => {
        if (items.length === 0) return null;
        if (value == null) return base.lastValue;
        const idx = base.indexOf(value);
        if (idx === -1) return base.lastValue;

        const col = idx % columnCount;
        let prevIdx = idx - columnCount;
        while (prevIdx >= 0) {
            const item = items[prevIdx]!;
            if (!base.getItemDisabled(item)) {
                return base.getItemValue(item);
            }
            prevIdx -= columnCount;
        }
        if (loop) {
            const lastRow = getRowCount() - 1;
            let wrapIdx = lastRow * columnCount + col;
            if (wrapIdx >= items.length) {
                wrapIdx -= columnCount;
            }
            while (wrapIdx > idx) {
                const item = items[wrapIdx]!;
                if (!base.getItemDisabled(item)) {
                    return base.getItemValue(item);
                }
                wrapIdx -= columnCount;
            }
        }
        return null;
    };

    const getFirstInRow = (value: string | null): string | null => {
        if (items.length === 0) return null;
        if (value == null) return base.firstValue;
        const idx = base.indexOf(value);
        if (idx === -1) return base.firstValue;
        const rowStart = Math.floor(idx / columnCount) * columnCount;
        const rowEnd = Math.min(rowStart + columnCount - 1, items.length - 1);
        for (let i = rowStart; i <= rowEnd; i++) {
            const item = items[i]!;
            if (!base.getItemDisabled(item)) {
                return base.getItemValue(item);
            }
        }
        return null;
    };

    const getLastInRow = (value: string | null): string | null => {
        if (items.length === 0) return null;
        if (value == null) return base.lastValue;
        const idx = base.indexOf(value);
        if (idx === -1) return base.lastValue;
        const rowStart = Math.floor(idx / columnCount) * columnCount;
        const rowEnd = Math.min(rowStart + columnCount - 1, items.length - 1);
        for (let i = rowEnd; i >= rowStart; i--) {
            const item = items[i]!;
            if (!base.getItemDisabled(item)) {
                return base.getItemValue(item);
            }
        }
        return null;
    };

    return {
        ...base,
        get firstValue() {
            return base.firstValue;
        },
        get lastValue() {
            return base.lastValue;
        },
        columnCount,
        getRowCount,
        getNextRowValue,
        getPreviousRowValue,
        getFirstInRow,
        getLastInRow,
        filter(predicate) {
            const filtered = items.filter((item, index) =>
                predicate(base.stringifyItem(item) ?? "", index, item),
            );
            return createGridCollection({
                ...options,
                items: filtered,
                columnCount,
            });
        },
    };
}

export const gridCollection = createGridCollection;

export function isGridCollection<T = unknown>(
    collection: ListCollection<T> | null | undefined,
): collection is GridCollection<T> {
    return (
        collection != null &&
        typeof (collection as Partial<GridCollection<T>>).columnCount ===
            "number" &&
        typeof (collection as Partial<GridCollection<T>>).getNextRowValue ===
            "function" &&
        typeof (collection as Partial<GridCollection<T>>)
            .getPreviousRowValue === "function"
    );
}

/** Non-reactive selection item memory: keeps resolved item objects by value so selected
 *  labels survive collection filtering without triggering reactive watch/set cascades. */
export interface SelectionMemory<T> {
    remember(collection: ListCollection<T>, values: readonly string[]): void;
    resolve(collection: ListCollection<T>, values: readonly string[]): T[];
    clear(): void;
}

export function createSelectionMemory<T>(): SelectionMemory<T> {
    const map = new Map<string, T>();
    return {
        remember(collection, values) {
            const keep = new Set(values);
            for (const key of [...map.keys()]) {
                if (!keep.has(key)) {
                    map.delete(key);
                }
            }
            for (const v of values) {
                const item = collection.find(v);
                if (item !== null) {
                    map.set(v, item);
                }
            }
        },
        resolve(collection, values) {
            const result: T[] = [];
            for (const v of values) {
                const fromCollection = collection.find(v);
                if (fromCollection !== null) {
                    map.set(v, fromCollection);
                    result.push(fromCollection);
                } else {
                    const cached = map.get(v);
                    if (cached !== undefined) {
                        result.push(cached);
                    }
                }
            }
            return result;
        },
        clear() {
            map.clear();
        },
    };
}
