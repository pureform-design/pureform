// The search view: Root, an unstyled positioned element around the trigger (the search bar that
// opens the view) and the view; Zag's dialog (the view is modal: focus stays in it, and goes back
// to the search bar once it closes) and Zag's combobox (the query and its suggestions), with the
// view's surface over the viewport or over the bar's place, its header (leading and trailing
// icons around the input), divider, and content, and the suggestions drawn as menu items. The
// ready-made SearchView sits over them.

import {
    searchViewMenuAnatomy,
    searchViewOverlayAnatomy,
    searchBarAnatomy,
} from "@pureform/anatomy";
import type {
    iconButtonAnatomy,
    PartName,
    TestIdOverride,
} from "@pureform/anatomy";
import {
    flattenSearchViewEntries,
    hasSlotAs,
    isPresent,
    opensSearchView,
    SEARCH_VIEW_COLLECTION,
    SEARCH_VIEW_CONTENT_PROPS,
    SEARCH_VIEW_ROOT_PROPS,
    searchViewCarriedKey,
    searchViewHasGroups,
    searchViewLabel,
    searchViewMatches,
    searchViewMenuSelection,
    searchViewSelection,
    segmentSearchViewEntries,
} from "@pureform/binding-core";
import type {
    MenuScopeInstances,
    SearchViewContentProps,
    SearchViewEntry,
    SearchViewItem,
    SearchViewPart,
    SearchViewRootOwnProps,
    Unstyled,
} from "@pureform/binding-core";
import {
    markMenuGroupEdges,
    playContainerTransform,
    presentProps,
    SEARCH_VIEW_ROOT_STYLE,
    followTriggerWidth,
    SEARCH_VIEW_TRIGGER_STYLE,
    searchViewBarSizing,
    searchViewComboboxProps,
    searchViewPositionerLayout,
    WEB_PORTAL_PROPS,
} from "@pureform/binding-web";
import { searchViewDomDialogProps } from "@pureform/binding-web";
import {
    connectComboboxWeb,
    connectDialogWeb,
    stackPositioner,
} from "@pureform/binding-web";
import type {
    ComboboxWebApi,
    DialogWebApi,
    WebPortalProps,
} from "@pureform/binding-web";
import {
    normalizeSolidProps,
    useMachine as useFsmMachine,
} from "@pureform/fsm-solid-web";
import { mergeWebProps } from "@pureform/fsm-web";
import * as combobox from "@pureform/machines/combobox";
import * as dialog from "@pureform/machines/dialog";
import type { JSX, ValidComponent } from "@solidjs/web";
import {
    type Accessor,
    createEffect,
    createMemo,
    createSignal,
    createUniqueId,
    For,
    omit,
    onCleanup,
    Show,
    untrack,
} from "solid-js";

import { useControllable } from "../controllable";
import { BackIcon, CloseIcon } from "../glyphs";
import { IconButton } from "../icon-button";
import { useIcon } from "../icons";
import { itemInteractionSources } from "../interaction";
import type { ItemInteractionSources } from "../interaction";
import { useReducedMotion } from "../motion";
import { createPartContext } from "../part-context";
import {
    createIconSlot,
    createSlotProps,
    Present,
    useComponent,
} from "../parts";
import type {
    ComponentScope,
    InnerPropsOf,
    MenuScopeProps,
    SlotKeyedProps,
} from "../parts";
import { Portal } from "../portal";
import { usePresence } from "../presence";
import type { Presence } from "../presence";
import type { PartProps } from "../props";
import { useDirection, usePureform } from "../provider";
import { SearchBar } from "../search-bar";
import { Separator } from "../separator";

function SearchViewBackIcon(): JSX.Element {
    const icon = useIcon("searchView", "back", {
        fallback: () => <BackIcon />,
    });
    return <>{icon()}</>;
}

function SearchViewClearIcon(): JSX.Element {
    const icon = useIcon("searchView", "clear", {
        semantic: "close",
        fallback: () => <CloseIcon />,
    });
    return <>{icon()}</>;
}

