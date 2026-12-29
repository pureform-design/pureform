// The list: a view the registry styles, holding each list item in an `item` view. It gives its
// items its variants as their defaults, and in a segmented list each item its place among the
// tiles, which rounds its corners.

import { listAnatomy } from "@pureform/anatomy";
import {
    filterEntries,
    isEntryGroup,
    isEntrySeparator,
    isPresent,
    listItemPosition,
    listSelection,
} from "@pureform/binding-core";
import type {
    ListContentProps,
    ListEntry,
    ListInstances,
    ListItemData,
    ListPart,
    ListRootOwnProps,
} from "@pureform/binding-core";
import { useMemo } from "react";
import type { ReactNode } from "react";

import { overDefaults } from "../defaults";
import { ListDefaults, ListItem } from "../list-item/list-item";
import type { ListItemProps } from "../list-item/list-item";
import { testIdOf, withEngine } from "../parts";
import { Separator } from "../separator";
import { useNativeSlotReader } from "../slot-props";
import type { InnerPropsOf, NativeSlotProps } from "../slot-props";
import { useComponentSlots } from "../styles";

/** What the list gives every list item under the item's own: its keyed `style` and
 *  `slotProps`, `tokens` and `testId`. */
export type ListItemDefaults = InnerPropsOf<ListItemProps>;

/** What each part renders as, for its keyed `style` and `slotProps`. */
export interface ListHosts {
    readonly root: "View";
    readonly item: "View";
    readonly subheader: "Text";
}

export interface ListProps
    extends
        Omit<ListRootOwnProps, "unstyled">,
        ListContentProps<ReactNode>,
        NativeSlotProps<ListHosts, ListInstances<ListItemData<ReactNode>>> {
    readonly "aria-label"?: string | undefined;
    /** Every list item's `style`, `slotProps`, `tokens` and `testId`, under the item's own. */
    readonly listItemProps?: ListItemDefaults | undefined;
}

type ListRenderRow =
    | {
          readonly kind: "subheader";
          readonly key: string;
          readonly label: ReactNode;
      }
    | { readonly kind: "separator"; readonly key: string }
    | {
          readonly kind: "item";
          readonly key: string | number;
          readonly item: ListItemData<ReactNode>;
          readonly index: number;
          readonly runIndex: number;
          readonly runLength: number;
          readonly groupDisabled: boolean;
      };

const buildListRows = (
    input: readonly ListEntry<ReactNode>[],
): ListRenderRow[] => {
    const entries = filterEntries(input);
    const rows: ListRenderRow[] = [];
    let itemIndex = 0;
    let i = 0;
    while (i < entries.length) {
        const entry = entries[i]!;
        if (isEntrySeparator(entry)) {
            rows.push({ kind: "separator", key: `__pf_sep_${i}` });
            i++;
            continue;
        }
        if (isEntryGroup(entry)) {
            if (isPresent(entry.label)) {
                rows.push({
                    kind: "subheader",
                    key: entry.id ?? `__pf_grp_${i}`,
                    label: entry.label,
                });
            }
            const runLength = entry.items.length;
            const groupDisabled = Boolean(entry.disabled);
            for (let r = 0; r < runLength; r++) {
                const item = entry.items[r]!;
                rows.push({
                    kind: "item",
                    key: item.value ?? itemIndex,
                    item,
                    index: itemIndex,
                    runIndex: r,
                    runLength,
                    groupDisabled,
                });
                itemIndex++;
            }
            i++;
            continue;
        }
        const runStart = i;
        while (
            i < entries.length &&
            !isEntrySeparator(entries[i]!) &&
            !isEntryGroup(entries[i]!)
        ) {
            i++;
        }
        const runLength = i - runStart;
        for (let r = 0; r < runLength; r++) {
            const item = entries[runStart + r] as ListItemData<ReactNode>;
            rows.push({
                kind: "item",
                key: item.value ?? itemIndex,
                item,
                index: itemIndex,
                runIndex: r,
                runLength,
                groupDisabled: false,
            });
            itemIndex++;
        }
    }
    return rows;
};

function ListImpl(props: ListProps): ReactNode {
    const nativeSlots = useNativeSlotReader("list");
    const { styles: s, views: v } = useComponentSlots<ListPart>(
        "list",
        listSelection(props),
    );
    const { density, selectedColor, leadingType } = props;
    const defaults = useMemo(
        () => ({ density, selectedColor, leadingType }),
        [density, selectedColor, leadingType],
    );
    const rows = useMemo(() => buildListRows(props.items ?? []), [props.items]);
    const segmented = props.variant === "segmented";
    const id = (part: ListPart) => testIdOf(listAnatomy, part, props.testId);
    const slot = nativeSlots(props);
    const each = slot.each("item");
    return (
        <ListDefaults value={defaults}>
            <v.root.View
                {...slot.props("root")}
                role="list"
                {...(props["aria-label"] === undefined
                    ? {}
                    : { "aria-label": props["aria-label"] })}
                style={slot.style("root", s.root)}
                testID={id("root")}
            >
                {rows.map((row) => {
                    if (row.kind === "subheader") {
                        return (
                            <v.subheader.Text
                                {...slot.props("subheader")}
                                key={row.key}
                                style={slot.style("subheader", s.subheader)}
                                testID={id("subheader")}
                            >
                                {row.label}
                            </v.subheader.Text>
                        );
                    }
                    if (row.kind === "separator") {
                        return <Separator key={row.key} />;
                    }
                    const { value: _value, ...item } = row.item;
                    const instance = each
                        ? { index: row.index, item: row.item }
                        : undefined;
                    return (
                        <v.item.View
                            {...slot.props("item", instance)}
                            key={row.key}
                            role="listitem"
                            style={slot.style("item", s.item, instance)}
                            testID={id("item")}
                        >
                            <ListItem
                                {...overDefaults(
                                    props.listItemProps as
                                        | ListItemProps
                                        | undefined,
                                    item as ListItemProps,
                                )}
                                disabled={
                                    Boolean(item.disabled) || row.groupDisabled
                                }
                                position={
                                    item.position ??
                                    listItemPosition(
                                        row.runIndex,
                                        row.runLength,
                                        segmented,
                                    )
                                }
                            />
                        </v.item.View>
                    );
                })}
            </v.root.View>
        </ListDefaults>
    );
}

/** Material's list: `<List variant="segmented" items={[{ headline: "Inbox" }, …]} />`. Each item
 *  is a `ListItem`, which takes the list's density, color, and leading type, and
 *  `listItemProps`' tokens, unless it sets its own. `tokens` are the list's own. */
export const List = withEngine(ListImpl, "List");
