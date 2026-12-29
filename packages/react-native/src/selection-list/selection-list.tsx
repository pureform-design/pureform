// The selection list: a list whose rows are options, each an interactive list item marked with
// `aria-selected`, which its selected colors read. A press selects one: one in a `single` list
// (the default), any number in a `multiple` list.

import { listAnatomy } from "@pureform/anatomy";
import {
    filterEntries,
    flattenEntries,
    isEntryGroup,
    isEntrySeparator,
    isPresent,
    listItemPosition,
    listSelection,
    selectionListDefaults,
} from "@pureform/binding-core";
import type {
    ListPart,
    ListInstances,
    SelectionListContentProps,
    SelectionListEntry,
    SelectionListItem,
    SelectionListRootOwnProps,
} from "@pureform/binding-core";
import { useMachine } from "@pureform/fsm-react-native";
import * as selectionList from "@pureform/machines/selection-list";
import { useId, useMemo } from "react";
import type { ReactNode } from "react";

import { overDefaults } from "../defaults";
import { ListDefaults, ListItem } from "../list-item/list-item";
import type { ListItemProps } from "../list-item/list-item";
import type { ListItemDefaults } from "../list/list";
import { testIdOf, withEngine } from "../parts";
import { Separator } from "../separator";
import { useNativeSlotReader } from "../slot-props";
import type { NativeSlotProps } from "../slot-props";
import { useComponentSlots } from "../styles";

/** What each part renders as, for its keyed `style` and `slotProps`. */
export interface SelectionListHosts {
    readonly root: "View";
    readonly item: "View";
    readonly subheader: "Text";
}

export interface SelectionListProps
    extends
        Omit<SelectionListRootOwnProps, "unstyled">,
        SelectionListContentProps<ReactNode>,
        NativeSlotProps<
            SelectionListHosts,
            ListInstances<SelectionListItem<ReactNode>>
        > {
    readonly "aria-label"?: string | undefined;
    /** Every option's `style`, `slotProps`, `tokens` and `testId`, under the option's own. */
    readonly listItemProps?: ListItemDefaults | undefined;
}

type SelectionListRenderRow =
    | {
          readonly kind: "subheader";
          readonly key: string;
          readonly label: ReactNode;
      }
    | { readonly kind: "separator"; readonly key: string }
    | {
          readonly kind: "item";
          readonly item: SelectionListItem<ReactNode>;
          readonly index: number;
          readonly runIndex: number;
          readonly runLength: number;
          readonly groupDisabled: boolean;
      };

const buildSelectionListRows = (
    input: readonly SelectionListEntry<ReactNode>[],
): SelectionListRenderRow[] => {
    const entries = filterEntries(input);
    const rows: SelectionListRenderRow[] = [];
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
            const item = entries[runStart + r] as SelectionListItem<ReactNode>;
            rows.push({
                kind: "item",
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

function SelectionListImpl(props: SelectionListProps): ReactNode {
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
    const entries = useMemo(() => props.items ?? [], [props.items]);
    const items = useMemo(() => flattenEntries(entries), [entries]);
    const rows = useMemo(() => buildSelectionListRows(entries), [entries]);
    const { selectionMode, deselectable } = selectionListDefaults(props);
    const collection = useMemo(
        () =>
            selectionList.collection({
                items,
                itemToValue: (item) => item.value,
                itemToString: (item) =>
                    item.textValue ??
                    (typeof item.headline === "string"
                        ? item.headline
                        : item.value),
                isItemDisabled: (item) => Boolean(item.disabled),
            }),
        [items],
    );
    const machineId = useId();
    const service = useMachine(selectionList.machine, {
        id: machineId,
        collection,
        value: props.value,
        defaultValue: props.defaultValue ?? [],
        selectionMode,
        deselectable,
        disabled: props.disabled,
        onValueChange: (details) =>
            props.onValueChange?.({ value: [...details.value] }),
    });
    const api = selectionList.createApi(service);
    const value = api.value;
    const press = (key: string) => api.selectValue(key);
    const segmented = props.variant === "segmented";
    const id = (part: ListPart) => testIdOf(listAnatomy, part, props.testId);
    const slot = nativeSlots(props);
    const each = slot.each("item");
    return (
        <ListDefaults value={defaults}>
            <v.root.View
                {...slot.props("root")}
                role="listbox"
                aria-multiselectable={selectionMode === "multiple"}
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
                    const {
                        value: key,
                        textValue: _textValue,
                        disabled,
                        ...item
                    } = row.item;
                    const instance = each
                        ? { index: row.index, item: row.item }
                        : undefined;
                    return (
                        <v.item.View
                            {...slot.props("item", instance)}
                            key={key}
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
                                // oxlint-disable-next-line jsx-a11y/role-has-required-aria-props -- ListItem's `selected` sets the option's selected state
                                role="option"
                                selected={value.includes(key)}
                                disabled={
                                    Boolean(disabled) ||
                                    row.groupDisabled ||
                                    props.disabled
                                }
                                onPress={() => press(key)}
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

/** A list of options to select, one or many (`selectionMode`, `single` by default), as
 *  Angular's selection list: `<SelectionList aria-label="Folders" items={[{ value: "inbox",
 *  headline: "Inbox" }]} />`. */
export const SelectionList = withEngine(SelectionListImpl, "SelectionList");
