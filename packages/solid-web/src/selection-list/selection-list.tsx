// The selection list: a List (`listAnatomy`) whose rows are options of Zag's listbox, each a
// ListItem marked with `aria-selected`. Root is the listbox and takes focus; the arrow keys move a
// highlight across the options (the highlighted one hovers), and a press or Enter or Space selects
// one. Options are passed as data, so the machine's collection follows them.

import type { listAnatomy, listItemAnatomy } from "@pureform/anatomy";
import {
    filterEntries,
    isEntryGroup,
    isEntrySeparator,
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
import {
    normalizeSolidProps,
    useMachine as useFsmMachine,
} from "@pureform/fsm-solid-web";
import * as selectionList from "@pureform/machines/selection-list";
import type { JSX } from "@solidjs/web";
import {
    createMemo,
    createUniqueId,
    For,
    Match,
    merge,
    omit,
    onCleanup,
    Switch,
    untrack,
} from "solid-js";

import { useControllable } from "../controllable";
import { itemInteractionSources } from "../interaction";
import { ListItem } from "../list-item/list-item";
import type { ListItemProps } from "../list-item/list-item";
import { List } from "../list/list";
import type { ListRootProps } from "../list/list";
import { createSlotProps, Present } from "../parts";
import type { InnerPropsOf, SlotKeyedProps } from "../parts";
import type { PartProps } from "../props";
import { useDirection } from "../provider";
import { Separator } from "../separator/separator";

type ListItemDefaults = InnerPropsOf<typeof listItemAnatomy>;

/** One option of the selection list: a list item's content and variants, its value, and its own
 *  customizing props. */
export type SelectionListItemEntry = SelectionListItem<JSX.Element> &
    ListItemDefaults;

/** A group of options in the selection list, optionally preceded by a subheader label. */
export type SelectionListGroup = EntryGroup<
    SelectionListItemEntry,
    JSX.Element
>;

/** One entry in the selection list's `items`: an option, a group, or a separator. */
export type SelectionListEntry = CollectionEntry<
    SelectionListItemEntry,
    JSX.Element
>;

type Keyed = SlotKeyedProps<
    typeof listAnatomy,
    never,
    ListInstances<SelectionListItemEntry>
>;

/** The selection list's props: the list's variants (`variant`, `density`, `color`, …) and own
 *  tokens, the selection (`selectionMode`, `value`, …), the options as data, `class`, `style`,
 *  `slotProps` and `unstyled` keyed by the list's parts (`root`, `item`; an item's also by option,
 *  `ListInstances`), `listItemProps` for every option
 *  under its own, `testId`, and the list element's own props. Name it with `aria-label` or
 *  `aria-labelledby`. */
export interface SelectionListProps
    extends
        Omit<
            PartProps,
            keyof SelectionListRootOwnProps | keyof Keyed | "children"
        >,
        Omit<SelectionListRootOwnProps, keyof Keyed>,
        Keyed {
    /** The options, in order: each a list item's content and variants, its value, and its own
     *  `class`, `style`, `slotProps`, `unstyled`, `testId` and `tokens`, over `listItemProps`. */
    readonly items?: readonly SelectionListEntry[] | undefined;
    /** Every option's `class`, `style`, `slotProps`, `unstyled`, `testId` and `tokens`, under
     *  the option's own. */
    readonly listItemProps?: ListItemDefaults | undefined;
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
] as const;

/** A list of options to select, one or many (`selectionMode`, `single` by default), as
 *  Angular's selection list: `<SelectionList aria-label="Folders" items={[{ value: "inbox",
 *  headline: "Inbox" }, …]} />`. A selected option takes the list item's selected colors. */
export function SelectionList(props: SelectionListProps): JSX.Element {
    const id = createUniqueId();
    const dir = useDirection();
    const value = useControllable<"value", string[]>(
        "SelectionList",
        "value",
        props,
    );
    // Read once per change: items written in place make their content each time they're read.
    const items = createMemo(() => props.items ?? []);
    const collection = createMemo(() =>
        selectionList.collection({ items: selectionListOptions(items()) }),
    );
    const sources = itemInteractionSources();
    const service = useFsmMachine(
        selectionList.machine,
        () =>
            ({
                id: props.id ?? id,
                ...sources.machineProps,
                dir: dir(),
                collection: collection(),
                ...selectionListMachineProps(props),
                ...value.machineProps(),
            }) as selectionList.SelectionListProps,
    );
    const api = createMemo(() =>
        connectSelectionListWeb(
            service,
            normalizeSolidProps,
            sources.machineProps,
        ),
    );
    onCleanup(() => {
        const ref = untrack(() => api().getContentProps()["ref"]);
        if (typeof ref === "function") {
            (ref as (el: HTMLElement | null) => void)(null);
        }
    });
    const slots = createSlotProps<
        typeof listAnatomy,
        never,
        ListInstances<SelectionListItemEntry>
    >(props);
    const root = slots("root");
    const subheader = slots("subheader");
    type FlatRow =
        | {
              readonly kind: "item";
              readonly key: string;
              readonly item: SelectionListItemEntry;
              readonly itemIndex: number;
              readonly runIndex: number;
              readonly runLength: number;
              readonly groupDisabled: boolean;
          }
        | {
              readonly kind: "subheader";
              readonly key: string;
              readonly label: JSX.Element;
          }
        | {
              readonly kind: "separator";
              readonly key: string;
          };
    const rows = createMemo((): FlatRow[] => {
        const input = filterEntries(items());
        const result: FlatRow[] = [];
        let itemIndex = 0;
        let index = 0;
        while (index < input.length) {
            const entry = input[index]!;
            if (isEntrySeparator(entry)) {
                result.push({
                    kind: "separator",
                    key: `__pf_sep_${index}`,
                });
                index++;
            } else if (isEntryGroup(entry)) {
                const groupKey = entry.id ?? `__pf_group_${index}`;
                if (entry.label !== undefined && entry.label !== null) {
                    result.push({
                        kind: "subheader",
                        key: `${groupKey}__subheader`,
                        label: entry.label,
                    });
                }
                const runLength = entry.items.length;
                for (let j = 0; j < runLength; j++) {
                    const item = entry.items[j]!;
                    result.push({
                        kind: "item",
                        key: item.value,
                        item,
                        itemIndex: itemIndex++,
                        runIndex: j,
                        runLength,
                        groupDisabled: !!entry.disabled,
                    });
                }
                index++;
            } else {
                const runStart = index;
                while (
                    index < input.length &&
                    !isEntrySeparator(input[index]!) &&
                    !isEntryGroup(input[index]!)
                ) {
                    index++;
                }
                const runLength = index - runStart;
                for (let j = 0; j < runLength; j++) {
                    const item = input[runStart + j] as SelectionListItemEntry;
                    result.push({
                        kind: "item",
                        key: item.value,
                        item,
                        itemIndex: itemIndex++,
                        runIndex: j,
                        runLength,
                        groupDisabled: false,
                    });
                }
            }
        }
        return result;
    });
    // The list's variants and the element's props, with the listbox's props over them.
    const list = merge(
        omit(
            props,
            ...BEHAVIOR_PROPS,
            ...SELECTION_LIST_CONTENT_PROPS,
            "class",
            "style",
            "slotProps",
            "listItemProps",
        ),
        root,
        () => api().getContentProps(),
        {
            get ref() {
                return [
                    props.ref,
                    (root as { ref?: unknown }).ref,
                    untrack(() => api().getContentProps()["ref"]),
                ];
            },
        },
    ) as ListRootProps;
    return (
        <List.Root {...list}>
            <For each={rows()} keyed={(row) => row.key}>
                {(row) => (
                    <Switch>
                        <Match when={row().kind === "separator"}>
                            <Separator as="li" />
                        </Match>
                        <Match
                            when={
                                row().kind === "subheader"
                                    ? (row() as Extract<
                                          FlatRow,
                                          { kind: "subheader" }
                                      >)
                                    : false
                            }
                        >
                            {(header) => (
                                <Present value={header().label}>
                                    {(content) => (
                                        <List.Subheader {...subheader}>
                                            {content()}
                                        </List.Subheader>
                                    )}
                                </Present>
                            )}
                        </Match>
                        <Match
                            when={
                                row().kind === "item"
                                    ? (row() as Extract<
                                          FlatRow,
                                          { kind: "item" }
                                      >)
                                    : false
                            }
                        >
                            {(itemRow) => {
                                const item = () => itemRow().item;
                                const option = () =>
                                    collection().find(item().value)!;
                                const source = sources.item(
                                    () => item().value,
                                    () => item().interactionSource,
                                );
                                const position = () =>
                                    props.variant === "segmented"
                                        ? listItemPosition(
                                              itemRow().runIndex,
                                              itemRow().runLength,
                                              true,
                                          )
                                        : undefined;
                                const rowProps = merge(
                                    () =>
                                        overDefaults(
                                            props.listItemProps as
                                                | object
                                                | undefined,
                                            omit(
                                                item(),
                                                "value",
                                                "textValue",
                                                "disabled",
                                                "interactionSource",
                                            ),
                                        ),
                                    () =>
                                        api().getItemProps({ item: option() }),
                                    {
                                        interactive: true,
                                        get position() {
                                            return (
                                                item().position ?? position()
                                            );
                                        },
                                        get disabled() {
                                            return !!(
                                                item().disabled ||
                                                itemRow().groupDisabled ||
                                                props.disabled
                                            );
                                        },
                                        get interactionSource() {
                                            return source();
                                        },
                                    },
                                ) as ListItemProps;
                                return (
                                    <List.Item
                                        {...slots("item", () => ({
                                            index: itemRow().itemIndex,
                                            item: item(),
                                        }))}
                                        role="presentation"
                                    >
                                        <ListItem {...rowProps} />
                                    </List.Item>
                                );
                            }}
                        </Match>
                    </Switch>
                )}
            </For>
        </List.Root>
    );
}
