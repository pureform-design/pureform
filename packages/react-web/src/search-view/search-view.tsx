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
import type { iconButtonAnatomy } from "@pureform/anatomy";
import type { PartName, TestIdOverride } from "@pureform/anatomy";
import {
    flattenEntries,
    hasEntryGroups,
    hasSlotAs,
    isPresent,
    opensSearchView,
    SEARCH_VIEW_COLLECTION,
    SEARCH_VIEW_ROOT_PROPS,
    searchViewCarriedKey,
    searchViewLabel,
    searchViewMatches,
    searchViewMenuSelection,
    searchViewSelection,
    segmentEntries,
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
    normalizeReactProps,
    useMachine as useFsmMachine,
} from "@pureform/fsm-react-web";
import { mergeWebProps } from "@pureform/fsm-web";
import * as combobox from "@pureform/machines/combobox";
import * as dialog from "@pureform/machines/dialog";
import {
    type ElementType,
    Fragment,
    type KeyboardEvent,
    type ReactNode,
    type RefObject,
    useCallback,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import { useControllable } from "../controllable";
import { BackIcon, CloseIcon } from "../glyphs";
import { IconButton } from "../icon-button";
import { useIcon } from "../icons";
import { useItemInteractionSources } from "../interaction";
import type { ItemInteractionSources } from "../interaction";
import { useReducedMotion } from "../motion";
import { createPartContext } from "../part-context";
import { useComponent, useSlotProps } from "../parts";
import type {
    ComponentScope,
    InnerPropsOf,
    MenuScopeProps,
    SlotKeyedProps,
} from "../parts";
import { Portal } from "../portal";
import { usePresence } from "../presence";
import type { Presence } from "../presence";
import { omitProps } from "../props";
import type { PartProps } from "../props";
import { useComponentState, useDirection } from "../provider";
import { SearchBar } from "../search-bar";
import { Separator } from "../separator";

function SearchViewBackIcon(): ReactNode {
    return useIcon("searchView", "back", { fallback: <BackIcon /> });
}

function SearchViewClearIcon(): ReactNode {
    return useIcon("searchView", "clear", {
        semantic: "close",
        fallback: <CloseIcon />,
    });
}

type Anatomy = typeof searchViewOverlayAnatomy;
type MenuAnatomy = typeof searchViewMenuAnatomy;
type SearchBarAnatomy = typeof searchBarAnatomy;
type IconButtonAnatomy = typeof iconButtonAnatomy;

/** What Root shares with its parts. */
interface SearchViewContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly menu: ComponentScope<MenuAnatomy>;
    readonly view: DialogWebApi;
    readonly query: ComboboxWebApi<SearchViewItem<ReactNode>>;
    readonly matchedEntries: readonly SearchViewEntry<ReactNode>[];
    readonly matches: readonly SearchViewItem<ReactNode>[];
    readonly variant: string | undefined;
    readonly presence: Presence;
    readonly sources: ItemInteractionSources;
    readonly positioner: RefObject<HTMLElement | null>;
    readonly trigger: RefObject<HTMLElement | null>;
    readonly setSurface: (element: HTMLElement | null) => void;
    readonly label: string;
    readonly disabled: boolean | undefined;
    readonly setInput: (element: HTMLElement | null) => void;
    readonly submit: () => void;
}

/** What a suggestion shares with its parts. */
interface ItemContextValue {
    readonly item: SearchViewItem<ReactNode>;
}

const context = createPartContext<SearchViewContextValue>("SearchView");
const itemContext = createPartContext<ItemContextValue>("SearchView", "Item");

/** Root's props: the variant and tokens, the machines' props (`open`, `inputValue`, `items`,
 *  `onSelect`, …), `testId` and `unstyled` for every part, `as`, and the element's own props. */
export interface SearchViewRootProps
    extends
        Omit<PartProps, keyof SearchViewRootOwnProps<ReactNode>>,
        SearchViewRootOwnProps<ReactNode> {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ElementType | undefined;
    /** The suggestions' own props, drawn as menu items: `testId`, `unstyled`, and `tokens` (the
     *  ready-made also takes `className`, `style`, and `slotProps` keyed by the items' parts, also
     *  by suggestion, `MenuScopeInstances`). */
    readonly menuProps?: SearchViewMenuProps | undefined;
}

