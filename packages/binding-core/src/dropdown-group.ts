// Mutual exclusivity for anchored dropdowns (Select, Autocomplete, Menu, Popover, DockedDatePicker,
// FabMenu): opening one closes every other currently open dropdown outside its ancestor chain, so
// submenus and dropdowns nested inside a Popover keep their enclosing surface open while sibling
// dropdowns never stack. Controlled dropdowns only have their `close` callback invoked (reporting
// `onOpenChange({ open: false })`) and stay open unless their owner updates `open`.

/** One open dropdown registered with a `DropdownGroup`. */
export interface DropdownEntry {
    /** Stable identity for this dropdown instance. */
    readonly id: symbol;
    /** The enclosing dropdown's id (a parent menu for a submenu, or a popover holding a dropdown),
     *  whose ancestor chain stays open when this dropdown opens. */
    readonly parentId?: symbol | undefined;
    /** Requests that this dropdown close without restoring focus to its trigger. */
    readonly close: () => void;
}

/** Coordinates mutually exclusive dropdowns across components. */
export interface DropdownGroup {
    /** Marks `entry` open and requests every other open entry outside its ancestor chain to close. */
    open(entry: DropdownEntry): void;
    /** Removes `id` once closed or unmounted. */
    close(id: symbol): void;
}

/** Creates an isolated dropdown exclusivity group. */
export function createDropdownGroup(): DropdownGroup {
    const active = new Map<symbol, DropdownEntry>();

    const ancestorsOf = (entry: DropdownEntry): Set<symbol> => {
        const keep = new Set<symbol>([entry.id]);
        let current = entry.parentId;
        while (current !== undefined && !keep.has(current)) {
            keep.add(current);
            current = active.get(current)?.parentId;
        }
        return keep;
    };

    const isDescendantOf = (
        entry: DropdownEntry,
        ancestorId: symbol,
    ): boolean => {
        const seen = new Set<symbol>([entry.id]);
        let current = entry.parentId;
        while (current !== undefined && !seen.has(current)) {
            if (current === ancestorId) return true;
            seen.add(current);
            current = active.get(current)?.parentId;
        }
        return false;
    };

    return {
        open(entry) {
            active.set(entry.id, entry);
            const keep = ancestorsOf(entry);
            // Snapshot in reverse insertion order so nested children close before their parents
            // and synchronous `close(id)` calls can't disturb iteration. Keep both ancestors and
            // already-registered descendants (e.g. when a child effect registers before its parent).
            const toClose: DropdownEntry[] = [];
            for (const other of active.values()) {
                if (!keep.has(other.id) && !isDescendantOf(other, entry.id)) {
                    toClose.push(other);
                }
            }
            for (let i = toClose.length - 1; i >= 0; i -= 1) {
                toClose[i]?.close();
            }
        },
        close(id) {
            active.delete(id);
        },
    };
}

/** The default group shared by every participating dropdown in the current runtime. */
export const sharedDropdownGroup: DropdownGroup = createDropdownGroup();
