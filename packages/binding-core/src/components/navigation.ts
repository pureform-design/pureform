// The navigation bar's and rail's contract, shared by every binding and by both components: the
// props Root takes for itself, how they map onto the selection and the navigation machine, the
// destinations the ready-made components take as data, and each destination's element props. A
// destination is a link when it has an `href`, else a button; the current one is marked with
// `aria-current`. The rail adds a header (its menu button and FAB), `expanded`, and `modal`, which
// the bindings draw in a dialog over a scrim.

import type {
    navigationBarAnatomy,
    navigationRailAnatomy,
    PartName,
    TestIdOverride,
} from "@pureform/anatomy";
import type { InstanceTokens, Selection } from "@pureform/styling";

import type { Controllable } from "../controllable";
import type { CollectionEntry, EntryGroup } from "../entries";
import type { ItemInstance, Unstyled } from "../parts";
import type { ItemBadge } from "./badge";
import type { IndicationProps, InteractionSourceProps } from "./indication";
import type { VariantProp } from "./variants";

/** The navigation components: Material's bar and rail, which share their parts and behavior. */
export type NavigationComponent = "navigationBar" | "navigationRail";

/** A navigation component's parts: `"root" | "item" | "indicator" | "activeIndicator" | "icon" |
 *  "label"`, and the rail's `"header"`. */
export type NavigationPart =
    | PartName<typeof navigationBarAnatomy>
    | PartName<typeof navigationRailAnatomy>;

/** The navigation bar's variant groups and instance tokens. */
export interface NavigationBarVariantProps {
    /** @control */
    readonly color?: VariantProp<"navigationBar", "color">;
    /** Each label under its icon (`vertical`, the default) or beside it, inside the pill
     *  (`horizontal`), as in medium windows.
     *  @control */
    readonly itemLayout?: VariantProp<"navigationBar", "itemLayout">;
    readonly tokens?: InstanceTokens<"navigationBar"> | undefined;
}

/** The navigation rail's variant groups and instance tokens. */
export interface NavigationRailVariantProps {
    /** @control */
    readonly color?: VariantProp<"navigationRail", "color">;
    /** Wider, each label beside its icon inside the pill. M3 Expressive's replacement for the
     *  navigation drawer. @default modal
     *  @control */
    readonly expanded?: boolean | undefined;
    /** Drawn over the page in a dialog, on a scrim, open while `open` is. A modal rail is
     *  expanded unless `expanded` says otherwise.
     *  @control */
    readonly modal?: boolean | undefined;
    readonly tokens?: InstanceTokens<"navigationRail"> | undefined;
}

/** A navigation component's variant groups and instance tokens. */
export type NavigationVariantProps<C extends NavigationComponent> =
    C extends "navigationRail"
        ? NavigationRailVariantProps
        : NavigationBarVariantProps;

/** What a modal rail's dialog takes: whether it's open, and how it closes. */
export interface NavigationModalProps extends Controllable<"open", boolean> {
    /** @default true @control */
    readonly closeOnEscape?: boolean | undefined;
    /** Whether a click on the scrim closes it. @default true @control */
    readonly closeOnInteractOutside?: boolean | undefined;
}

/** The ids of the elements, for composition. The machine builds each destination's id from the
 *  component's id and the destination's value. */
export interface NavigationElementIds {
    readonly root?: string | undefined;
    readonly item?: ((value: string) => string) | undefined;
}

/** What the navigation machine takes from Root's props. The value is the current destination's,
 *  or `null`. */
export interface NavigationBehaviorProps extends Controllable<
    "value",
    string | null
> {
    /** Disables every destination. @control */
    readonly disabled?: boolean | undefined;
    /** Root's id; the machine finds the element by it. */
    readonly id?: string | undefined;
    readonly ids?: NavigationElementIds | undefined;
}

/** What both navigation components' Roots take besides their variants and the rail's modal props. */
export interface NavigationBaseRootOwnProps
    extends NavigationBehaviorProps, IndicationProps {
    /** A prefix for every part's test id (`main` → `main-item`), or ids by part. */
    readonly testId?: TestIdOverride<NavigationPart> | undefined;
    /** Every part, or some, without the registry's styles. */
    readonly unstyled?: Unstyled<NavigationPart> | undefined;
}

/** Everything Root takes for itself, besides the element's own props and `as`. */
export type NavigationRootOwnProps<C extends NavigationComponent> =
    NavigationVariantProps<C> &
        NavigationBaseRootOwnProps &
        (C extends "navigationRail" ? NavigationModalProps : unknown);

