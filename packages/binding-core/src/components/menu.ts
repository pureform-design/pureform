// The menu's contract, shared by every binding: the props Root takes for itself, how they map onto
// the selection and Zag's menu machine, and the items the ready-made menu takes as data. The
// bindings render Root (an unstyled element around the trigger and the menu), the trigger, Zag's
// positioner, and the menu's surface (`Content`) with its items, in place rather than in a
// portal.

import type {
    menuOverlayAnatomy,
    PartName,
    TestIdOverride,
} from "@pureform/anatomy";
import type { InstanceTokens, Selection } from "@pureform/styling";

import type { Controllable } from "../controllable";
import {
    type CollectionEntry,
    type EntryGroup,
    type EntrySeparator,
    flattenEntries,
    hasEntryGroups,
} from "../entries";
import type { ItemInstance, Unstyled } from "../parts";
import type { ReadyMadeTrigger } from "../trigger";
import type { IndicationProps, InteractionSourceProps } from "./indication";
import type { OverlayPositioning } from "./overlay";
import type { VariantProp } from "./variants";

/** The menu's parts: `"root" | "trigger" | "contextTrigger" | "positioner" | "content"` (the surface) `|
 *  "itemGroup" | "itemGroupLabel" | "item" | "itemLeading" | "itemContent" | "itemLabel" |
 *  "itemSupportingText" | "itemTrailing" | "itemTrailingText"`. */
export type MenuPart = PartName<typeof menuOverlayAnatomy>;

/** The menu's variant groups and instance tokens. */
export interface MenuVariantProps {
    /** @control */
    readonly selectedColor?: VariantProp<"menu", "selectedColor">;
    /** @control */
    readonly density?: VariantProp<"menu", "density">;
    /** Material's vibrant colors: the tertiary container's. @control */
    readonly vibrant?: boolean | undefined;
    /** Each group drawn as its own tile, apart from the next. The ready-made menu sets it when
     *  given `groups`, unless given.
     *  @control */
    readonly grouped?: boolean | undefined;
    readonly tokens?: InstanceTokens<"menu"> | undefined;
}

/** The ids of the menu's elements, for composition. Zag builds each item's id from the menu's id
 *  and the item's value. */
export interface MenuElementIds {
    readonly trigger?: string | undefined;
    readonly positioner?: string | undefined;
    readonly content?: string | undefined;
}

/** What the menu reports when the user chooses an item. */
export interface MenuSelectDetails {
    readonly value: string;
}

/** What the menu machine takes from Root's props. `open` is the menu's. */
export interface MenuBehaviorProps extends Controllable<"open", boolean> {
    /** Called when the user chooses an item, with its value. */
    readonly onSelect?: ((details: MenuSelectDetails) => void) | undefined;
    /** Whether choosing an item closes the menu. An item's own `closeOnSelect` wins.
     *  @default true
     *  @control */
    readonly closeOnSelect?: boolean | undefined;
    /** Whether the arrow keys go round from the last item to the first. @default false @control */
    readonly loopFocus?: boolean | undefined;
    /** Whether typing moves to the item that starts with what's typed. @default true @control */
    readonly typeahead?: boolean | undefined;
    /** Where the menu opens. @default `{ placement: "bottom-start" }` */
    readonly positioning?: OverlayPositioning | undefined;
    /** The menu's name, when it has no trigger to take it from. */
    readonly "aria-label"?: string | undefined;
    readonly ids?: MenuElementIds | undefined;
}

/** Everything Root takes for itself, besides the element's own props and `as`. */
export interface MenuRootOwnProps
    extends MenuVariantProps, MenuBehaviorProps, IndicationProps {
    /** A prefix for every part's test id (`edit` → `edit-trigger`, `edit-item`), or ids by part. */
    readonly testId?: TestIdOverride<MenuPart> | undefined;
    /** Every part, or some, without the registry's styles. */
    readonly unstyled?: Unstyled<MenuPart> | undefined;
}

/** The keys of `MenuRootOwnProps`, which Root keeps off its element. */
export const MENU_ROOT_PROPS = [
    "selectedColor",
    "density",
    "vibrant",
    "grouped",
    "tokens",
    "onSelect",
    "closeOnSelect",
    "loopFocus",
    "typeahead",
    "positioning",
    "aria-label",
    "ids",
    "open",
    "defaultOpen",
    "onOpenChange",
    "testId",
    "unstyled",
    "indication",
] as const satisfies readonly (keyof MenuRootOwnProps)[];