/** The list's own props, keyed by the menu's parts (an option's also by option). */
type SearchViewMenuProps = MenuScopeProps<
    MenuAnatomy,
    SearchViewItem<ReactNode>
>;

const NO_MENU_PROPS: SearchViewMenuProps = {};

/** A part's props: the element's own, and the part's `unstyled`. */
export interface SearchViewPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** Trigger's props: a part's, plus `as` (and props for the custom control). */
export interface SearchViewTriggerProps extends SearchViewPartProps {
    readonly as?: ElementType | undefined;
    readonly [prop: string]: unknown;
}

/** A leading or trailing part's props: a part's, and `mirror` to flip an icon under `rtl`. */
export interface SearchViewIconProps extends SearchViewPartProps {
    readonly mirror?: boolean | undefined;
}

/** A suggestion's props: the suggestion, as data, and a part's. */
export interface SearchViewItemProps extends SearchViewPartProps {
    readonly item: SearchViewItem<ReactNode>;
}

/** A group's props: its `id`, which its label points at, and a part's. */
export interface SearchViewItemGroupProps extends SearchViewPartProps {
    readonly id: string;
    readonly labelled?: boolean | undefined;
}

/** A group label's props: the `id` of its group, and a part's. */
export interface SearchViewItemGroupLabelProps extends Omit<
    SearchViewPartProps,
    "id"
> {
    readonly group: string;
}

const NO_ITEMS: readonly SearchViewEntry<ReactNode>[] = [];

/** The search view's root, a positioned `<div>` around the trigger and the view, so a docked
 *  view drops over the search bar. The registry doesn't style it. */
