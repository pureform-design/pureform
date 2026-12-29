// The selection list: a List (`listAnatomy`) whose rows are options of the selection-list machine,
// each a ListItem marked with `aria-selected`. Root is the listbox and takes focus; the arrow keys
// move a highlight across the options (the highlighted one hovers), and a press or Enter or Space
// selects one. Options are passed as data, so the machine's collection follows them.

import type { listAnatomy, listItemAnatomy } from "@pureform/anatomy";
import {
    filterEntries,
    isEntryGroup,
    isEntrySeparator,
    isPresent,
    listItemPosition,
    SELECTION_LIST_CONTENT_PROPS,
    selectionListOptions,
} from "@pureform/binding-core";
import type {
    CollectionEntry,
    EntryGroup,
    ListInstances,
    SelectionListItem,
    SelectionListRootOwnProps,
} from "@pureform/binding-core";
import {
    connectSelectionListWeb,
    overDefaults,
    selectionListMachineProps,
} from "@pureform/binding-web";
import { useMachine as useFsmMachine } from "@pureform/fsm-react-web";
import * as selectionList from "@pureform/machines/selection-list";
import { Fragment, type ReactNode, type Ref, useId, useMemo } from "react";

import { useControllable } from "../controllable";
import { useItemInteractionSources } from "../interaction";
import { ListItem } from "../list-item/list-item";
import type { ListItemProps } from "../list-item/list-item";
import { List } from "../list/list";
import type { ListRootProps } from "../list/list";
import { useSlotProps, useStableMergedRefs } from "../parts";
import type { InnerPropsOf, SlotKeyedProps } from "../parts";
import { omitProps } from "../props";
import type { PartProps } from "../props";
import { useDirection } from "../provider";
import { Separator } from "../separator/separator";

/** One option of the selection list: a list item's content and variants, its value, and its own
 *  customizing props. */
export type SelectionListItemEntry = SelectionListItem<ReactNode> &
    InnerPropsOf<typeof listItemAnatomy>;

/** A group of options in the selection list, optionally preceded by a subheader label. */
export type SelectionListGroup = EntryGroup<SelectionListItemEntry, ReactNode>;

/** One entry in the selection list's `items`: an option, a group, or a separator. */
export type SelectionListEntry = CollectionEntry<
    SelectionListItemEntry,
    ReactNode
>;

type Keyed = SlotKeyedProps<
    typeof listAnatomy,
    never,
    ListInstances<SelectionListItemEntry>
>;

/** The selection list's props: the list's variants (`variant`, `density`, `color`, …) and own
 *  tokens, the selection (`selectionMode`, `value`, …), the options as data, `className`,
 *  `style`, `slotProps` and `unstyled` keyed by the list's parts (`root`, `item`; an item's also by
 *  option, `ListInstances`), `listItemProps` for every
 *  option under its own, `testId`, and the list element's own props. Name it with `aria-label`
 *  or `aria-labelledby`. */
export interface SelectionListProps
    extends
        Omit<
            PartProps,
            keyof SelectionListRootOwnProps | keyof Keyed | "children"
        >,
        Omit<SelectionListRootOwnProps, keyof Keyed>,
        Keyed {
    /** The options, in order: each a list item's content and variants, its value, and its own
     *  `className`, `style`, `slotProps`, `unstyled`, `testId` and `tokens`, over
     *  `listItemProps`. */
    readonly items?: readonly SelectionListEntry[] | undefined;
    /** Every option's `className`, `style`, `slotProps`, `unstyled`, `testId` and `tokens`,
     *  under the option's own. */
    readonly listItemProps?: InnerPropsOf<typeof listItemAnatomy> | undefined;
}

// The selection's props, which the machine takes rather than the list.
const BEHAVIOR_PROPS = [
    "selectionMode",
    "deselectable",
    "loopFocus",
    "disabled",
    "id",
    "value",
    "defaultValue",
    "onValueChange",
    "className",
    "style",
    "slotProps",
    "listItemProps",
    ...SELECTION_LIST_CONTENT_PROPS,
] as const;

