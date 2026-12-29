// The toolbar's contract, shared by every binding: the props Root takes for itself, the elements
// the ready-made toolbar takes as data, and how it moves those that don't fit into the overflow
// menu. The toolbar is the preset's `toolbar` (a docked or floating bar); its elements are the
// preset's icon buttons and buttons, and its overflow menu the menu component.

import type {
    PartName,
    TestIdOverride,
    toolbarAnatomy,
} from "@pureform/anatomy";
import type { InstanceTokens, Selection } from "@pureform/styling";

import { flattenEntries, isEntryGroup, isEntrySeparator } from "../entries";
import type { CollectionEntry, EntryGroup } from "../entries";
import type { ButtonPart } from "./button";
import type { IconButtonPart } from "./icon-button";
import type { InteractionSourceProps } from "./indication";
import type { MenuEntry, MenuItem } from "./menu";
import type { VariantProp } from "./variants";

/** The toolbar's parts: `"root"`. */
export type ToolbarPart = PartName<typeof toolbarAnatomy>;

/** The toolbar's variants and tokens. */
export interface ToolbarVariantProps {
    /** `floating` (a pill hugging its elements, the default) or `docked` (filling its edge). @control */
    readonly placement?: VariantProp<"toolbar", "placement">;
    /** `vertical` stands a floating toolbar up. @control */
    readonly orientation?: VariantProp<"toolbar", "orientation">;
    /** Primary container colors. @control */
    readonly vibrant?: boolean | undefined;
    readonly tokens?: InstanceTokens<"toolbar"> | undefined;
}

/** Everything Root takes for itself, besides the element's own props and `as`. Name the toolbar
 *  with `aria-label` or `aria-labelledby`. */
export interface ToolbarRootOwnProps extends ToolbarVariantProps {
    /** Clips the bar so it never grows past its parent: the ready-made toolbar then moves what
     *  doesn't fit into a menu.
     *  @control */
    readonly overflow?: boolean | undefined;
    /** The root's test id: a prefix (`edit` → `edit-root`), or by part. */
    readonly testId?: TestIdOverride<ToolbarPart> | undefined;
}

/** The keys of `ToolbarRootOwnProps`, which Root keeps off its element. */
export const TOOLBAR_ROOT_PROPS = [
    "placement",
    "orientation",
    "vibrant",
    "tokens",
    "overflow",
    "testId",
] as const satisfies readonly (keyof ToolbarRootOwnProps)[];

/** One element of the ready-made toolbar, as data: an icon button when it has an icon (named by
 *  its label), else a text button. In the overflow menu it's an item with its label and icon. */
export interface ToolbarItem<Node = unknown> extends InteractionSourceProps {
    /** Its key, and its value in the overflow menu. */
    readonly value: string;
    /** The button's text, or an icon button's accessible name, and the menu item's label. */
    readonly label: string;
    readonly icon?: Node;
    readonly disabled?: boolean | undefined;
    /** Makes it a toggle, on while `selected`; in the menu, a checkbox item. */
    readonly selected?: boolean | undefined;
    readonly onSelectedChange?:
        | ((details: { readonly selected: boolean }) => void)
        | undefined;
    /** Called when it's pressed, in the row or in the menu. */
    readonly onClick?: (() => void) | undefined;
    readonly testId?: TestIdOverride<ButtonPart | IconButtonPart> | undefined;
}

/** A group of related actions in a ready-made toolbar. Its `disabled` disables every action in
 *  the group; in the overflow menu it becomes a menu group with its `label`. */
export type ToolbarGroup<Node = unknown> = EntryGroup<ToolbarItem<Node>, Node>;

/** One entry in a ready-made toolbar's `items`: an action, a group of actions, or a separator. */
export type ToolbarEntry<Node = unknown> = CollectionEntry<
    ToolbarItem<Node>,
    Node
>;

