// The list: Root, a `<ul>` that gives its list items its variants as their defaults; Item, the
// `<li>` around each list item; and the ready-made List, which renders a ListItem per entry of
// `items`, each in its place among the tiles of a segmented list.

import { listAnatomy } from "@pureform/anatomy";
import type { listItemAnatomy } from "@pureform/anatomy";
import {
    filterEntries,
    isEntryGroup,
    isEntrySeparator,
    isPresent,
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
import { Fragment, type ElementType, type ReactNode, useMemo } from "react";

import { ListDefaults, ListItem } from "../list-item/list-item";
import type { ListItemProps } from "../list-item/list-item";
import { createPartContext } from "../part-context";
import { useComponent, useSlotProps } from "../parts";
import type { ComponentScope, InnerPropsOf, SlotKeyedProps } from "../parts";
import { omitProps } from "../props";
import type { PartProps } from "../props";
import { Separator } from "../separator/separator";

/** What Root shares with its items. */
interface ListContextValue {
    readonly scope: ComponentScope<typeof listAnatomy>;
}

const context = createPartContext<ListContextValue>("List");

/** Root's props: every list item's default variants, the list's own tokens, `testId`,
 *  `unstyled`, `as`, and the element's own props. */
export interface ListRootProps
    extends Omit<PartProps, keyof ListRootOwnProps>, ListRootOwnProps {
    /** Another element or component to render instead of `<ul>`. */
    readonly as?: ElementType | undefined;
}

/** An item's props: the `<li>`'s own, and the part's `unstyled`. */
export interface ListItemWrapperProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** The list's root, a `<ul>`. */
function Root(props: ListRootProps): ReactNode {
    const scope = useComponent(listAnatomy, {
        selection: listSelection(props),
        testId: props.testId,
        unstyled: props.unstyled,
    });
    const { density, selectedColor, leadingType } = props;
    const defaults = useMemo(
        () => ({ density, selectedColor, leadingType }),
        [density, selectedColor, leadingType],
    );
    const { as, ...rest } = omitProps(props, LIST_ROOT_PROPS);
    return (
        <context.Provider value={{ scope }}>
            <ListDefaults value={defaults}>
                {scope.render("root", { element: "ul", as, props: rest })}
            </ListDefaults>
        </context.Provider>
    );
}

/** The `<li>` around a list item. */
function Item({ unstyled, ...props }: ListItemWrapperProps): ReactNode {
    const { scope } = context.use("Item");
    return scope.render("item", { element: "li", unstyled, props });
}

/** A group subheader `<li>` before a section of items. */
function Subheader({ unstyled, ...props }: ListItemWrapperProps): ReactNode {
    const { scope } = context.use("Subheader");
    return scope.render("subheader", {
        element: "li",
        machine: { role: "presentation" },
        unstyled,
        props,
    });
}

/** One item of the ready-made list: a list item's content, variants and own customizing props. */
export type ListItemEntry = ListItemData<ReactNode> &
    InnerPropsOf<typeof listItemAnatomy>;

/** A group of items in the ready-made list, optionally preceded by a subheader label. */
export type ListGroup = EntryGroup<ListItemEntry, ReactNode>;

/** One entry in the ready-made list's `items`: an item, a group, or a separator. */
export type ListEntry = CollectionEntry<ListItemEntry, ReactNode>;

/** The ready-made list's props: Root's, with `className`, `style`, `slotProps` and `unstyled` keyed
 *  by the list's own parts (`root`, the `<ul>`; `item`, each `<li>`, also by item, `ListInstances`;
 *  `subheader`, each group label `<li>`), the items/groups/separators as data, and
 *  `listItemProps`, every list item's defaults, under each item's own. */
export interface ListProps
    extends
        Omit<
            ListRootProps,
            keyof SlotKeyedProps<typeof listAnatomy> | "children"
        >,
        SlotKeyedProps<
            typeof listAnatomy,
            never,
            ListInstances<ListItemEntry>
        > {
    /** The items, groups, and separators, in order: each item has a list item's content, variants,
     *  and its own `className`, `style`, `slotProps`, `unstyled`, `testId` and `tokens`, over
     *  `listItemProps`. */
    readonly items?: readonly ListEntry[] | undefined;
    /** Every list item's `className`, `style`, `slotProps`, `unstyled`, `testId` and `tokens`,
     *  under the item's own: `{ className: { headline: "bold" }, tokens: { … } }`. */
    readonly listItemProps?: InnerPropsOf<typeof listItemAnatomy> | undefined;
}

/** The ready-made list: an item per entry of `items` (plus group subheaders and separators), each
 *  a ListItem in an `<li>`. In a segmented list, each item takes its position among the tiles
 *  unless given one. */
function ReadyMade(props: ListProps): ReactNode {
    const {
        className: _className,
        style: _style,
        slotProps: _slotProps,
        listItemProps,
        items = [],
        ...rootProps
    } = props;
    const slot = useSlotProps<
        typeof listAnatomy,
        never,
        ListInstances<ListItemEntry>
    >(props);
    const segmented = props.variant === "segmented";
    const each = slot.each("item");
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
                        <Subheader {...slot("subheader")}>
                            {entry.label}
                        </Subheader>
                    ) : null}
                    {entry.items.map((raw, j) => {
                        const { value, ...item } = raw;
                        const currentIndex = itemIndex++;
                        const merged = overDefaults(
                            listItemProps as ListItemProps | undefined,
                            item as ListItemProps,
                        );
                        return (
                            <Item
                                key={value ?? `${groupKey}_${j}`}
                                {...slot(
                                    "item",
                                    each
                                        ? { index: currentIndex, item: raw }
                                        : undefined,
                                )}
                            >
                                <ListItem
                                    position={listItemPosition(
                                        j,
                                        entry.items.length,
                                        segmented,
                                    )}
                                    {...merged}
                                    disabled={
                                        groupDisabled ? true : merged.disabled
                                    }
                                />
                            </Item>
                        );
                    })}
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
                const raw = entries[runStart + j] as ListItemEntry;
                const { value, ...item } = raw;
                const currentIndex = itemIndex++;
                rendered.push(
                    <Item
                        key={value ?? runStart + j}
                        {...slot(
                            "item",
                            each
                                ? { index: currentIndex, item: raw }
                                : undefined,
                        )}
                    >
                        <ListItem
                            position={listItemPosition(j, runLength, segmented)}
                            {...overDefaults(
                                listItemProps as ListItemProps | undefined,
                                item as ListItemProps,
                            )}
                        />
                    </Item>,
                );
            }
        }
    }
    return (
        <Root {...rootProps} {...slot("root")}>
            {rendered}
        </Root>
    );
}

/** Material's list. Use it ready-made, `<List items={[{ headline: "Inbox", href: "/inbox" }, …]}
 *  />`, or compose it: `List.Root` holding a `List.Item` per item (and optional `List.Subheader`
 *  labels), each item holding a `ListItem`. */
export const List = Object.assign(ReadyMade, { Root, Item, Subheader });