/** A list of options to select, one or many (`selectionMode`, `single` by default), as
 *  Angular's selection list: `<SelectionList aria-label="Folders" items={[{ value: "inbox",
 *  headline: "Inbox" }, …]} />`. A selected option takes the list item's selected colors. */
export function SelectionList(props: SelectionListProps): ReactNode {
    const id = useId();
    const dir = useDirection();
    const value = useControllable<"value", string[]>(
        "SelectionList",
        "value",
        props,
    );
    const { items = [], listItemProps } = props;
    const slot = useSlotProps<
        typeof listAnatomy,
        never,
        ListInstances<SelectionListItemEntry>
    >(props);
    const each = slot.each("item");
    const segmented = props.variant === "segmented";
    const collection = useMemo(
        () => selectionList.collection({ items: selectionListOptions(items) }),
        [items],
    );
    const sources = useItemInteractionSources();
    const service = useFsmMachine(selectionList.machine, {
        id: props.id ?? id,
        ...sources.machineProps,
        dir,
        collection,
        ...selectionListMachineProps(props),
        ...value.machineProps,
    } as selectionList.SelectionListProps);
    const api = connectSelectionListWeb(
        service,
        undefined,
        sources.machineProps,
    );
    const rest = omitProps(props, BEHAVIOR_PROPS);
    const rootSlot = slot("root");
    const contentProps = api.getContentProps();
    const mergedRef = useStableMergedRefs(
        rest.ref as Ref<HTMLElement> | undefined,
        (rootSlot as { ref?: Ref<HTMLElement> }).ref,
        contentProps["ref"] as Ref<HTMLElement> | undefined,
    );
    const renderItem = (
        raw: SelectionListItemEntry,
        currentIndex: number,
        runIndex: number,
        runLength: number,
        groupDisabled: boolean,
    ) => {
        const {
            value,
            textValue: _text,
            disabled,
            interactionSource,
            ...item
        } = raw;
        return (
            <List.Item
                key={value}
                {...slot(
                    "item",
                    each ? { index: currentIndex, item: raw } : undefined,
                )}
                role="presentation"
            >
                <ListItem
                    position={listItemPosition(runIndex, runLength, segmented)}
                    {...overDefaults(
                        listItemProps as ListItemProps | undefined,
                        item as ListItemProps,
                    )}
                    {...(api.getItemProps({
                        item: collection.find(value)!,
                    }) as object)}
                    interactive
                    disabled={!!(disabled || groupDisabled || props.disabled)}
                    interactionSource={sources.item(value, interactionSource)}
                />
            </List.Item>
        );
    };
    const entries = filterEntries(items);
    const rendered: ReactNode[] = [];
    let itemIndex = 0;
    let index = 0;
    while (index < entries.length) {
        const entry = entries[index]!;
        if (isEntrySeparator(entry)) {
            rendered.push(<Separator key={`__pf_sep_${index}`} as="li" />);
            index++;
        } else if (isEntryGroup(entry)) {
            const groupKey = entry.id ?? `__pf_group_${index}`;
            const groupDisabled = !!entry.disabled;
            rendered.push(
                <Fragment key={groupKey}>
                    {isPresent(entry.label) ? (
                        <List.Subheader {...slot("subheader")}>
                            {entry.label}
                        </List.Subheader>
                    ) : null}
                    {entry.items.map((raw, j) =>
                        renderItem(
                            raw,
                            itemIndex++,
                            j,
                            entry.items.length,
                            groupDisabled,
                        ),
                    )}
                </Fragment>,
            );
            index++;
        } else {
            const runStart = index;
            while (
                index < entries.length &&
                !isEntrySeparator(entries[index]!) &&
                !isEntryGroup(entries[index]!)
            ) {
                index++;
            }
            const runLength = index - runStart;
            for (let j = 0; j < runLength; j++) {
                const raw = entries[runStart + j] as SelectionListItemEntry;
                rendered.push(
                    renderItem(raw, itemIndex++, j, runLength, false),
                );
            }
        }
    }
    return (
        <List.Root
            {...(rest as ListRootProps)}
            {...rootSlot}
            {...(contentProps as object)}
            ref={mergedRef}
        >
            {rendered}
        </List.Root>
    );
}