function Root(props: SearchViewRootProps): ReactNode {
    const id = useId();
    const dir = useDirection();
    const open = useControllable<"open", boolean>("SearchView", "open", props);
    const inputValue = useControllable<"inputValue", string>(
        "SearchView",
        "inputValue",
        props,
    );
    const input = useRef<HTMLElement | null>(null);
    const setInput = useCallback((element: HTMLElement | null) => {
        input.current = element;
    }, []);
    const view = useFsmMachine(dialog.machine, {
        id,
        dir,
        // oxlint-disable-next-line react/refs -- the callback reads the ref when it runs, after render
        ...searchViewDomDialogProps(props, () => input.current),
        ...open.machineProps,
    } as dialog.DialogProps);
    const viewApi = connectDialogWeb(view);
    // What the input shows, for the filter: Zag's own once it runs, the given text before.
    const [typed, setTyped] = useState(
        () => props.inputValue ?? props.defaultInputValue ?? "",
    );
    const items = props.items ?? NO_ITEMS;
    const matchedEntries = useMemo(
        () => searchViewMatches(items, typed, props.filter),
        [items, typed, props.filter],
    );
    const matches = useMemo(
        () => flattenEntries(matchedEntries),
        [matchedEntries],
    );
    const collection = useMemo(
        () =>
            combobox.collection<SearchViewItem<ReactNode>>({
                items: matches,
                ...SEARCH_VIEW_COLLECTION,
            }),
        [matches],
    );
    const close = () => {
        if (props.closeOnSelect !== false) viewApi.setOpen(false);
    };
    const sources = useItemInteractionSources();
    const text = inputValue.machineProps;
    const service = useFsmMachine(combobox.machine, {
        id,
        ...sources.machineProps,
        dir,
        collection,
        ...searchViewComboboxProps(props, viewApi.open),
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
                item: matches.find((item) => item.value === value),
            });
            close();
        },
    } as combobox.Props);
    const query = connectComboboxWeb(
        service as unknown as combobox.Service<SearchViewItem<ReactNode>>,
        normalizeReactProps,
    );
    const submit = () => {
        props.onSubmit?.({ inputValue: query.inputValue });
        close();
    };
    const positioner = useRef<HTMLElement | null>(null);
    const triggerRef = useRef<HTMLElement | null>(null);
    const surfaceRef = useRef<HTMLElement | null>(null);
    const setSurface = useCallback((element: HTMLElement | null) => {
        surfaceRef.current = element;
    }, []);
    const { registry } = useComponentState();
    const presence = usePresence(viewApi.open, (surface) =>
        positioner.current
            ? stackPositioner(positioner.current, surface)
            : undefined,
    );
    // A dropped view is as wide as the bar, which may stop short of Root. Size and position it
    // before measuring the container transform so `dx`/`sx` reflect the final resting bounds.
    const dropped = props.variant === "docked" || props.variant === "contained";
    useLayoutEffect(() => {
        if (!dropped || !presence.present) return;
        const trigger = triggerRef.current;
        const placed = positioner.current;
        return trigger && placed
            ? followTriggerWidth(trigger, placed)
            : undefined;
    }, [dropped, presence.present]);
    const reducedMotion = useReducedMotion();
    // Morph the surface from the search bar trigger on open using M3 Expressive springs.
    useLayoutEffect(() => {
        if (!viewApi.open || reducedMotion) return;
        const from = triggerRef.current;
        const target = surfaceRef.current;
        if (!from || !target) return;
        const rect = from.getBoundingClientRect();
        const animation = playContainerTransform({
            from: {
                x: rect.left,
                y: rect.top,
                width: rect.width,
                height: rect.height,
            },
            target,
            registry,
            role: "spatialDefault",
            fade: false,
            reducedMotion,
        });
        return () => animation.cancel();
    }, [viewApi.open, registry, reducedMotion]);
    const scope = useComponent(searchViewOverlayAnatomy, {
        selection: searchViewSelection(props),
        testId: props.testId as TestIdOverride<PartName<Anatomy>> | undefined,
        unstyled: props.unstyled as Unstyled<PartName<Anatomy>> | undefined,
    });
    const menuProps = props.menuProps ?? NO_MENU_PROPS;
    const grouped = useMemo(
        () => hasEntryGroups(matchedEntries),
        [matchedEntries],
    );
    const menu = useComponent(searchViewMenuAnatomy, {
        selection: {
            ...searchViewMenuSelection({ grouped }),
            tokens: menuProps.tokens,
        },
        testId:
            menuProps.testId ??
            (typeof props.testId === "string" ? props.testId : undefined),
        unstyled: menuProps.unstyled as Unstyled<PartName<MenuAnatomy>>,
        indication: props.indication,
    });
    const {
        as,
        menuProps: _menuProps,
        ...rest
    } = omitProps(props, SEARCH_VIEW_ROOT_PROPS);
    return (
        <context.Provider
            value={{
                scope,
                menu,
                view: viewApi,
                query,
                matchedEntries,
                matches,
                variant: props.variant as string | undefined,
                presence,
                sources,
                positioner,
                trigger: triggerRef,
                setSurface,
                label: searchViewLabel(props),
                disabled: props.disabled,
                setInput,
                submit,
            }}
        >
            {scope.render("root", {
                element: "div",
                as,
                machine: { style: SEARCH_VIEW_ROOT_STYLE },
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
function Trigger({
    unstyled,
    as,
    ...props
}: SearchViewTriggerProps): ReactNode {
    const {
        scope,
        view,
        query,
        label,
        disabled,
        trigger: ref,
    } = context.use("Trigger");
    return scope.render("trigger", {
        element: "button",
        as: as as ElementType | undefined,
        ref,
        machine: mergeWebProps(
            view.getTriggerProps(),
            normalizeReactProps({
                "aria-label": label,
                disabled,
                style: SEARCH_VIEW_TRIGGER_STYLE,
                onKeyDown: (event: KeyboardEvent) => {
                    if (view.open || !opensSearchView(event)) return;
                    event.preventDefault();
                    const carried = searchViewCarriedKey(event.key);
                    if (carried !== undefined)
                        query.setInputValue(
                            query.inputValue + carried,
                            "input-change",
                        );
                    view.setOpen(true);
                },
            }),
        ),
        unstyled,
        props,
    });
}

/** Places the view over the viewport (`fullScreen`) or over the search bar's place, stacked at
 *  its surface's layer; hidden once it's closed and its exit animation is over. The registry
 *  doesn't style it. */
function Positioner({ unstyled, ...props }: SearchViewPartProps): ReactNode {
    const { scope, view, variant, presence, positioner } =
        context.use("Positioner");
    return scope.render("positioner", {
        element: "div",
        ref: positioner,
        machine: mergeWebProps(
            view.getPositionerProps(),
            normalizeReactProps(
                searchViewPositionerLayout(variant, presence.present),
            ),
        ),
        unstyled,
        props,
    });
}

/** The view's surface, a modal dialog. It stays while its exit animation runs. */
function Surface({ unstyled, ...props }: SearchViewPartProps): ReactNode {
    const { scope, view, presence, setSurface } = context.use("Surface");
    const attachSurface = useCallback(
        (node: HTMLElement | null) => {
            setSurface(node);
            presence.ref(node);
        },
        [presence.ref, setSurface],
    );
    return scope.render("surface", {
        element: "div",
        ref: attachSurface,
        machine: presentProps(view.getContentProps(), presence.present),
        unstyled,
        props,
    });
}

/** The row at the top: the leading icon, the input, and the trailing icons. */
function Header({ unstyled, ...props }: SearchViewPartProps): ReactNode {
    const { scope } = context.use("Header");
    return scope.render("header", { element: "div", unstyled, props });
}

/** Before the input: an icon, or an icon button such as back (the ready-made's closes the
 *  view). */
function Leading({
    unstyled,
    mirror,
    ...props
}: SearchViewIconProps): ReactNode {
    const { scope } = context.use("Leading");
    return scope.render("leading", {
        element: "span",
        states: { mirrored: mirror },
        unstyled,
        props,
    });
}

/** The query: the combobox input, which takes focus as the view opens. The arrow keys move
 *  through the suggestions, Enter chooses the highlighted one or submits the query, and Escape
 *  closes the view. */
function Input({ unstyled, ...props }: SearchViewPartProps): ReactNode {
    const { scope, query, setInput, submit } = context.use("Input");
    return scope.render("input", {
        element: "input",
        machine: mergeWebProps(
            query.getInputProps(),
            normalizeReactProps({
                type: "search",
                onKeyDown: (event: { readonly key: string }) => {
                    if (
                        event.key === "Enter" &&
                        query.highlightedValue === null
                    )
                        submit();
                },
            }),
        ),
        ref: setInput,
        unstyled,
        props,
    });
}

/** After the input: icons or icon buttons, such as clear. */
function Trailing({
    unstyled,
    mirror,
    ...props
}: SearchViewIconProps): ReactNode {
    const { scope } = context.use("Trailing");
    return scope.render("trailing", {
        element: "span",
        states: { mirrored: mirror },
        unstyled,
        props,
    });
}

/** The line between the header and the content (none in the contained view). */
function Divider({ unstyled, ...props }: SearchViewPartProps): ReactNode {
    const { scope } = context.use("Divider");
    return scope.render("divider", {
        element: "div",
        machine: { role: "presentation" },
        unstyled,
        props,
    });
}

/** The suggestions: the combobox's listbox, or any content (results, recent searches). */
function Content({ unstyled, ...props }: SearchViewPartProps): ReactNode {
    const { scope, query } = context.use("Content");
    const ref = useCallback((element: HTMLElement | null) => {
        if (!element) return undefined;
        return markMenuGroupEdges(element);
    }, []);
    // SearchView renders no combobox `<label>`, so drop Zag's `aria-labelledby` (whose server
    // default points to a nonexistent label id and is removed after hydration).
    const { "aria-labelledby": _, ...contentProps } = query.getContentProps();
    return scope.render("content", {
        element: "div",
        ref,
        machine: contentProps,
        unstyled,
        props,
    });
}

/** A suggestion, drawn as a menu item; the highlighted one shows the hover state. */
function Item({ unstyled, item, ...props }: SearchViewItemProps): ReactNode {
    const { menu, query, sources } = context.use("Item");
    const source = sources.item(item.value, item.interactionSource);
    return (
        <itemContext.Provider value={{ item }}>
            {menu.render("item", {
                element: "div",
                interactionSource: source,
                machine: query.getItemProps({ item }),
                states: { hover: query.getItemState({ item }).highlighted },
                unstyled,
                props,
            })}
        </itemContext.Provider>
    );
}

/** A group of suggestions, labelled by the ItemGroupLabel with its `id` as `group`. */
function ItemGroup({
    unstyled,
    id,
    labelled = true,
    ...props
}: SearchViewItemGroupProps): ReactNode {
    const { menu, query } = context.use("ItemGroup");
    const groupProps = query.getItemGroupProps({ id }) as Record<
        string,
        unknown
    >;
    const machine = labelled
        ? groupProps
        : { ...groupProps, "aria-labelledby": undefined };
    return menu.render("itemGroup", {
        element: "div",
        machine,
        unstyled,
        props,
    });
}

/** A group's label. */
function ItemGroupLabel({
    unstyled,
    group,
    ...props
}: SearchViewItemGroupLabelProps): ReactNode {
    const { menu, query } = context.use("ItemGroupLabel");
    return menu.render("itemGroupLabel", {
        element: "div",
        machine: query.getItemGroupLabelProps({ htmlFor: group }),
        unstyled,
        props,
    });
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
    function ItemPart({
        unstyled,
        mirror,
        ...props
    }: SearchViewIconProps): ReactNode {
        const { menu } = context.use(name);
        return menu.render(part, {
            element: "span",
            states: { mirrored: mirror },
            unstyled,
            props,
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
/** Trailing text after a suggestion's label. */
const ItemTrailingText = itemPart("itemTrailingText", "ItemTrailingText");

/** A suggestion's label. */
function ItemLabel({ unstyled, ...props }: SearchViewPartProps): ReactNode {
    const { menu, query } = context.use("ItemLabel");
    const { item } = itemContext.use("ItemLabel");
    return menu.render("itemLabel", {
        element: "span",
        machine: query.getItemTextProps({ item }),
        unstyled,
        props,
    });
}

/** The ready-made search view's props: Root's, with `className`, `style`, and `slotProps` keyed
 *  by part, the search bar that opens it (a search bar showing the query unless given), the
 *  leading and trailing icons, and content in place of the suggestions. */
export interface SearchViewProps
    extends
        Omit<SearchViewRootProps, keyof SlotKeyedProps<Anatomy> | "children">,
        SlotKeyedProps<Anatomy>,
        SearchViewContentProps<ReactNode>,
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

// Inside Root, so it can read the query and the suggestions.
function ReadyMadeContent({
    own,
}: {
    readonly own: SearchViewProps;
}): ReactNode {
    const groupId = useId();
    const { view, query, matchedEntries, matches } = context.use("Root");
    const barScope = useComponent(searchBarAnatomy, {
        selection: { tokens: own.searchBarProps?.tokens },
    });
    const barSlots = useSlotProps(own.searchBarProps ?? {});
    const barRoot = barScope.part("root", { props: barSlots("root") });
    const slot = useSlotProps(own);
    const menuSlot = useSlotProps<
        MenuAnatomy,
        never,
        MenuScopeInstances<SearchViewItem<ReactNode>>
    >(own.menuProps ?? NO_MENU_PROPS);
    const each =
        menuSlot.each("item") ||
        menuSlot.each("itemLeading") ||
        menuSlot.each("itemContent") ||
        menuSlot.each("itemLabel") ||
        menuSlot.each("itemSupportingText") ||
        menuSlot.each("itemTrailing") ||
        menuSlot.each("itemTrailingText");
    let drawn = 0;
    const segments = segmentEntries(matchedEntries);
    const hasGroups = hasEntryGroups(matchedEntries);
    const renderItem = (
        item: SearchViewItem<ReactNode>,
        groupDisabled?: boolean,
    ) => {
        const effective =
            groupDisabled && !item.disabled
                ? { ...item, disabled: true }
                : item;
        // oxlint-disable-next-line react/immutability -- counts the suggestions drawn in this render, to index them in order
        const index = drawn++;
        const copy = each ? { index, item: effective } : undefined;
        return (
            <Item
                key={effective.value}
                item={effective}
                {...menuSlot("item", copy)}
            >
                {isPresent(effective.leading) ? (
                    <ItemLeading {...menuSlot("itemLeading", copy)}>
                        {effective.leading}
                    </ItemLeading>
                ) : null}
                <ItemContent {...menuSlot("itemContent", copy)}>
                    <ItemLabel {...menuSlot("itemLabel", copy)}>
                        {effective.label}
                    </ItemLabel>
                    {isPresent(effective.supportingText) ? (
                        <ItemSupportingText
                            {...menuSlot("itemSupportingText", copy)}
                        >
                            {effective.supportingText}
                        </ItemSupportingText>
                    ) : null}
                </ItemContent>
                {isPresent(effective.trailing) ? (
                    <ItemTrailing {...menuSlot("itemTrailing", copy)}>
                        {effective.trailing}
                    </ItemTrailing>
                ) : null}
                {isPresent(effective.trailingText) ? (
                    <ItemTrailingText {...menuSlot("itemTrailingText", copy)}>
                        {effective.trailingText}
                    </ItemTrailingText>
                ) : null}
            </Item>
        );
    };
    const triggerSlot = slot("trigger");
    const customTrigger =
        typeof own.trigger === "function" ||
        hasSlotAs(triggerSlot) ||
        isPresent(own.trigger);
    return (
        <>
            {typeof own.trigger === "function" ? (
                <Trigger {...triggerSlot} render={own.trigger} />
            ) : (
                <Trigger
                    style={
                        customTrigger
                            ? { maxWidth: "none" }
                            : searchViewBarSizing(barRoot.style)
                    }
                    {...triggerSlot}
                >
                    {customTrigger ? (
                        own.trigger
                    ) : (
                        <SearchBar
                            {...own.searchBarProps}
                            as="span"
                            inert
                            placeholder={own.placeholder}
                            disabled={own.disabled}
                            value={query.inputValue}
                            readOnly
                        />
                    )}
                </Trigger>
            )}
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
                <Positioner {...slot("positioner")}>
                    <Surface {...slot("surface")}>
                        <Header {...slot("header")}>
                            <Leading mirror {...slot("leading")}>
                                <IconButton
                                    {...own.backButtonProps}
                                    aria-label={own.backLabel ?? "Back"}
                                    icon={
                                        isPresent(own.leading) ? (
                                            own.leading
                                        ) : (
                                            <SearchViewBackIcon />
                                        )
                                    }
                                    onClick={() => view.setOpen(false)}
                                />
                            </Leading>
                            <Input {...slot("input")} />
                            {isPresent(own.trailing) ||
                            query.inputValue !== "" ? (
                                <Trailing {...slot("trailing")}>
                                    {isPresent(own.trailing) ? (
                                        own.trailing
                                    ) : (
                                        <IconButton
                                            {...own.clearButtonProps}
                                            aria-label={
                                                own.clearLabel ?? "Clear"
                                            }
                                            icon={<SearchViewClearIcon />}
                                            onClick={() => {
                                                query.setInputValue(
                                                    "",
                                                    "clear-trigger",
                                                );
                                                query.focus();
                                            }}
                                        />
                                    )}
                                </Trailing>
                            ) : null}
                        </Header>
                        <Divider {...slot("divider")} />
                        <Content {...slot("content")}>
                            {isPresent(own.children)
                                ? own.children
                                : matches.length === 0 && isPresent(own.empty)
                                  ? own.empty
                                  : segments.map((seg, segIndex) => {
                                        if (seg.kind === "separator") {
                                            return (
                                                <Separator
                                                    key={`sep-${segIndex}`}
                                                    inset="middle"
                                                />
                                            );
                                        }
                                        const options = seg.items.map((item) =>
                                            renderItem(item, seg.disabled),
                                        );
                                        if (!hasGroups && seg.anonymous) {
                                            return (
                                                <Fragment
                                                    key={`anon-${segIndex}`}
                                                >
                                                    {options}
                                                </Fragment>
                                            );
                                        }
                                        const id = `${groupId}-${seg.id || segIndex}`;
                                        const labelled =
                                            !seg.anonymous &&
                                            isPresent(seg.label);
                                        return (
                                            <ItemGroup
                                                key={id}
                                                {...menuSlot("itemGroup")}
                                                id={id}
                                                labelled={labelled}
                                            >
                                                {labelled ? (
                                                    <ItemGroupLabel
                                                        group={id}
                                                        {...menuSlot(
                                                            "itemGroupLabel",
                                                        )}
                                                    >
                                                        {seg.label}
                                                    </ItemGroupLabel>
                                                ) : null}
                                                {options}
                                            </ItemGroup>
                                        );
                                    })}
                        </Content>
                    </Surface>
                </Positioner>
            </Portal>
        </>
    );
}

/** The ready-made search view: the search bar that opens it, and the view with the back button,
 *  the query, the clear button while there's a query, the divider, and the suggestions. */
function ReadyMade(props: SearchViewProps): ReactNode {
    const {
        className: _className,
        style: _style,
        slotProps: _slotProps,
        children: _children,
        trigger: _trigger,
        leading: _leading,
        trailing: _trailing,
        empty: _empty,
        backLabel: _backLabel,
        clearLabel: _clearLabel,
        searchBarProps: _searchBarProps,
        backButtonProps: _backButtonProps,
        clearButtonProps: _clearButtonProps,
        portalled: _portalled,
        portalContainer: _portalContainer,
        ...rootProps
    } = props;
    const slot = useSlotProps(props);
    return (
        <Root {...rootProps} {...(slot("root") as object)}>
            <ReadyMadeContent own={props} />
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