/** One item of the ready-made menu, as data; its label and icons in the framework's node type. */
export interface MenuItem<Node = unknown> extends InteractionSourceProps {
    readonly value: string;
    readonly label: Node;
    /** The text typeahead matches, when the label isn't plain text. */
    readonly valueText?: string | undefined;
    readonly disabled?: boolean | undefined;
    /** Whether choosing it closes the menu, over the menu's `closeOnSelect`. */
    readonly closeOnSelect?: boolean | undefined;
    /** A toggleable item: `checkbox` turns on and off, `radio` is one of its group. It fills
     *  while `checked`. */
    readonly type?: "checkbox" | "radio" | undefined;
    readonly checked?: boolean | undefined;
    /** Called when a toggleable item turns on or off. */
    readonly onCheckedChange?: ((checked: boolean) => void) | undefined;
    /** A line under the label. */
    readonly supportingText?: Node;
    /** An icon before the label. */
    readonly leadingIcon?: Node;
    /** An icon after the label. */
    readonly trailingIcon?: Node;
    /** Text after the label, such as a keyboard shortcut. */
    readonly trailingText?: Node;
    /** Flip the icons under `rtl`, for icons that point. */
    readonly mirrorLeadingIcon?: boolean | undefined;
    readonly mirrorTrailingIcon?: boolean | undefined;
    /** A submenu's entries (items, groups, separators): the item opens them in a menu beside it,
     *  an arrow in its trailing place, instead of being chosen. */
    readonly items?: readonly MenuEntry<Node>[] | undefined;
}

/** A group of the ready-made menu's items, with an optional label and disabled state. */
export type MenuGroup<Node = unknown> = EntryGroup<MenuItem<Node>, Node>;

/** A visual separator between menu items or groups. */
export type MenuSeparator = EntrySeparator;

/** One entry in a ready-made menu or submenu: an item, a group, or a separator. */
export type MenuEntry<Node = unknown> = CollectionEntry<MenuItem<Node>, Node>;

/** Whether a ready-made item opens a submenu (contains at least one leaf item). */
export const hasSubmenu = <Node = unknown>(
    item: Pick<MenuItem<Node>, "items">,
): boolean => item.items !== undefined && flattenEntries(item.items).length > 0;

/** Where a submenu opens: beside its trigger item, toward the end of the line. */
export const submenuPositioning = (
    dir: "ltr" | "rtl",
    positioning?: OverlayPositioning,
): OverlayPositioning => ({
    placement: dir === "rtl" ? "left-start" : "right-start",
    gutter: 0,
    ...positioning,
});

/** How the ready-made menu opens a submenu: `cascade` beside its item, `drill` in the menu's
 *  place (the submenu's items under a row that goes back, headed by the item's label), `auto`
 *  deciding as the submenu opens: cascading when it fits beside the menu (across and down or up
 *  from its item, within its container and the window), else drilling. */
export type MenuSubmenu = "cascade" | "drill" | "auto";

/** The room a cascading submenu has: the widest side beside the open menu (px, to the edge of
 *  what bounds it: its container, or the window) and the submenu's own width; and, once the
 *  submenu has been measured beside its item, the taller of the room down from the item's top
 *  and up from its bottom (where it opens, or flips to), and the submenu's own height. */
export interface MenuSubmenuRoom {
    readonly beside: number;
    readonly needed: number;
    readonly upright?: number;
    readonly neededHeight?: number;
}

/** A box along the screen's axes; a boundary's `top` and `bottom` are optional (unbounded). */
export interface MenuSubmenuBox {
    readonly left: number;
    readonly right: number;
    readonly top?: number;
    readonly bottom?: number;
}

/** The room beside a `menu` box inside a `boundary` box for a submenu of `size` opening beside
 *  the item `row`. Without them, what a submenu needs across is the menu's own width (a guess,
 *  for a submenu not measured yet), and its height doesn't count. */
export const menuSubmenuRoomOf = (
    menu: MenuSubmenuBox,
    boundary: MenuSubmenuBox,
    submenu?: {
        readonly row: { readonly top: number; readonly bottom: number };
        readonly size: { readonly width: number; readonly height: number };
    },
): MenuSubmenuRoom => ({
    beside: Math.max(boundary.right - menu.right, menu.left - boundary.left, 0),
    needed: submenu ? submenu.size.width : menu.right - menu.left,
    ...(submenu
        ? {
              upright: Math.max(
                  (boundary.bottom ?? Infinity) - submenu.row.top,
                  submenu.row.bottom - (boundary.top ?? -Infinity),
                  0,
              ),
              neededHeight: submenu.size.height,
          }
        : {}),
});

/** What `submenu` comes to given the `room` a submenu has (`undefined` before it's measured,
 *  as when rendering on a server: cascading). `auto` cascades when a submenu fits beside the
 *  menu, on either side, and down or up from its item; it drills when it doesn't. */