/** What the ready-made toolbar renders inside Root. */
export interface ToolbarContentProps<Node> {
    /** The elements, groups, and separators, in order. */
    readonly items?: readonly ToolbarEntry<Node>[] | undefined;
    /** The overflow button's accessible name. @default "More options" */
    readonly overflowLabel?: string | undefined;
    /** The overflow button's icon. Three dots unless given. */
    readonly overflowIcon?: Node;
}

/** The keys of `ToolbarContentProps`. */
export const TOOLBAR_CONTENT_PROPS = [
    "items",
    "overflowLabel",
    "overflowIcon",
] as const satisfies readonly (keyof ToolbarContentProps<unknown>)[];

/** The overflow button's name when the ready-made toolbar isn't given one. */
export const TOOLBAR_OVERFLOW_LABEL = "More options";

/** The overflow button's test id prefix under the toolbar's: `edit` → `edit-overflow` (its root
 *  is `edit-overflow-root`). */
export const toolbarOverflowTestId = (testId: unknown): string =>
    `${typeof testId === "string" ? testId : "pf-toolbar"}-overflow`;

/** The toolbar's registry selection. `overflow` only when on, so a plain toolbar keeps its
 *  classes. */
export const toolbarSelection = (
    props: ToolbarRootOwnProps,
): Selection<"toolbar"> => ({
    placement: props.placement,
    orientation: props.orientation,
    vibrant: props.vibrant,
    overflow: props.overflow || undefined,
    tokens: props.tokens,
});

/** Root's ARIA: a toolbar, with its orientation when vertical. */
export const toolbarRootProps = (props: ToolbarVariantProps) => ({
    role: "toolbar",
    "aria-orientation":
        props.orientation === "vertical" ? "vertical" : "horizontal",
});

/** Where the overflow menu opens: above a horizontal toolbar's end (toolbars sit low on the
 *  screen) or beside a vertical one's, flipping when there's no room. `fixed`, so the overflow
 *  toolbar's clipping doesn't cut it off. */
export const toolbarMenuPositioning = (orientation: unknown) => ({
    placement:
        orientation === "vertical"
            ? ("right-end" as const)
            : ("top-end" as const),
    strategy: "fixed" as const,
});

const toToolbarMenuItem = <Node>(
    item: ToolbarItem<Node>,
    groupDisabled?: boolean,
): MenuItem<Node> => ({
    value: item.value,
    label: item.label as Node,
    ...(item.icon === undefined ? {} : { leadingIcon: item.icon }),
    disabled: item.disabled || groupDisabled,
    ...(item.selected === undefined
        ? {}
        : {
              type: "checkbox" as const,
              checked: item.selected,
              onCheckedChange: (checked: boolean) =>
                  item.onSelectedChange?.({ selected: checked }),
          }),
});

/** One rendered token in the visible portion of a toolbar: an action with its 0-based flat item
 *  index (for keyboard navigation and overflow measurement), or a collapsed separator. */
export type ToolbarVisibleToken<Node = unknown> =
    | {
          readonly kind: "item";
          readonly item: ToolbarItem<Node>;
          readonly index: number;
      }
    | {
          readonly kind: "separator";
          readonly id?: string | undefined;
      };

/** Splits toolbar entries at `visibleCount` actions: returns the flat items (with `group.disabled`
 *  propagated), the visible tokens (leading, trailing, and adjacent separators collapsed), and the
 *  overflow menu entries (preserving groups and separators while pruning emptied groups and
 *  collapsing separators across the cut). */
