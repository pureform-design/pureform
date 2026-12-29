// The search view's contract, shared by every binding: the props Root takes for itself, how they
// map onto the selection, Zag's dialog (the view: modal, so focus stays in it and goes back when
// it closes) and Zag's combobox (the query and its suggestions), and where the positioner puts
// the view. The search bar that opens it is the trigger: a press on it, or typing into it, opens
// the view, which takes focus in its own input.

import type {
    PartName,
    searchViewMenuAnatomy,
    searchViewOverlayAnatomy,
    TestIdOverride,
} from "@pureform/anatomy";
import type { InstanceTokens, Selection } from "@pureform/styling";

import type { Controllable } from "../controllable";
import {
    filterEntries,
    flattenEntries,
    hasEntryGroups,
    segmentEntries,
} from "../entries";
import type { EntryGroup, EntrySegment, EntrySeparator } from "../entries";
import type { Unstyled } from "../parts";
import type { ReadyMadeTrigger } from "../trigger";
import { containsFilter } from "./autocomplete";
import type { IndicationProps, InteractionSourceProps } from "./indication";
import type { VariantProp } from "./variants";

/** The search view's parts: `"root" | "trigger" | "positioner" | "surface" | "header" |
 *  "leading" | "input" | "trailing" | "divider" | "content"`. */
export type SearchViewPart = PartName<typeof searchViewOverlayAnatomy>;

/** The parts of a suggestion, drawn as a menu item. */
export type SearchViewItemPart = PartName<typeof searchViewMenuAnatomy>;

/** One suggestion, as data. */
export interface SearchViewItem<Node = unknown> extends InteractionSourceProps {
    readonly value: string;
    /** What the suggestion shows, and what the query becomes when it's chosen. */
    readonly label: string;
    /** A second line under the label. */
    readonly supportingText?: Node | undefined;
    /** An icon or other node before the label. */
    readonly leading?: Node | undefined;
    /** An icon or other node at the end of the suggestion. */
    readonly trailing?: Node | undefined;
    /** Secondary text at the end of the suggestion. */
    readonly trailingText?: Node | undefined;
    readonly disabled?: boolean | undefined;
}

/** A group of search view suggestions, optionally titled and/or disabled. */
export type SearchViewGroup<Node = unknown> = EntryGroup<
    SearchViewItem<Node>,
    Node
>;

/** One entry in a ready-made search view's `items`: a suggestion, a group, or a separator. */
export type SearchViewEntry<Node = unknown> =
    | SearchViewItem<Node>
    | SearchViewGroup<Node>
    | EntrySeparator;

/** Which suggestions match the query. */
export type SearchViewFilter<Node = unknown> = (
    item: SearchViewItem<Node>,
    inputValue: string,
) => boolean;

/** Flattens `SearchViewEntry[]` into the ordered list of selectable `SearchViewItem`s. */
export const flattenSearchViewEntries = <Node = unknown>(
    entries: readonly SearchViewEntry<Node>[] | undefined,
): SearchViewItem<Node>[] => (entries ? flattenEntries(entries) : []);

/** Segments `SearchViewEntry[]` into ordered runs of groups, ungrouped items, and separators. */
export const segmentSearchViewEntries = <Node = unknown>(
    entries: readonly SearchViewEntry<Node>[] | undefined,
): EntrySegment<SearchViewItem<Node>, Node>[] =>
    entries ? segmentEntries(entries) : [];

/** Whether `entries` contain any `kind: "group"` entry. */
export const searchViewHasGroups = <Node = unknown>(
    entries: readonly SearchViewEntry<Node>[] | undefined,
): boolean => hasEntryGroups(entries);

/** The search view's variant and instance tokens. */
export interface SearchViewVariantProps {
    /** `fullScreen` covers the viewport; `docked` and `contained` drop over the search bar's
     *  place, inside Root. @default "fullScreen"
     *  @control */
    readonly variant?: VariantProp<"searchView", "variant">;
    /** Whether the search view's content scrolls when it overflows. Set `false` when rendering
     *  your own scroll container (such as a virtualized list) or to avoid clipping. @default true
     *  @control */
    readonly scrollable?: boolean | undefined;
    readonly tokens?: InstanceTokens<"searchView"> | undefined;
}

/** The ids of the search view's elements, for composition. */
export interface SearchViewElementIds {
    readonly root?: string | undefined;
    readonly surface?: string | undefined;
    readonly input?: string | undefined;
    readonly content?: string | undefined;
}

/** What the machines take from Root's props. `open` is the view's; `inputValue` is the query. */
export interface SearchViewBehaviorProps<Node = unknown>
    extends Controllable<"open", boolean>, Controllable<"inputValue", string> {
    /** The suggestions, in order: plain items, `{ kind: "group", label?, items }`, and
     *  `{ kind: "separator" }`; the view shows those `filter` keeps (pruning empty groups and
     *  collapsing stray separators). */
    readonly items?: readonly SearchViewEntry<Node>[] | undefined;
    /** Which suggestions the query keeps. `false` keeps all (the app filters `items`).
     *  @default labels containing the query, ignoring case */
    readonly filter?: SearchViewFilter<Node> | false | undefined;
    /** A suggestion was chosen: by a press, or Enter on the highlighted one. The query becomes
     *  its label. */
    readonly onSelect?:
        | ((details: SearchViewSelectDetails<Node>) => void)
        | undefined;
    /** Enter with no suggestion highlighted: search for the query. */
    readonly onSubmit?:
        | ((details: SearchViewSubmitDetails) => void)
        | undefined;
    /** Close the view once a suggestion is chosen or the query submitted. @default true @control */
    readonly closeOnSelect?: boolean | undefined;
    /** The input's hint, such as "Search mail". @control */
    readonly placeholder?: string | undefined;
    /** The view's name for assistive technology. @default the placeholder, else "Search" */
    readonly "aria-label"?: string | undefined;
    /** @control */
    readonly disabled?: boolean | undefined;
    readonly id?: string | undefined;
    readonly ids?: SearchViewElementIds | undefined;
}