type Anatomy = typeof searchViewOverlayAnatomy;
type MenuAnatomy = typeof searchViewMenuAnatomy;
type SearchBarAnatomy = typeof searchBarAnatomy;
type IconButtonAnatomy = typeof iconButtonAnatomy;

type SolidSearchViewItem = SearchViewItem<JSX.Element>;
type SolidSearchViewEntry = SearchViewEntry<JSX.Element>;

/** What Root shares with its parts. */
interface SearchViewContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly menu: ComponentScope<MenuAnatomy>;
    readonly view: Accessor<DialogWebApi>;
    readonly query: Accessor<ComboboxWebApi<SolidSearchViewItem>>;
    readonly matchedEntries: Accessor<readonly SolidSearchViewEntry[]>;
    readonly matches: Accessor<readonly SolidSearchViewItem[]>;
    readonly variant: Accessor<string | undefined>;
    readonly setTrigger: (element: HTMLElement) => void;
    readonly presence: Presence;
    readonly sources: ItemInteractionSources;
    readonly setPositioner: (element: HTMLElement) => void;
    readonly setSurface: (element: HTMLElement) => void;
    readonly label: Accessor<string>;
    readonly disabled: Accessor<boolean | undefined>;
    readonly setInput: (element: HTMLInputElement) => void;
    readonly submit: () => void;
}

interface ItemContextValue {
    readonly item: Accessor<SolidSearchViewItem>;
}

const context = createPartContext<SearchViewContextValue>("SearchView");
const itemContext = createPartContext<ItemContextValue>("SearchView", "Item");

/** Root's props: the variant and tokens, the machines' props (`open`, `inputValue`, `items`,
 *  `onSelect`, …), `testId` and `unstyled` for every part, `as`, and the element's own props. */
export interface SearchViewRootProps
    extends
        Omit<PartProps, keyof SearchViewRootOwnProps<JSX.Element>>,
        SearchViewRootOwnProps<JSX.Element> {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ValidComponent | undefined;
    /** The suggestions' own props, drawn as menu items: `testId`, `unstyled`, and `tokens` (the
     *  ready-made also takes `class`, `style`, and `slotProps` keyed by the items' parts, also by
     *  suggestion, `MenuScopeInstances`). */
    readonly menuProps?: SearchViewMenuProps | undefined;
}

/** The list's own props, keyed by the menu's parts (an option's also by option). */
type SearchViewMenuProps = MenuScopeProps<MenuAnatomy, SolidSearchViewItem>;

/** A part's props: the element's own, and the part's `unstyled`. */
export interface SearchViewPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** A leading or trailing part's props: a part's, and `mirror` to flip an icon under `rtl`. */
export interface SearchViewIconProps extends SearchViewPartProps {
    readonly mirror?: boolean | undefined;
}

/** A suggestion's props: the suggestion, as data, and a part's. */
export interface SearchViewItemProps extends SearchViewPartProps {
    readonly item: SolidSearchViewItem;
}

/** A group's props: its `id`, whether it has a visible label, and a part's. */
export interface SearchViewItemGroupProps extends SearchViewPartProps {
    readonly id: string;
    readonly labelled?: boolean | undefined;
}

/** A group label's props: the `id` of the group it names, and a part's. */
export interface SearchViewItemGroupLabelProps extends SearchViewPartProps {
    readonly htmlFor: string;
}

/** The trigger's props: a part's, plus optional `as` to render a custom element or render function. */
export interface SearchViewTriggerProps extends SearchViewPartProps {
    readonly as?: ValidComponent | undefined;
}

/** The search view's root, a positioned `<div>` around the trigger and the view, so a docked
 *  view drops over the search bar. The registry doesn't style it. */
