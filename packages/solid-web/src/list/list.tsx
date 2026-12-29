// The list: Root, a `<ul>` that gives its list items its variants as their defaults; Item, the
// `<li>` around each list item; and the ready-made List, which renders a ListItem per entry of
// `items`. A segmented list sets its items apart as tiles, each by its position.

import { listAnatomy } from "@pureform/anatomy";
import type { listItemAnatomy } from "@pureform/anatomy";
import {
    filterEntries,
    isEntryGroup,
    isEntrySeparator,
    LIST_CONTENT_PROPS,
    LIST_ROOT_PROPS,
    listItemPosition,
    listSelection,
} from "@pureform/binding-core";
import type {
    CollectionEntry,
    EntryGroup,
    ListInstances,
    ListItemData,
    ListRootOwnProps,
} from "@pureform/binding-core";
import { overDefaults } from "@pureform/binding-web";
import type { JSX, ValidComponent } from "@solidjs/web";
import { createMemo, For, Match, omit, Switch } from "solid-js";

import { ListDefaults, ListItem } from "../list-item/list-item";
import type { ListItemProps } from "../list-item/list-item";
import { createPartContext } from "../part-context";
import { createSlotProps, Present, useComponent } from "../parts";
import type { ComponentScope, InnerPropsOf, SlotKeyedProps } from "../parts";
import type { PartProps } from "../props";
import { Separator } from "../separator/separator";

/** What Root shares with its items. */
interface ListContextValue {
    readonly scope: ComponentScope<typeof listAnatomy>;
}

const context = createPartContext<ListContextValue>("List");

/** Root's props: the list's `variant` and own `tokens`, every list item's default variants,
 *  `testId`, `unstyled`, `as`, and the element's own props. */
export interface ListRootProps
    extends Omit<PartProps, keyof ListRootOwnProps>, ListRootOwnProps {
    /** Another element or component to render instead of `<ul>`. */
    readonly as?: ValidComponent | undefined;
}

/** An item's props: the `<li>`'s own. */
export interface ListItemWrapperProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** The list's root, a `<ul>`. A segmented list's items take their `position` among the tiles
 *  (`listItemPosition`). */
function Root(props: ListRootProps): JSX.Element {
    const scope = useComponent(listAnatomy, {
        selection: () => listSelection(props),
        testId: () => props.testId,
        unstyled: () => props.unstyled,
    });
    const rest = omit(props, "as", ...LIST_ROOT_PROPS);
    return (
        <context.Provider value={{ scope }}>
            <ListDefaults
                value={() => ({
                    density: props.density,
                    selectedColor: props.selectedColor,
                    leadingType: props.leadingType,
                })}
            >
                {scope.render("root", {
                    element: "ul",
                    as: () => props.as,
                    props: rest,
                })}
            </ListDefaults>
        </context.Provider>
    );
}