/** What `onSelect` hears. */
export interface SearchViewSelectDetails<Node = unknown> {
    readonly value: string;
    readonly item: SearchViewItem<Node> | undefined;
}

/** What `onSubmit` hears. */
export interface SearchViewSubmitDetails {
    readonly inputValue: string;
}

/** Everything Root takes for itself, besides the element's own props and `as`. */
export interface SearchViewRootOwnProps<Node = unknown>
    extends
        SearchViewVariantProps,
        SearchViewBehaviorProps<Node>,
        IndicationProps {
    readonly testId?: TestIdOverride<SearchViewPart> | undefined;
    readonly unstyled?: Unstyled<SearchViewPart> | undefined;
}

/** The keys of `SearchViewRootOwnProps`, which Root keeps off its element. */
export const SEARCH_VIEW_ROOT_PROPS = [
    "variant",
    "scrollable",
    "tokens",
    "items",
    "filter",
    "onSelect",
    "onSubmit",
    "closeOnSelect",
    "placeholder",
    "aria-label",
    "disabled",
    "id",
    "ids",
    "open",
    "defaultOpen",
    "onOpenChange",
    "inputValue",
    "defaultInputValue",
    "onInputValueChange",
    "testId",
    "unstyled",
    "indication",
] as const satisfies readonly (keyof SearchViewRootOwnProps)[];

/** What the ready-made search view renders, in the framework's node type. */
export interface SearchViewContentProps<Node> {
    /** The search bar that opens the view, or a render function `(props) => Node`; a press on it
     *  or typing into it opens the view. */
    readonly trigger?: ReadyMadeTrigger<Node> | undefined;
    /** The leading icon button's icon. @default a back arrow, which closes the view */
    readonly leading?: Node;
    /** The leading button's name. @default "Back" */
    readonly backLabel?: string | undefined;
    /** Trailing icons; the clear button shows while there's a query unless given. */
    readonly trailing?: Node;
    /** The clear button's name. @default "Clear" */
    readonly clearLabel?: string | undefined;
    /** Content shown when no suggestions match and `children` is not given. */
    readonly empty?: Node;
    /** Content instead of the suggestions, such as recent searches or results. */
    readonly children?: Node;
}

/** The keys of `SearchViewContentProps` the ready-made search view keeps off Root. */
export const SEARCH_VIEW_CONTENT_PROPS = [
    "trigger",
    "leading",
    "backLabel",
    "trailing",
    "clearLabel",
    "empty",
] as const satisfies readonly (keyof SearchViewContentProps<unknown>)[];

/** The registry selection from Root's props. */
export const searchViewSelection = (
    props: SearchViewVariantProps,
): Selection<"searchView"> => ({
    variant: props.variant,
    scrollable: props.scrollable !== false,
    tokens: props.tokens,
});

/** The suggestions' registry selection: the menu's, in its default colors. */
export const searchViewMenuSelection = (props?: {
    readonly grouped?: boolean | undefined;
}): Selection<"menu"> => (props?.grouped ? { grouped: true } : {});

/** The suggestions the view shows for the query, filtering items and pruning empty groups and
 *  redundant separators. */
export const searchViewMatches = <Node = unknown>(
    entries: readonly SearchViewEntry<Node>[],
    inputValue: string,
    filter: SearchViewFilter<Node> | false | undefined,
): SearchViewEntry<Node>[] =>
    filter === false
        ? [...entries]
        : filterEntries(entries, (item) =>
              (filter ?? (containsFilter as SearchViewFilter<Node>))(
                  item,
                  inputValue,
              ),
          );

/** The collection's options: how Zag reads a `SearchViewItem`. */
export const SEARCH_VIEW_COLLECTION = {
    itemToValue: (item: SearchViewItem) => item.value,
    itemToString: (item: SearchViewItem) => item.label,
    isItemDisabled: (item: SearchViewItem) => item.disabled === true,
} as const;

/** The view's name. */
export const searchViewLabel = <Node = unknown>(
    props: SearchViewBehaviorProps<Node>,
): string => props["aria-label"] ?? props.placeholder ?? "Search";

/** Whether a key pressed in the search bar opens the view: Enter, the down arrow, or a
 *  character. */
export const opensSearchView = (event: {
    readonly key: string;
    readonly ctrlKey?: boolean;
    readonly metaKey?: boolean;
    readonly altKey?: boolean;
}): boolean =>
    event.key === "Enter" ||
    event.key === "ArrowDown" ||
    (event.key.length === 1 &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey);

/** The character a key pressed on the search bar carries into the view's query: a printable
 *  one, but not Space, which opens the view like any button's press. */
export const searchViewCarriedKey = (key: string): string | undefined =>
    key.length === 1 && key !== " " ? key : undefined;