export const menuSubmenuMode = (
    submenu: MenuSubmenu | undefined,
    room: MenuSubmenuRoom | undefined,
): "cascade" | "drill" =>
    submenu === "cascade" || submenu === "drill"
        ? submenu
        : room !== undefined &&
            (room.beside < room.needed ||
                (room.neededHeight !== undefined &&
                    (room.upright ?? 0) < room.neededHeight))
          ? "drill"
          : "cascade";

/** Extra room, in px, a submenu must have beside its menu before a drilled `auto` menu cascades
 *  again, so a menu at the edge of fitting doesn't flip back and forth as the layout settles. */
export const MENU_SUBMENU_MARGIN = 16;

/** What an `auto` menu's submenu comes to as the layout changes under it: a cascading one
 *  drills as soon as it doesn't fit, and a drilled one cascades again only once it fits with
 *  `margin` to spare. Without a measure (`undefined`) the mode is kept. */
export const menuSubmenuAdapt = (
    current: "cascade" | "drill",
    room: MenuSubmenuRoom | undefined,
    margin: number = MENU_SUBMENU_MARGIN,
): "cascade" | "drill" => {
    if (room === undefined) return current;
    const spare = current === "drill" ? margin : 0;
    const fits =
        room.beside >= room.needed + spare &&
        (room.neededHeight === undefined ||
            (room.upright ?? 0) >= room.neededHeight + spare);
    return fits ? "cascade" : "drill";
};

/** The value of a drilled-in submenu's row that goes back out. */
export const MENU_BACK_VALUE = "pf-menu-back";

/** A drilled menu at `path` (the values of the submenu items drilled into, outermost first):
 *  the innermost submenu's item, if any, and the entries it shows (the top level's `items`, or
 *  that submenu's `items`). A value that no longer opens a submenu ends the path. */
export const menuDrillLevel = <Node>(
    entries: readonly MenuEntry<Node>[],
    path: readonly string[],
): {
    readonly submenu: MenuItem<Node> | undefined;
    readonly depth: number;
    readonly entries: readonly MenuEntry<Node>[];
} => {
    let current: readonly MenuEntry<Node>[] = entries;
    let submenu: MenuItem<Node> | undefined;
    let depth = 0;
    for (const value of path) {
        const next = flattenEntries(current).find(
            (entry) => entry.value === value,
        );
        if (!next || !hasSubmenu(next)) break;
        submenu = next;
        depth++;
        current = next.items!;
    }
    return { submenu, depth, entries: current };
};

/** What picking `value` in a drilled menu at `path` does: the path it moves to (out, on the back
 *  row; in, on an item with a submenu), or `undefined` for a leaf, which the app hears. */
export const menuDrillPick = <Node>(
    entries: readonly MenuEntry<Node>[],
    path: readonly string[],
    value: string,
): readonly string[] | undefined => {
    const level = menuDrillLevel(entries, path);
    if (value === MENU_BACK_VALUE)
        return path.slice(0, Math.max(0, level.depth - 1));
    const chosen = flattenEntries(level.entries).find(
        (entry) => entry.value === value,
    );
    return chosen && hasSubmenu(chosen)
        ? [...path.slice(0, level.depth), value]
        : undefined;
};

/** The drill path into the submenu item `value`, wherever it is (a cascaded submenu's own
 *  submenu included): the values of the submenu items around it, outermost first, then its own;
 *  `undefined` when no item with a submenu has that value. */
export const menuDrillPathTo = <Node>(
    entries: readonly MenuEntry<Node>[],
    value: string,
): readonly string[] | undefined => {
    const find = (
        level: readonly MenuEntry<Node>[],
    ): readonly string[] | undefined => {
        for (const entry of flattenEntries(level)) {
            if (!hasSubmenu(entry)) continue;
            if (entry.value === value) return [value];
            const inner = find(entry.items ?? []);
            if (inner) return [entry.value, ...inner];
        }
        return undefined;
    };
    return find(entries);
};

/** What the ready-made menu renders inside Root, in the framework's node type. */
export interface MenuContentProps<
    Node,
    TriggerProps = Record<string, unknown>,
> {
    /** The trigger: a label/node drawn as a `Button`, or a render function receiving the merged
     *  trigger props. Omit when using `slotProps.trigger.as` or a `contextTrigger` alone. */
    readonly trigger?: ReadyMadeTrigger<Node, TriggerProps> | undefined;
    /** An area that opens the menu at the pointer: a right-click, a touch held down (React Native: a
     *  long press, at the touch point), or the context menu key or Shift+F10 pressed in it. Given,
     *  the ready-made menu renders it (around this content) before the menu; it works with or
     *  without a `trigger`. */
    readonly contextTrigger?: Node;
    /** The menu's entries, in order: items, groups (`kind: "group"`), and separators
     *  (`kind: "separator"`). */
    readonly items?: readonly MenuEntry<Node>[] | undefined;
    /** How an item with `items` opens its submenu: `cascade` beside it, `drill` in the menu's
     *  place under a row that goes back, `auto` cascading when a submenu fits beside the
     *  open menu, measured as it opens (within its container and the window), else drilling.
     *  @default "auto"
     *  @control */
    readonly submenu?: MenuSubmenu | undefined;
    /** The container `auto` keeps a cascading submenu within, by name (on the web an ancestor's
     *  CSS `container-name`; on React Native a `PureformContainer`'s `name`). Default: the
     *  nearest container. */
    readonly container?: string | undefined;
}