function Root(props: SearchViewRootProps): JSX.Element {
    const id = createUniqueId();
    const dir = useDirection();
    const open = useControllable<"open", boolean>("SearchView", "open", props);
    const inputValue = useControllable<"inputValue", string>(
        "SearchView",
        "inputValue",
        props,
    );
    let input: HTMLInputElement | undefined;
    const view = useFsmMachine(
        dialog.machine,
        () =>
            ({
                id,
                dir: dir(),
                ...searchViewDomDialogProps(props, () => input ?? null),
                ...open.machineProps(),
            }) as dialog.DialogProps,
    );
    const viewApi = createMemo(() => connectDialogWeb(view));
    const [typed, setTyped] = createSignal(
        untrack(() => props.inputValue ?? props.defaultInputValue ?? ""),
    );
    const matchedEntries = createMemo(() =>
        searchViewMatches(props.items ?? [], typed(), props.filter),
    );
    const matches = createMemo(() =>
        flattenSearchViewEntries(matchedEntries()),
    );
    const grouped = createMemo(() => searchViewHasGroups(matchedEntries()));
    const collection = createMemo(() =>
        combobox.collection<SolidSearchViewItem>({
            items: matches(),
            ...SEARCH_VIEW_COLLECTION,
        }),
    );
    const close = () => {
        if (props.closeOnSelect !== false) viewApi().setOpen(false);
    };
    const sources = itemInteractionSources();
    const service = useFsmMachine(combobox.machine, () => {
        const text = inputValue.machineProps();
        return {
            id,
            ...sources.machineProps,
            dir: dir(),
            collection: collection(),
            ...searchViewComboboxProps(props, viewApi().open),
            ...text,
            onInputValueChange: (details: { inputValue: string }) => {
                setTyped(details.inputValue);
                text.onInputValueChange({ inputValue: details.inputValue });
            },
            onSelect: (details: { itemValue?: string | undefined }) => {
                const value = details.itemValue;
                if (value === undefined) return;
                props.onSelect?.({
                    value,
                    item: untrack(matches).find((item) => item.value === value),
                });
                close();
            },
        } as combobox.Props;
    });
    const query = createMemo(() =>
        connectComboboxWeb(
            service as unknown as combobox.Service<SolidSearchViewItem>,
            normalizeSolidProps,
        ),
    );
    const submit = () => {
        props.onSubmit?.({ inputValue: query().inputValue });
        close();
    };
    let positioner: HTMLElement | undefined;
    let trigger: HTMLElement | undefined;
    let surface: HTMLElement | undefined;
    const state = usePureform();
    const presence = usePresence(
        () => viewApi().open,
        (surfaceEl) =>
            positioner ? stackPositioner(positioner, surfaceEl) : undefined,
    );
    // A dropped view is as wide as the bar, which may stop short of Root. Size and position it
    // before measuring the container transform so `dx`/`sx` reflect the final resting bounds.
    createEffect(
        () =>
            (props.variant === "docked" || props.variant === "contained") &&
            presence.present(),
        (follow) => {
            if (!follow || !trigger || !positioner) return;
            return followTriggerWidth(trigger, positioner);
        },
    );
    const reducedMotion = useReducedMotion();
    // Morph the surface from the search bar trigger on open using M3 Expressive springs.
    createEffect(
        () => [viewApi().open, reducedMotion(), state().registry] as const,
        ([open, reduced, registry]) => {
            if (!open || reduced || !trigger || !surface) return;
            const rect = trigger.getBoundingClientRect();
            const animation = playContainerTransform({
                from: {
                    x: rect.left,
                    y: rect.top,
                    width: rect.width,
                    height: rect.height,
                },
                target: surface,
                registry,
                role: "spatialDefault",
                fade: false,
                reducedMotion: reduced,
            });
            return () => animation.cancel();
        },
    );
    const scope = useComponent(searchViewOverlayAnatomy, {
        selection: () => searchViewSelection(props),
        testId: () => props.testId as TestIdOverride<keyof Anatomy["parts"]>,
        unstyled: () => props.unstyled as Unstyled<keyof Anatomy["parts"]>,
    });
    const menu = useComponent(searchViewMenuAnatomy, {
        selection: () => ({
            ...searchViewMenuSelection({ grouped: grouped() }),
            tokens: props.menuProps?.tokens,
        }),
        testId: () =>
            props.menuProps?.testId ??
            (typeof props.testId === "string" ? props.testId : undefined),
        unstyled: () =>
            props.menuProps?.unstyled as Unstyled<PartName<MenuAnatomy>>,
        indication: () => props.indication,
    });
    const rest = omit(props, "as", "menuProps", ...SEARCH_VIEW_ROOT_PROPS);
    return (
        <context.Provider
            value={{
                scope,
                menu,
                view: viewApi,
                query,
                matchedEntries,
                matches,
                variant: () => props.variant as string | undefined,
                presence,
                sources,
                setPositioner: (element) => {
                    positioner = element;
                },
                setTrigger: (element) => {
                    trigger = element;
                },
                setSurface: (element) => {
                    surface = element;
                },
                label: () => searchViewLabel(props),
                disabled: () => props.disabled,
                setInput: (element) => {
                    input = element;
                },
                submit,
            }}
        >
            {scope.render("root", {
                element: "div",
                as: () => props.as,
                machine: () => ({ style: SEARCH_VIEW_ROOT_STYLE }),
                props: rest,
            })}
        </context.Provider>
    );
}