export const toolbarEntriesSplit = <Node>(
    entries: readonly ToolbarEntry<Node>[],
    visibleCount: number,
): {
    readonly flatItems: ToolbarItem<Node>[];
    readonly visible: ToolbarVisibleToken<Node>[];
    readonly overflow: MenuEntry<Node>[];
} => {
    const flatItems: ToolbarItem<Node>[] = [];
    const rawVisible: ToolbarVisibleToken<Node>[] = [];
    const rawOverflow: MenuEntry<Node>[] = [];

    let index = 0;
    for (const entry of entries) {
        if (isEntrySeparator(entry)) {
            if (index < visibleCount) {
                rawVisible.push(entry);
            } else {
                rawOverflow.push(entry);
            }
            continue;
        }
        if (isEntryGroup(entry)) {
            const overflowGroupItems: MenuItem<Node>[] = [];
            for (const rawItem of entry.items) {
                const item: ToolbarItem<Node> = entry.disabled
                    ? { ...rawItem, disabled: true }
                    : rawItem;
                flatItems.push(item);
                if (index < visibleCount) {
                    rawVisible.push({ kind: "item", item, index });
                } else {
                    overflowGroupItems.push(
                        toToolbarMenuItem(item, entry.disabled),
                    );
                }
                index += 1;
            }
            if (overflowGroupItems.length > 0) {
                rawOverflow.push({
                    kind: "group",
                    ...(entry.id !== undefined ? { id: entry.id } : {}),
                    ...(entry.label !== undefined
                        ? { label: entry.label }
                        : {}),
                    ...(entry.disabled ? { disabled: true } : {}),
                    items: overflowGroupItems,
                });
            }
            continue;
        }
        flatItems.push(entry);
        if (index < visibleCount) {
            rawVisible.push({ kind: "item", item: entry, index });
        } else {
            rawOverflow.push(toToolbarMenuItem(entry));
        }
        index += 1;
    }

    const visible: ToolbarVisibleToken<Node>[] = [];
    for (const token of rawVisible) {
        if (token.kind === "separator") {
            const prev = visible[visible.length - 1];
            if (prev === undefined || prev.kind === "separator") continue;
        }
        visible.push(token);
    }
    while (visible[visible.length - 1]?.kind === "separator") {
        visible.pop();
    }

    const overflow: MenuEntry<Node>[] = [];
    for (const entry of rawOverflow) {
        if (isEntrySeparator(entry)) {
            const prev = overflow[overflow.length - 1];
            if (prev === undefined || isEntrySeparator(prev)) continue;
        }
        overflow.push(entry);
    }
    while (
        overflow.length > 0 &&
        isEntrySeparator(overflow[overflow.length - 1]!)
    ) {
        overflow.pop();
    }

    return { flatItems, visible, overflow };
};

/** The overflow menu's entries: each element past `count`, preserving groups and separators with
 *  leading, trailing, and adjacent separators collapsed across the cut. */
export const toolbarMenuItems = <Node>(
    items: readonly ToolbarEntry<Node>[],
    count: number,
): MenuEntry<Node>[] => toolbarEntriesSplit<Node>(items, count).overflow;

/** Runs what choosing an overflow menu item does: its element's `onClick`. A toggle's change
 *  comes from the menu's `onCheckedChange`. */
export const toolbarMenuSelect = (
    items: readonly ToolbarEntry<unknown>[],
    value: string,
): void => {
    flattenEntries(items)
        .find((item) => item.value === value)
        ?.onClick?.();
};

const NEXT = { horizontal: "ArrowRight", vertical: "ArrowDown" } as const;
const PREVIOUS = { horizontal: "ArrowLeft", vertical: "ArrowUp" } as const;

/** Where a key moves focus among the toolbar's `count` elements from `index`, as a toolbar's
 *  arrow keys do: along its orientation (mirrored under `rtl` when horizontal), wrapping, and
 *  Home and End to the ends. `undefined` for other keys. */
export const toolbarKeyTarget = (
    key: string,
    index: number,
    count: number,
    orientation: "horizontal" | "vertical",
    dir: "ltr" | "rtl",
): number | undefined => {
    if (count === 0) return undefined;
    if (key === "Home") return 0;
    if (key === "End") return count - 1;
    const flip = orientation === "horizontal" && dir === "rtl";
    const forward = flip ? PREVIOUS[orientation] : NEXT[orientation];
    const back = flip ? NEXT[orientation] : PREVIOUS[orientation];
    if (key === forward) return (index + 1) % count;
    if (key === back) return (index - 1 + count) % count;
    return undefined;
};