/** The keys of `MenuContentProps`. */
export const MENU_CONTENT_PROPS = [
    "trigger",
    "contextTrigger",
    "items",
    "submenu",
    "container",
] as const satisfies readonly (keyof MenuContentProps<unknown>)[];

/** The menu's registry selection from Root's props. */
export const menuSelection = (props: MenuVariantProps): Selection<"menu"> => ({
    selectedColor: props.selectedColor,
    density: props.density,
    vibrant: props.vibrant,
    grouped: props.grouped,
    tokens: props.tokens,
});

/** Whether a menu level draws its groups as tiles: explicit `grouped`, else `true` when the
 *  level's entries contain any group (`undefined` otherwise so recipe variant classes omit the
 *  default false state). */
export const menuGrouped = (
    entries: readonly MenuEntry<unknown>[] | undefined,
    grouped?: boolean | undefined,
): boolean | undefined =>
    grouped ?? (hasEntryGroups(entries) ? true : undefined);

/** Zag's item props for one item from the ready-made menu's data. */
export const menuItemProps = (item: MenuItem) => ({
    value: item.value,
    valueText: item.valueText,
    disabled: item.disabled,
    closeOnSelect: item.closeOnSelect,
    type: item.type,
    checked: item.checked,
    onCheckedChange: item.onCheckedChange,
    interactionSource: item.interactionSource,
});

/** The props an item part takes about what it is: Zag's, and for a toggleable item its type,
 *  whether it's checked, and the callback. */
export interface MenuItemBehaviorProps extends InteractionSourceProps {
    readonly value: string;
    readonly valueText?: string | undefined;
    readonly disabled?: boolean | undefined;
    readonly closeOnSelect?: boolean | undefined;
    readonly type?: "checkbox" | "radio" | undefined;
    readonly checked?: boolean | undefined;
    readonly onCheckedChange?: ((checked: boolean) => void) | undefined;
}

/** The keys of `MenuItemBehaviorProps`, which an item keeps off its element. */
export const MENU_ITEM_PROPS = [
    "value",
    "valueText",
    "disabled",
    "closeOnSelect",
    "type",
    "checked",
    "onCheckedChange",
    "interactionSource",
] as const satisfies readonly (keyof MenuItemBehaviorProps)[];

/** What a ready-made menu's row is, for a function of the copy in its `item`, `itemLeading`,
 *  `itemContent`, `itemLabel`, `itemSupportingText`, `itemTrailing` and `itemTrailingText` keys:
 *  `className={{ item: (row) => (row.depth > 0 ? "nested" : undefined) }}`. */
export interface MenuItemInstance<Node = unknown> {
    /** The item, as data. The row that goes back out of a drilled submenu has its submenu's. */
    readonly item: MenuItem<Node>;
    /** Its 0-based index among its level's (or its group's) items; `-1` for the row back out. */
    readonly index: number;
    /** How deep its submenu is: `0` for the menu's own items. */
    readonly depth: number;
}

/** The ready-made menu's repeated parts, each to its copy. */
export interface MenuInstances<Node = unknown> {
    readonly item: MenuItemInstance<Node>;
    readonly itemLeading: MenuItemInstance<Node>;
    readonly itemContent: MenuItemInstance<Node>;
    readonly itemLabel: MenuItemInstance<Node>;
    readonly itemSupportingText: MenuItemInstance<Node>;
    readonly itemTrailing: MenuItemInstance<Node>;
    readonly itemTrailingText: MenuItemInstance<Node>;
}

/** A field's list drawn as a menu (a select's, an autocomplete's, a search view's suggestions):
 *  its repeated parts, each to its option (`ItemInstance`: its index in the order drawn, groups
 *  together, and the option's data), for a function of the copy in its `menuProps`. */
export interface MenuScopeInstances<Item> {
    readonly item: ItemInstance<Item>;
    readonly itemLeading: ItemInstance<Item>;
    readonly itemContent: ItemInstance<Item>;
    readonly itemLabel: ItemInstance<Item>;
    readonly itemSupportingText: ItemInstance<Item>;
    readonly itemTrailing: ItemInstance<Item>;
    readonly itemTrailingText: ItemInstance<Item>;
}