/** The search bar that opens the view: a native `<button>` around it, named from the view's
 *  label (the placeholder), which says it opens a dialog (`aria-haspopup`) and whether it's open
 *  (`aria-expanded`). A press on it, Enter, Space, the down arrow, or typing opens it, and a
 *  typed character carries over to the view's query. Put no interactive element in it: the
 *  ready-made's search bar is inert. The registry doesn't style it. */
function Trigger(props: SearchViewTriggerProps): JSX.Element {
    const { scope, view, query, label, disabled, setTrigger } =
        context.use("Trigger");
    const rest = omit(props, "unstyled", "as");
    return scope.render("trigger", {
        element: "button",
        as: () => props.as,
        ref: setTrigger,
        machine: () =>
            mergeWebProps(
                view().getTriggerProps(),
                normalizeSolidProps({
                    "aria-label": label(),
                    disabled: disabled(),
                    style: SEARCH_VIEW_TRIGGER_STYLE,
                    onKeyDown: (event: KeyboardEvent) => {
                        if (view().open || !opensSearchView(event)) return;
                        event.preventDefault();
                        const carried = searchViewCarriedKey(event.key);
                        if (carried !== undefined)
                            query().setInputValue(
                                query().inputValue + carried,
                                "input-change",
                            );
                        view().setOpen(true);
                    },
                }),
            ),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** Places the view over the viewport (`fullScreen`) or over the search bar's place, stacked at
 *  its surface's layer; hidden once it's closed and its exit animation is over. The registry
 *  doesn't style it. */
function Positioner(props: SearchViewPartProps): JSX.Element {
    const { scope, view, variant, presence, setPositioner } =
        context.use("Positioner");
    const rest = omit(props, "unstyled");
    return scope.render("positioner", {
        element: "div",
        ref: setPositioner,
        machine: () =>
            mergeWebProps(
                normalizeSolidProps(view().getPositionerProps()),
                normalizeSolidProps(
                    searchViewPositionerLayout(variant(), presence.present()),
                ),
            ),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The view's surface, a modal dialog. It stays while its exit animation runs. */
function Surface(props: SearchViewPartProps): JSX.Element {
    const { scope, view, presence, setSurface } = context.use("Surface");
    const rest = omit(props, "unstyled");
    return scope.render("surface", {
        element: "div",
        ref: (element) => {
            setSurface(element);
            presence.ref(element);
        },
        machine: () =>
            presentProps(view().getContentProps(), presence.present()),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The row at the top: the leading icon, the input, and the trailing icons. */
function Header(props: SearchViewPartProps): JSX.Element {
    const { scope } = context.use("Header");
    const rest = omit(props, "unstyled");
    return scope.render("header", {
        element: "div",
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** Before the input: an icon, or an icon button such as back (the ready-made's closes the
 *  view). */
function Leading(props: SearchViewIconProps): JSX.Element {
    const { scope } = context.use("Leading");
    const rest = omit(props, "unstyled", "mirror");
    return scope.render("leading", {
        element: "span",
        states: () => ({ mirrored: props.mirror }),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The query: the combobox input, which takes focus as the view opens. The arrow keys move
 *  through the suggestions, Enter chooses the highlighted one or submits the query, and Escape
 *  closes the view. */
function Input(props: SearchViewPartProps): JSX.Element {
    const { scope, query, setInput, submit } = context.use("Input");
    const rest = omit(props, "unstyled");
    return scope.render("input", {
        element: "input",
        machine: () =>
            mergeWebProps(
                query().getInputProps(),
                normalizeSolidProps({
                    type: "search",
                    onKeyDown: (event: { readonly key: string }) => {
                        if (
                            event.key === "Enter" &&
                            query().highlightedValue === null
                        )
                            submit();
                    },
                }),
            ),
        ref: (element) => setInput(element as HTMLInputElement),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** After the input: icons or icon buttons, such as clear. */
function Trailing(props: SearchViewIconProps): JSX.Element {
    const { scope } = context.use("Trailing");
    const rest = omit(props, "unstyled", "mirror");
    return scope.render("trailing", {
        element: "span",
        states: () => ({ mirrored: props.mirror }),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The line between the header and the content (none in the contained view). */
function Divider(props: SearchViewPartProps): JSX.Element {
    const { scope } = context.use("Divider");
    const rest = omit(props, "unstyled");
    return scope.render("divider", {
        element: "div",
        machine: () => ({ role: "presentation" }),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The suggestions: the combobox's listbox, or any content (results, recent searches). */
function Content(props: SearchViewPartProps): JSX.Element {
    const { scope, query } = context.use("Content");
    const rest = omit(props, "unstyled");
    let stop: (() => void) | undefined;
    onCleanup(() => {
        stop?.();
        stop = undefined;
    });
    return scope.render("content", {
        element: "div",
        ref: (element) => {
            stop?.();
            stop = markMenuGroupEdges(element);
        },
        // SearchView renders no combobox `<label>`, so drop Zag's `aria-labelledby` (whose server
        // default points to a nonexistent label id and is removed after hydration).
        machine: () => {
            const { "aria-labelledby": _, ...contentProps } =
                query().getContentProps();
            return contentProps;
        },
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** A group of suggestions, named by the ItemGroupLabel whose `htmlFor` is its `id`. */
function ItemGroup(props: SearchViewItemGroupProps): JSX.Element {
    const { menu, query } = context.use("ItemGroup");
    const rest = omit(props, "unstyled", "id", "labelled");
    return menu.render("itemGroup", {
        element: "div",
        machine: () => {
            const groupProps = query().getItemGroupProps({ id: props.id });
            if (props.labelled === false && "aria-labelledby" in groupProps) {
                const { "aria-labelledby": _, ...unlabelled } =
                    groupProps as Record<string, unknown>;
                return unlabelled;
            }
            return groupProps;
        },
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** A group's label. */
function ItemGroupLabel(props: SearchViewItemGroupLabelProps): JSX.Element {
    const { menu, query } = context.use("ItemGroupLabel");
    const rest = omit(props, "unstyled", "htmlFor");
    return menu.render("itemGroupLabel", {
        element: "div",
        machine: () =>
            query().getItemGroupLabelProps({ htmlFor: props.htmlFor }),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** A suggestion, drawn as a menu item; the highlighted one shows the hover state. */
function Item(props: SearchViewItemProps): JSX.Element {
    const { menu, query, sources } = context.use("Item");
    const item = () => props.item;
    const source = sources.item(
        () => props.item.value,
        () => props.item.interactionSource,
    );
    const rest = omit(props, "unstyled", "item");
    return (
        <itemContext.Provider value={{ item }}>
            {menu.render("item", {
                element: "div",
                interactionSource: source,
                machine: () => query().getItemProps({ item: item() }),
                states: () => ({
                    hover: query().getItemState({ item: item() }).highlighted,
                }),
                unstyled: () => props.unstyled,
                props: rest,
            })}
        </itemContext.Provider>
    );
}

const itemPart = (
    part:
        | "itemLeading"
        | "itemContent"
        | "itemSupportingText"
        | "itemTrailing"
        | "itemTrailingText",
    name: string,
) =>
    function ItemPart(props: SearchViewIconProps): JSX.Element {
        const { menu } = context.use(name);
        const rest = omit(props, "unstyled", "mirror");
        return menu.render(part, {
            element: "span",
            states: () => ({ mirrored: props.mirror }),
            unstyled: () => props.unstyled,
            props: rest,
        });
    };

/** An icon before a suggestion's text, such as a clock for a recent search. */
const ItemLeading = itemPart("itemLeading", "ItemLeading");
/** A suggestion's text: its label and supporting text. */
const ItemContent = itemPart("itemContent", "ItemContent");
/** A second line under a suggestion's label. */
const ItemSupportingText = itemPart("itemSupportingText", "ItemSupportingText");
/** An icon after a suggestion's text. */
const ItemTrailing = itemPart("itemTrailing", "ItemTrailing");
/** Secondary text at the end of a suggestion. */
const ItemTrailingText = itemPart("itemTrailingText", "ItemTrailingText");

/** A suggestion's label. */
function ItemLabel(props: SearchViewPartProps): JSX.Element {
    const { menu, query } = context.use("ItemLabel");
    const { item } = itemContext.use("ItemLabel");
    const rest = omit(props, "unstyled");
    return menu.render("itemLabel", {
        element: "span",
        machine: () => query().getItemTextProps({ item: item() }),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The ready-made search view's props: Root's, with `class`, `style`, and `slotProps` keyed by
 *  part, the search bar that opens it (a search bar showing the query unless given), the leading
 *  and trailing icons, and content in place of the suggestions. */
export interface SearchViewProps
    extends
        Omit<SearchViewRootProps, keyof SlotKeyedProps<Anatomy> | "children">,
        SlotKeyedProps<Anatomy>,
        SearchViewContentProps<JSX.Element>,
        WebPortalProps {
    readonly testId?: TestIdOverride<SearchViewPart>;
    readonly unstyled?: Unstyled<SearchViewPart>;
    /** The search bar drawn as the trigger when `trigger` isn't given. */
    readonly searchBarProps?: InnerPropsOf<SearchBarAnatomy> | undefined;
    /** The back button in the header. */
    readonly backButtonProps?: InnerPropsOf<IconButtonAnatomy> | undefined;
    /** The clear button shown while there's a query. */
    readonly clearButtonProps?: InnerPropsOf<IconButtonAnatomy> | undefined;
}

const READY_MADE_PROPS = [
    "class",
    "style",
    "slotProps",
    "children",
    "searchBarProps",
    "backButtonProps",
    "clearButtonProps",
    ...SEARCH_VIEW_CONTENT_PROPS,
    ...WEB_PORTAL_PROPS,
] as const;

// Inside Root, so it can read the query and the suggestions.
function ReadyMadeContent(props: {
    readonly own: SearchViewProps;
    readonly slots: ReturnType<typeof createSlotProps<Anatomy>>;
}): JSX.Element {
    const { view, query, matchedEntries, matches } = context.use("Root");
    // oxlint-disable-next-line solid/reactivity -- the parent's own props, passed once and never replaced
    const own = props.own;
    const barScope = useComponent(searchBarAnatomy, {
        selection: () => ({ tokens: own.searchBarProps?.tokens }),
    });
    const barSlots = createSlotProps<SearchBarAnatomy>({
        get style() {
            return own.searchBarProps?.style;
        },
        get slotProps() {
            return own.searchBarProps?.slotProps;
        },
    });
    const barRoot = barScope.part("root", { props: barSlots("root") });
    // oxlint-disable-next-line solid/reactivity -- the parent's slot props function, passed once and never replaced
    const slots = props.slots;
    const menuSlots = createSlotProps<
        MenuAnatomy,
        never,
        MenuScopeInstances<SolidSearchViewItem>
    >({
        get class() {
            return own.menuProps?.class;
        },
        get style() {
            return own.menuProps?.style;
        },
        get slotProps() {
            return own.menuProps?.slotProps;
        },
        get unstyled() {
            return own.menuProps?.unstyled;
        },
    } as SlotKeyedProps<
        MenuAnatomy,
        never,
        MenuScopeInstances<SolidSearchViewItem>
    >);
    const menuItemGroup = menuSlots("itemGroup");
    const menuItemGroupLabel = menuSlots("itemGroupLabel");
    const groupId = createUniqueId();
    const segments = createMemo(() =>
        segmentSearchViewEntries(matchedEntries()),
    );
    const hasGroups = createMemo(() => searchViewHasGroups(matchedEntries()));
    const order = createMemo(
        () => new Map(matches().map((item, index) => [item.value, index])),
    );
    const renderItems = (
        list: () => readonly SolidSearchViewItem[],
        groupDisabled?: boolean,
    ) => (
        <For each={list()} keyed={(item: SolidSearchViewItem) => item.value}>
            {(item) => {
                const resolved = () =>
                    groupDisabled ? { ...item(), disabled: true } : item();
                const copy = () => ({
                    index: order().get(item().value) ?? 0,
                    item: resolved(),
                });
                return (
                    <Item item={resolved()} {...menuSlots("item", copy)}>
                        <Present value={item().leading}>
                            {(node) => (
                                <ItemLeading
                                    {...menuSlots("itemLeading", copy)}
                                >
                                    {node()}
                                </ItemLeading>
                            )}
                        </Present>
                        <ItemContent {...menuSlots("itemContent", copy)}>
                            <ItemLabel {...menuSlots("itemLabel", copy)}>
                                {item().label}
                            </ItemLabel>
                            <Present value={item().supportingText}>
                                {(text) => (
                                    <ItemSupportingText
                                        {...menuSlots(
                                            "itemSupportingText",
                                            copy,
                                        )}
                                    >
                                        {text()}
                                    </ItemSupportingText>
                                )}
                            </Present>
                        </ItemContent>
                        <Present value={item().trailing}>
                            {(node) => (
                                <ItemTrailing
                                    {...menuSlots("itemTrailing", copy)}
                                >
                                    {node()}
                                </ItemTrailing>
                            )}
                        </Present>
                        <Present value={item().trailingText}>
                            {(text) => (
                                <ItemTrailingText
                                    {...menuSlots("itemTrailingText", copy)}
                                >
                                    {text()}
                                </ItemTrailingText>
                            )}
                        </Present>
                    </Item>
                );
            }}
        </For>
    );
    const trailing = createIconSlot(() => own.trailing);
    const trailingSlot = slots("trailing");
    const triggerSlot = slots("trigger");
    const trigger = createMemo(() => own.trigger);
    const customTrigger = () => isPresent(trigger()) || hasSlotAs(triggerSlot);
    return (
        <>
            <Show
                when={typeof trigger() === "function"}
                fallback={
                    <Trigger
                        style={
                            customTrigger()
                                ? { "max-width": "none" }
                                : searchViewBarSizing(barRoot.style)
                        }
                        {...triggerSlot}
                    >
                        <Show
                            when={customTrigger()}
                            fallback={
                                <SearchBar
                                    {...own.searchBarProps}
                                    as="span"
                                    inert
                                    placeholder={own.placeholder}
                                    disabled={own.disabled}
                                    value={query().inputValue}
                                    readOnly
                                />
                            }
                        >
                            {isPresent(trigger())
                                ? (trigger() as JSX.Element)
                                : null}
                        </Show>
                    </Trigger>
                }
            >
                <Trigger {...triggerSlot} as={trigger() as ValidComponent} />
            </Show>
            <Portal
                disabled={
                    !(
                        own.portalled ??
                        (own.variant !== "docked" &&
                            own.variant !== "contained")
                    )
                }
                container={own.portalContainer}
            >
                <Positioner {...slots("positioner")}>
                    <Surface {...slots("surface")}>
                        <Header {...slots("header")}>
                            <Leading mirror {...slots("leading")}>
                                <IconButton
                                    {...own.backButtonProps}
                                    aria-label={own.backLabel ?? "Back"}
                                    icon={
                                        <Present
                                            value={own.leading}
                                            fallback={<SearchViewBackIcon />}
                                        />
                                    }
                                    onClick={() => view().setOpen(false)}
                                />
                            </Leading>
                            <Input {...slots("input")} />
                            <Show
                                when={
                                    isPresent(trailing.content()) ||
                                    query().inputValue !== ""
                                }
                            >
                                <Trailing
                                    {...trailingSlot}
                                    ref={trailing.ref(trailingSlot)}
                                >
                                    {isPresent(trailing.content()) ? (
                                        trailing.content()
                                    ) : (
                                        <IconButton
                                            {...own.clearButtonProps}
                                            aria-label={
                                                own.clearLabel ?? "Clear"
                                            }
                                            icon={<SearchViewClearIcon />}
                                            onClick={() => {
                                                query().setInputValue(
                                                    "",
                                                    "clear-trigger",
                                                );
                                                query().focus();
                                            }}
                                        />
                                    )}
                                </Trailing>
                            </Show>
                        </Header>
                        <Divider {...slots("divider")} />
                        <Content {...slots("content")}>
                            <Present
                                value={own.children}
                                fallback={
                                    <Show
                                        when={matches().length > 0}
                                        fallback={<Present value={own.empty} />}
                                    >
                                        <For each={segments()}>
                                            {(seg, index) => {
                                                if (seg.kind === "separator") {
                                                    return (
                                                        <Separator inset="middle" />
                                                    );
                                                }
                                                const id = () =>
                                                    `${groupId}-${seg.id || index()}`;
                                                const labelled =
                                                    !seg.anonymous &&
                                                    isPresent(seg.label);
                                                return (
                                                    <Show
                                                        when={
                                                            hasGroups() ||
                                                            !seg.anonymous
                                                        }
                                                        fallback={renderItems(
                                                            () => seg.items,
                                                            seg.disabled,
                                                        )}
                                                    >
                                                        <ItemGroup
                                                            {...menuItemGroup}
                                                            id={id()}
                                                            labelled={labelled}
                                                        >
                                                            <Show
                                                                when={labelled}
                                                            >
                                                                <ItemGroupLabel
                                                                    // oxlint-disable-next-line solid/no-react-specific-props -- a component prop for Zag's getItemGroupLabelProps({ htmlFor }), not the DOM attribute
                                                                    htmlFor={id()}
                                                                    {...menuItemGroupLabel}
                                                                >
                                                                    {seg.label}
                                                                </ItemGroupLabel>
                                                            </Show>
                                                            {renderItems(
                                                                () => seg.items,
                                                                seg.disabled,
                                                            )}
                                                        </ItemGroup>
                                                    </Show>
                                                );
                                            }}
                                        </For>
                                    </Show>
                                }
                            />
                        </Content>
                    </Surface>
                </Positioner>
            </Portal>
        </>
    );
}

/** The ready-made search view: the search bar that opens it, and the view with the back button,
 *  the query, the clear button while there's a query, the divider, and the suggestions. */
function ReadyMade(props: SearchViewProps): JSX.Element {
    const slots = createSlotProps(props);
    const own = omit(props, ...READY_MADE_PROPS) as SearchViewRootProps;
    const root = slots("root") as object;
    return (
        <Root {...own} {...root}>
            <ReadyMadeContent own={props} slots={slots} />
        </Root>
    );
}

/** Material's search view. Use it ready-made, `<SearchView placeholder="Search mail" items={[{
 *  value: "inbox", label: "Inbox" }, …]} onSelect={…} onSubmit={…} />`, or compose its parts
 *  under `SearchView.Root`: `Trigger` (around a SearchBar), then `Positioner` holding `Surface`,
 *  which holds `Header` (with `Leading`, `Input`, and `Trailing`), `Divider`, and `Content`, with
 *  an `Item` per suggestion (holding `ItemLeading`, `ItemContent` with `ItemLabel` and
 *  `ItemSupportingText`, and `ItemTrailing`). */
export const SearchView = Object.assign(ReadyMade, {
    Root,
    Trigger,
    Positioner,
    Surface,
    Header,
    Leading,
    Input,
    Trailing,
    Divider,
    Content,
    ItemGroup,
    ItemGroupLabel,
    Item,
    ItemLeading,
    ItemContent,
    ItemLabel,
    ItemSupportingText,
    ItemTrailing,
    ItemTrailingText,
});
