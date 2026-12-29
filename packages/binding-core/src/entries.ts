// Shared entry-union types and pure collection helpers for ready-made list/menu components:
// items, 1-level groups (`kind: "group"`), and visual separators (`kind: "separator"`).

/** A visual divider between items or groups in a ready-made collection. */
export interface EntrySeparator {
    readonly kind: "separator";
    readonly key?: string | undefined;
}

/** A 1-level group of items in a ready-made collection. */
export interface EntryGroup<Item, Label = unknown> {
    readonly kind: "group";
    readonly id?: string | undefined;
    readonly label?: Label | undefined;
    readonly disabled?: boolean | undefined;
    readonly items: readonly Item[];
}

/** A single entry in a ready-made collection: a plain item, a group of items, or a separator. */
export type CollectionEntry<Item, Label = unknown> =
    | Item
    | EntryGroup<Item, Label>
    | EntrySeparator;

/** A contiguous segment of a grouped menu surface: either an explicit group, an anonymous run of
 *  bare items wrapped as a tile (`anonymous: true`), or a separator between tiles. */
export type EntrySegment<Item, Label = unknown> =
    | {
          readonly kind: "group";
          readonly id: string;
          readonly label?: Label | undefined;
          readonly disabled?: boolean | undefined;
          readonly items: readonly Item[];
          readonly anonymous: boolean;
      }
    | EntrySeparator;

/** Whether an entry is a separator (`kind: "separator"`). */
export const isEntrySeparator = <Item, Label>(
    entry: CollectionEntry<Item, Label>,
): entry is EntrySeparator =>
    typeof entry === "object" &&
    entry !== null &&
    "kind" in entry &&
    entry.kind === "separator";

/** Whether an entry is a group (`kind: "group"`). */
export const isEntryGroup = <Item, Label>(
    entry: CollectionEntry<Item, Label>,
): entry is EntryGroup<Item, Label> =>
    typeof entry === "object" &&
    entry !== null &&
    "kind" in entry &&
    entry.kind === "group";

/** Whether an entry list contains at least one explicit group. */
export const hasEntryGroups = <Item, Label>(
    entries: readonly CollectionEntry<Item, Label>[] | undefined,
): boolean => (entries ? entries.some(isEntryGroup) : false);

/** Filters a collection's entries (optional predicate), drops groups that become empty, and
 *  collapses leading, trailing, and consecutive separators. */
export const filterEntries = <Item, Label>(
    entries: readonly CollectionEntry<Item, Label>[],
    predicate?: (item: Item, group?: EntryGroup<Item, Label>) => boolean,
): CollectionEntry<Item, Label>[] => {
    const out: CollectionEntry<Item, Label>[] = [];
    let pendingSeparator: EntrySeparator | undefined;
    for (const entry of entries) {
        if (isEntrySeparator(entry)) {
            if (out.length > 0 && pendingSeparator === undefined) {
                pendingSeparator = entry;
            }
            continue;
        }
        if (isEntryGroup(entry)) {
            const kept = predicate
                ? entry.items.filter((item) => predicate(item, entry))
                : entry.items;
            if (kept.length === 0) continue;
            if (pendingSeparator) {
                out.push(pendingSeparator);
                pendingSeparator = undefined;
            }
            out.push(kept === entry.items ? entry : { ...entry, items: kept });
            continue;
        }
        if (predicate && !predicate(entry, undefined)) continue;
        if (pendingSeparator) {
            out.push(pendingSeparator);
            pendingSeparator = undefined;
        }
        out.push(entry);
    }
    return out;
};

/** Returns every visible leaf item in exact display order, propagating `group.disabled` to its
 *  items so FSM collections and keyboard navigation see the same disabled state as the DOM. */
export const flattenEntries = <Item, Label>(
    entries: readonly CollectionEntry<Item, Label>[],
): Item[] => {
    const out: Item[] = [];
    for (const entry of entries) {
        if (isEntrySeparator(entry)) continue;
        if (isEntryGroup(entry)) {
            for (const item of entry.items) {
                if (
                    entry.disabled &&
                    typeof item === "object" &&
                    item !== null &&
                    !(item as { readonly disabled?: boolean | undefined })
                        .disabled
                ) {
                    out.push({ ...item, disabled: true });
                } else {
                    out.push(item);
                }
            }
            continue;
        }
        out.push(entry);
    }
    return out;
};

/** Segments pruned entries for a `grouped` tile surface: each explicit group stays a group tile
 *  (`anonymous: false`), and each contiguous run of bare items is wrapped in an anonymous tile
 *  (`anonymous: true`, with a synthetic id) so outer tiles receive `data-first`/`data-last`. */
export const segmentEntries = <Item, Label>(
    entries: readonly CollectionEntry<Item, Label>[],
): EntrySegment<Item, Label>[] => {
    const pruned = filterEntries(entries);
    const out: EntrySegment<Item, Label>[] = [];
    let bare: Item[] = [];
    let run = 0;
    let group = 0;
    const flush = () => {
        if (bare.length === 0) return;
        out.push({
            kind: "group",
            id: `__pf_run_${run++}`,
            items: bare,
            anonymous: true,
        });
        bare = [];
    };
    for (const entry of pruned) {
        if (isEntrySeparator(entry)) {
            flush();
            out.push(entry);
            continue;
        }
        if (isEntryGroup(entry)) {
            flush();
            out.push({
                ...entry,
                id: entry.id ?? `__pf_group_${group++}`,
                anonymous: false,
            });
            continue;
        }
        bare.push(entry);
    }
    flush();
    return out;
};