/** The keys of `NavigationRootOwnProps`, which Root keeps off its element. */
export const NAVIGATION_ROOT_PROPS = [
    "color",
    "itemLayout",
    "expanded",
    "modal",
    "open",
    "defaultOpen",
    "onOpenChange",
    "closeOnEscape",
    "closeOnInteractOutside",
    "tokens",
    "disabled",
    "id",
    "ids",
    "value",
    "defaultValue",
    "onValueChange",
    "testId",
    "unstyled",
    "indication",
] as const satisfies readonly (
    | keyof NavigationRootOwnProps<"navigationBar">
    | keyof NavigationRootOwnProps<"navigationRail">
)[];

/** What a destination takes for itself, besides its element's own props. */
export interface NavigationItemOwnProps extends InteractionSourceProps {
    /** The value the component takes when this destination is chosen. */
    readonly value: string;
    /** Where it leads: the destination renders as a link (`<a>`); without it, a button. */
    readonly href?: string | undefined;
    /** Disables this destination only. */
    readonly disabled?: boolean | undefined;
}

/** The keys of `NavigationItemOwnProps`. `href` stays on the element. */
export const NAVIGATION_ITEM_PROPS = [
    "value",
    "disabled",
    "interactionSource",
] as const satisfies readonly (keyof NavigationItemOwnProps)[];

/** One destination of the ready-made components, as data; its label and icon in the framework's
 *  node type. */
export interface NavigationItem<Node = unknown> extends NavigationItemOwnProps {
    readonly label: Node;
    readonly icon?: Node;
    /** Flip the icon under `rtl`, for an icon that points. */
    readonly mirrorIcon?: boolean | undefined;
    /** A badge on the destination: `true` for a dot, a count/string, or badge options. Anchored to
     *  the icon when compact, or inline beside the label on an expanded rail. */
    readonly badge?: ItemBadge<Node> | undefined;
}

/** A section of destinations in a ready-made navigation rail. Its `label` shows as the section
 *  heading while the rail is expanded, and `disabled` disables every destination in the group. */
export type NavigationRailGroup<Node = unknown> = EntryGroup<
    NavigationItem<Node>,
    Node
>;

/** One entry in a ready-made navigation rail's `items`: a destination, a labelled group, or a
 *  separator. */
export type NavigationRailEntry<Node = unknown> = CollectionEntry<
    NavigationItem<Node>,
    Node
>;

/** What the ready-made components render inside Root, in the framework's node type. */
export type NavigationContentProps<
    Node,
    C extends NavigationComponent = NavigationComponent,
> = C extends "navigationRail"
    ? {
          /** The destinations, groups, and separators, in order. */
          readonly items?: readonly NavigationRailEntry<Node>[] | undefined;
          /** The rail's header, above the destinations: a menu button and a FAB, say. */
          readonly header?: Node;
      }
    : {
          /** The destinations, in order. */
          readonly items?: readonly NavigationItem<Node>[] | undefined;
      };

/** The keys of `NavigationContentProps`. */
export const NAVIGATION_CONTENT_PROPS = [
    "items",
    "header",
] as const satisfies readonly (keyof NavigationContentProps<
    unknown,
    "navigationRail"
>)[];

/** The registry selection from Root's props. */
export const navigationSelection = <C extends NavigationComponent>(
    props: NavigationVariantProps<C>,
): Selection<C> => {
    const bar = props as NavigationBarVariantProps;
    const rail = props as NavigationRailVariantProps;
    const expanded = rail.expanded ?? rail.modal;
    return {
        color: props.color,
        ...(bar.itemLayout === undefined ? {} : { itemLayout: bar.itemLayout }),
        ...(expanded === undefined ? {} : { expanded }),
        ...(rail.modal === undefined ? {} : { modal: rail.modal }),
        tokens: props.tokens,
    } as unknown as Selection<C>;
};

/** What a ready-made navigation component's destination is, for a function of the copy in its
 *  `item`, `indicator`, `activeIndicator`, `icon` and `label` keys: its index and data, and
 *  whether it's the current one. */
export interface NavigationItemInstance<Node = unknown> extends ItemInstance<
    NavigationItem<Node>
> {
    readonly selected: boolean;
}

/** The ready-made navigation component's repeated parts, each to its destination. */
export interface NavigationInstances<Node = unknown> {
    readonly item: NavigationItemInstance<Node>;
    readonly indicator: NavigationItemInstance<Node>;
    readonly activeIndicator: NavigationItemInstance<Node>;
    readonly icon: NavigationItemInstance<Node>;
    readonly label: NavigationItemInstance<Node>;
}