/** The `<li>` around a list item. */
function Item(props: ListItemWrapperProps): JSX.Element {
    const { scope } = context.use("Item");
    const rest = omit(props, "unstyled");
    return scope.render("item", {
        element: "li",
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** A group subheader `<li>` before a section of items. */
function Subheader(props: ListItemWrapperProps): JSX.Element {
    const { scope } = context.use("Subheader");
    const rest = omit(props, "unstyled");
    return scope.render("subheader", {
        element: "li",
        machine: () => ({ role: "presentation" }),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

type ListItemDefaults = InnerPropsOf<typeof listItemAnatomy>;

/** One item of the ready-made list: a list item's content, variants and own customizing props. */
export type ListItemEntry = ListItemData<JSX.Element> & ListItemDefaults;

/** A group of items in the ready-made list, optionally preceded by a subheader label. */
export type ListGroup = EntryGroup<ListItemEntry, JSX.Element>;

/** One entry in the ready-made list's `items`: an item, a group, or a separator. */
export type ListEntry = CollectionEntry<ListItemEntry, JSX.Element>;

type Keyed = SlotKeyedProps<
    typeof listAnatomy,
    never,
    ListInstances<ListItemEntry>
>;

/** The ready-made list's props: Root's, with `class`, `style`, `slotProps` and `unstyled` keyed by
 *  the list's own parts (`root`, the `<ul>`; `item`, each `<li>`, also by item, `ListInstances`;
 *  `subheader`, each group label `<li>`), the items/groups/separators as data, and
 *  `listItemProps`, every list item's defaults, under each item's own. */
export interface ListProps
    extends Omit<ListRootProps, keyof Keyed | "children">, Keyed {
    /** The items, groups, and separators, in order: each item has a list item's content, variants,
     *  and its own `class`, `style`, `slotProps`, `unstyled`, `testId` and `tokens`, over
     *  `listItemProps`. */
    readonly items?: readonly ListEntry[] | undefined;
    /** Every list item's `class`, `style`, `slotProps`, `unstyled`, `testId` and `tokens`, under
     *  the item's own: `{ class: { headline: "bold" }, tokens: { … } }`. */
    readonly listItemProps?: ListItemDefaults | undefined;
}

const READY_MADE_PROPS = [
    "class",
    "style",
    "slotProps",
    "listItemProps",
    ...LIST_CONTENT_PROPS,
] as const;

type FlatListNode =
    | {
          readonly kind: "item";
          readonly key: string | number;
          readonly item: ListItemEntry;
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

/** The ready-made list: an item per entry of `items` (plus group subheaders and separators), each
 *  item a ListItem in an `<li>`, with its position among the tiles when segmented (an item's own
 *  `position` wins). */
function ReadyMade(props: ListProps): JSX.Element {
    const slots = createSlotProps<
        typeof listAnatomy,
        never,
        ListInstances<ListItemEntry>
    >(props);
    const root = slots("root");
    const subheader = slots("subheader");
    const rows = createMemo((): FlatListNode[] => {
        const input = filterEntries(props.items ?? []);
        const result: FlatListNode[] = [];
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
                        key: item.value ?? `${groupKey}_${j}`,
                        item,
                        itemIndex: itemIndex++,
                        runIndex: j,
                        runLength,
                        groupDisabled: !!entry.disabled,
                    });
                }
                index++;
            } else {
                // Collect contiguous top-level items for segmented tile positioning.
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
                    const item = input[runStart + j] as ListItemEntry;
                    result.push({
                        kind: "item",
                        key: item.value ?? runStart + j,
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
    const own = omit(props, ...READY_MADE_PROPS) as ListRootProps;
    return (
        <Root {...own} {...root}>
            <For each={rows()} keyed={(row) => row.key}>
                {(row) => (
                    <Switch>
                        <Match when={row().kind === "separator"}>
                            <Separator as="li" />
                        </Match>
                        <Match when={row().kind === "subheader"}>
                            <Present
                                value={
                                    (
                                        row() as Extract<
                                            FlatListNode,
                                            { kind: "subheader" }
                                        >
                                    ).label
                                }
                            >
                                {(content) => (
                                    <Subheader {...subheader}>
                                        {content()}
                                    </Subheader>
                                )}
                            </Present>
                        </Match>
                        <Match when={row().kind === "item"}>
                            {(() => {
                                const itemRow = () =>
                                    row() as Extract<
                                        FlatListNode,
                                        { kind: "item" }
                                    >;
                                const itemRef = createMemo(
                                    () => itemRow().item,
                                );
                                const groupDisabled = createMemo(
                                    () => itemRow().groupDisabled,
                                );
                                const ownItem = createMemo(() => {
                                    const item = omit(
                                        itemRef(),
                                        "value",
                                    ) as ListItemProps;
                                    const merged = overDefaults(
                                        props.listItemProps as
                                            | ListItemProps
                                            | undefined,
                                        item,
                                    ) as ListItemProps;
                                    return groupDisabled()
                                        ? ({
                                              ...merged,
                                              disabled: true,
                                          } as ListItemProps)
                                        : merged;
                                });
                                const position = () =>
                                    props.variant === "segmented"
                                        ? listItemPosition(
                                              itemRow().runIndex,
                                              itemRow().runLength,
                                              true,
                                          )
                                        : undefined;
                                return (
                                    <Item
                                        {...slots("item", () => ({
                                            index: itemRow().itemIndex,
                                            item: itemRef(),
                                        }))}
                                    >
                                        <ListItem
                                            position={position()}
                                            {...ownItem()}
                                        />
                                    </Item>
                                );
                            })()}
                        </Match>
                    </Switch>
                )}
            </For>
        </Root>
    );
}

/** Material's list. Use it ready-made, `<List items={[{ headline: "Inbox", href: "/inbox" }, …]}
 *  />`, or compose it: `List.Root` holding a `List.Item` per item (and optional `List.Subheader`
 *  labels), each item holding a `ListItem`. */
export const List = Object.assign(ReadyMade, { Root, Item, Subheader });
