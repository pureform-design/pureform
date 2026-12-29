// The tabs: Root on Zag's tabs machine, an unstyled element around the tab list and the panels; the
// tab list and its tabs (each a button around its content: an icon, a label, and the active
// indicator), as the preset draws them; a panel per tab; and the ready-made Tabs over them. When
// the selected tab changes, its indicator slides in from the one selected before, and a scrollable
// list scrolls it into view.

import { tabsCompositeAnatomy } from "@pureform/anatomy";
import type { PartName } from "@pureform/anatomy";
import {
    isPresent,
    resolveItemBadge,
    TABS_CONTENT_PROPS,
    TABS_LIST_LABEL_PROPS,
    TABS_ROOT_PROPS,
    tabsDefaultValue,
    tabsHaveIcons,
    tabsHavePanels,
    tabsItemProps,
    tabsSelection,
} from "@pureform/binding-core";
import type {
    InteractionSourceProps,
    PageKey,
    PageTransitionProps,
    TabsContentProps,
    TabsInstances,
    TabsItem,
    TabsRootOwnProps,
    TabsTabInstance,
} from "@pureform/binding-core";
import {
    connectTabsWeb,
    endItemInteractions,
    revealInRow,
    slideIndicator,
    tabsMachineProps,
    tabsTriggerProps,
} from "@pureform/binding-web";
import type { TabsWebApi } from "@pureform/binding-web";
import { normalizeSolidProps, useMachine } from "@pureform/fsm-solid-web";
import * as tabs from "@pureform/machines/tabs";
import type { JSX, ValidComponent } from "@solidjs/web";
import {
    type Accessor,
    createEffect,
    createMemo,
    createUniqueId,
    For,
    merge,
    omit,
    onCleanup,
    Show,
    untrack,
} from "solid-js";

import { Badge } from "../badge";
import { useControllable } from "../controllable";
import { FadeThrough } from "../fade-through/fade-through";
import type { FadeThroughProps } from "../fade-through/fade-through";
import { HorizontalSharedAxis } from "../horizontal-shared-axis/horizontal-shared-axis";
import type { HorizontalSharedAxisProps } from "../horizontal-shared-axis/horizontal-shared-axis";
import { itemInteractionSources } from "../interaction";
import type { ItemInteractionSources } from "../interaction";
import { useTransitionPage } from "../page-transition";
import { createPartContext } from "../part-context";
import { createSlotProps, Present, useComponent } from "../parts";
import type { ComponentScope, SlotKeyedProps, SlotPropsOf } from "../parts";
import type { PartProps } from "../props";
import { useDirection } from "../provider";

type Anatomy = typeof tabsCompositeAnatomy;

/** What Root shares with its parts. */
interface TabsContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly api: Accessor<TabsWebApi>;
    readonly disabled: Accessor<boolean | undefined>;
    readonly sources: ItemInteractionSources;
    /** Each tab's indicator element, with its tab's value. */
    readonly indicators: Map<Element, Accessor<string>>;
}

/** What a tab shares with its parts. */
interface TabContextValue {
    readonly value: Accessor<string>;
}

const context = createPartContext<TabsContextValue>("Tabs");
const tabContext = createPartContext<TabContextValue>("Tabs", "Tab");

/** Root's props: the variants and tokens, the machine's props (`value`, `activationMode`, …),
 *  `testId` and `unstyled` for every part, `as`, and the element's own props. */
export interface TabsRootProps
    extends Omit<PartProps, keyof TabsRootOwnProps>, TabsRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ValidComponent | undefined;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export interface TabsPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** The icon's props: a part's, and `mirror` to flip it under `rtl`. */
export interface TabsIconProps extends TabsPartProps {
    readonly mirror?: boolean | undefined;
}

/** A tab's props: its value, `disabled`, and a part's. */
export interface TabsTabProps extends TabsPartProps, InteractionSourceProps {
    readonly value: string;
    readonly disabled?: boolean | undefined;
    /** The props of the tab's content, the element the tab wraps its children in. */
    readonly tabContentProps?: TabsPartProps | undefined;
    /** Whether the tab names its panel (`Tabs.Content` with its value) in `aria-controls`. Turn
     *  it off for tabs that switch something else. @default true */
    readonly controls?: boolean | undefined;
}

/** A panel's props: the value of the tab that shows it, and a part's. */
export interface TabsContentPartProps extends TabsPartProps {
    readonly value: string;
}

/** The tabs' root, a `<div>` around the tab list and the panels. The registry doesn't style it. */
function Root(props: TabsRootProps): JSX.Element {
    const id = createUniqueId();
    const dir = useDirection();
    const value = useControllable<"value", string | null>(
        "Tabs",
        "value",
        props,
    );
    const sources = itemInteractionSources();
    const service = useMachine(tabs.machine, () => ({
        id,
        ...sources.machineProps,
        dir: dir(),
        ...tabsMachineProps(props),
        ...value.machineProps(),
    }));
    const api = createMemo(() => connectTabsWeb(service, normalizeSolidProps));
    onCleanup(() => endItemInteractions(service));
    const scope = useComponent(tabsCompositeAnatomy, {
        selection: () => tabsSelection(props),
        testId: () => props.testId,
        unstyled: () => props.unstyled,
        indication: () => props.indication,
    });
    const indicators = new Map<Element, Accessor<string>>();
    const indicatorOf = (value: string) => {
        for (const [element, of] of indicators) {
            if (of() === value) return element;
        }
        return undefined;
    };
    // The value whose indicator shows: none until mounted, so the first selection doesn't slide.
    let shown: string | null | undefined;
    createEffect(
        () => api().value,
        (value) => {
            const previous = shown;
            shown = value;
            if (previous == null || value == null || previous === value) return;
            untrack(() => {
                slideIndicator(indicatorOf(previous), indicatorOf(value));
                // A scrollable list scrolls the newly selected tab into view.
                if (props.scrollable) {
                    revealInRow(indicatorOf(value)?.closest('[role="tab"]'));
                }
            });
        },
    );
    const rest = omit(props, "as", ...TABS_ROOT_PROPS);
    return (
        <context.Provider
            value={{
                scope,
                api,
                disabled: () => props.disabled,
                sources,
                indicators,
            }}
        >
            {scope.render("root", {
                element: "div",
                as: () => props.as,
                machine: () => api().getRootProps(),
                props: rest,
            })}
        </context.Provider>
    );
}

/** The tab list: the arrow keys move between its tabs, by direction. Name it with `aria-label`. */
function List(props: TabsPartProps): JSX.Element {
    const { scope, api } = context.use("List");
    const rest = omit(props, "unstyled");
    return scope.render("list", {
        element: "div",
        machine: () => api().getListProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** A tab's content, around its icon, label, and indicator: a primary tab's indicator spans it. */
function TabContent(props: TabsPartProps): JSX.Element {
    const { scope } = context.use("Tab");
    const rest = omit(props, "unstyled");
    return scope.render("tabContent", {
        element: "span",
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** A tab: a button, selected with a click or the arrow keys. Only the selected tab takes focus
 *  from Tab. Its children go in its content, which it renders. */
function Tab(props: TabsTabProps): JSX.Element {
    const { scope, api, disabled, sources } = context.use("Tab");
    const item = () => tabsItemProps(props, disabled());
    const source = sources.item(
        () => props.value,
        () => props.interactionSource,
    );
    const merged = merge(
        omit(
            props,
            "unstyled",
            "value",
            "disabled",
            "controls",
            "interactionSource",
            "tabContentProps",
            "children",
        ),
        {
            get children() {
                return (
                    <TabContent {...props.tabContentProps}>
                        {props.children}
                    </TabContent>
                );
            },
        },
    );
    return (
        <tabContext.Provider value={{ value: () => props.value }}>
            {scope.render("tab", {
                element: "button",
                interactionSource: source,
                machine: () =>
                    tabsTriggerProps(api().getTriggerProps(item()), {
                        controls: props.controls ?? true,
                    }),
                unstyled: () => props.unstyled,
                props: merged,
            })}
        </tabContext.Provider>
    );
}

/** A tab's icon, hidden from assistive technology. Turn on Root's `icon` with it. */
function renderIcon(props: TabsIconProps, optional: boolean): JSX.Element {
    const { scope } = context.use("Icon");
    tabContext.use("Icon");
    const rest = omit(props, "unstyled", "mirror");
    return scope.render("icon", {
        element: "span",
        machine: () => ({ "aria-hidden": "true" }),
        states: () => ({ mirrored: props.mirror }),
        unstyled: () => props.unstyled,
        props: rest,
        optional,
    });
}

function Icon(props: TabsIconProps): JSX.Element {
    return renderIcon(props, false);
}

function OptionalIcon(props: TabsIconProps): JSX.Element {
    return renderIcon(props, true);
}

/** A tab's label. */
function Label(props: TabsPartProps): JSX.Element {
    const { scope } = context.use("Label");
    tabContext.use("Label");
    const rest = omit(props, "unstyled");
    return scope.render("label", {
        element: "span",
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The line under a tab, which the CSS shows while it's selected, sliding in from the tab
 *  selected before. Empty. */
function Indicator(props: TabsPartProps): JSX.Element {
    const { scope, indicators } = context.use("Indicator");
    const { value } = tabContext.use("Indicator");
    let element: Element | undefined;
    onCleanup(() => {
        if (element) indicators.delete(element);
    });
    const rest = omit(props, "unstyled");
    return scope.render("indicator", {
        element: "span",
        ref: (el) => {
            element = el;
            indicators.set(el, value);
        },
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** A tab's panel, hidden while its tab isn't selected. The registry doesn't style it. */
function Content(props: TabsContentPartProps): JSX.Element {
    const { scope, api } = context.use("Content");
    // A panel leaving in a page transition stays drawn while it goes.
    const page = useTransitionPage();
    const rest = omit(props, "unstyled", "value");
    return scope.render("content", {
        element: "div",
        machine: () =>
            page() === "leaving"
                ? {
                      ...api().getContentProps({ value: props.value }),
                      hidden: false,
                  }
                : api().getContentProps({ value: props.value }),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The ready-made tabs' props: Root's, with `class`, `style`, `slotProps` and `unstyled` keyed by
 *  part (a tab's parts and its panel also by tab, `TabsTabInstance`), the tabs as data, and the
 *  tab list's name (`aria-label`, `aria-labelledby`). */
export interface TabsProps
    extends
        Omit<TabsRootProps, keyof SlotKeyedProps<Anatomy> | "children">,
        SlotKeyedProps<Anatomy, never, TabsInstances<JSX.Element>>,
        TabsContentProps<JSX.Element> {
    /** The fade through's own props, for `transition="fadeThrough"`. */
    readonly fadeThroughProps?:
        | Omit<FadeThroughProps, "value" | "children">
        | undefined;
    /** The shared axis's own props, for `transition="sharedAxis"`. */
    readonly horizontalSharedAxisProps?:
        | Omit<HorizontalSharedAxisProps, "index" | "scrim" | "children">
        | undefined;
}

type Slots = SlotPropsOf<PartName<Anatomy>, TabsInstances<JSX.Element>>;

const READY_MADE_PROPS = [
    "class",
    "style",
    "slotProps",
    "fadeThroughProps",
    "horizontalSharedAxisProps",
    ...TABS_CONTENT_PROPS,
    ...TABS_LIST_LABEL_PROPS,
] as const;

/** The ready-made tabs: the tab list with a tab per item, and a panel per item with `content`.
 *  Without a value, the first enabled tab starts selected. */
function ReadyMade(props: TabsProps): JSX.Element {
    // Read once per change: items written in place make their content (`content`, `icon`) each
    // time they're read.
    const items = createMemo(() => props.items ?? []);
    const defaultValue = untrack(() => tabsDefaultValue(props, items()));
    const slots = createSlotProps<Anatomy, never, TabsInstances<JSX.Element>>(
        props,
    );
    const own = omit(props, ...READY_MADE_PROPS) as TabsRootProps;
    const root = slots("root") as object;
    return (
        <Root
            {...own}
            defaultValue={defaultValue}
            icon={props.icon ?? tabsHaveIcons(items())}
            {...root}
        >
            <ReadyMadeTabs {...props} items={items} slotsOf={slots} />
        </Root>
    );
}

// The ready-made's list and panels, under Root, which knows the selected tab.
function ReadyMadeTabs(
    props: Omit<TabsProps, "items"> & {
        readonly items: Accessor<readonly TabsItem<JSX.Element>[]>;
        readonly slotsOf: Slots;
    },
): JSX.Element {
    const { api } = context.use("Tabs");
    // oxlint-disable-next-line solid/reactivity -- the parent's items accessor, passed once and never replaced
    const items = props.items;
    // oxlint-disable-next-line solid/reactivity -- the parent's slot props function, passed once and never replaced
    const slots = props.slotsOf;
    const panels = createMemo(() => tabsHavePanels(items()));
    const list = slots("list");
    const tabOf =
        (item: Accessor<TabsItem<JSX.Element>>) =>
        (): TabsTabInstance<JSX.Element> => ({
            index: items().indexOf(item()),
            item: item(),
            selected: item().value === api().value,
        });
    return (
        <>
            <List
                aria-label={props["aria-label"]}
                aria-labelledby={props["aria-labelledby"]}
                {...list}
            >
                <For
                    each={items()}
                    keyed={(item: TabsItem<JSX.Element>) => item.value}
                >
                    {(item) => {
                        // oxlint-disable-next-line solid/reactivity -- passes the row's accessor on, read where tracked
                        const tab = tabOf(item);
                        return (
                            <Tab
                                value={item().value}
                                disabled={item().disabled}
                                interactionSource={item().interactionSource}
                                aria-label={item()["aria-label"]}
                                controls={panels()}
                                tabContentProps={slots("tabContent", tab)}
                                {...slots("tab", tab)}
                            >
                                <OptionalIcon
                                    mirror={item().mirrorIcon}
                                    {...slots("icon", tab)}
                                >
                                    {item().icon}
                                </OptionalIcon>
                                <Present value={item().label}>
                                    {(label) => (
                                        <Label {...slots("label", tab)}>
                                            {label()}
                                        </Label>
                                    )}
                                </Present>
                                <Show
                                    when={resolveItemBadge(
                                        item().badge,
                                        isPresent(item().icon)
                                            ? "anchored"
                                            : "flow",
                                    )}
                                >
                                    {(b) => (
                                        <Badge
                                            size={b().size}
                                            placement={b().placement}
                                            label={b().label}
                                        >
                                            {b().content}
                                        </Badge>
                                    )}
                                </Show>
                                <Indicator {...slots("indicator", tab)} />
                            </Tab>
                        );
                    }}
                </For>
            </List>
            <Show
                when={
                    props.transition === "sharedAxis" ||
                    props.transition === "fadeThrough"
                }
                fallback={
                    <For
                        each={items()}
                        keyed={(item: TabsItem<JSX.Element>) => item.value}
                    >
                        {(item) => (
                            <Present value={item().content}>
                                {(content) => (
                                    <Content
                                        value={item().value}
                                        {...slots("content", tabOf(item))}
                                    >
                                        {content()}
                                    </Content>
                                )}
                            </Present>
                        )}
                    </For>
                }
            >
                <TransitionPanels
                    items={items}
                    transition={() => props.transition}
                    scrim={() => props.transitionScrim}
                    fadeThroughProps={props.fadeThroughProps}
                    sharedAxisProps={props.horizontalSharedAxisProps}
                    panel={(item) => slots("content", tabOf(item))}
                />
            </Show>
        </>
    );
}

// The selected tab's panel in a horizontal shared axis, which slides between the panels in the
// tabs' order, or a fade through.
function TransitionPanels(props: {
    readonly items: Accessor<readonly TabsItem<JSX.Element>[]>;
    readonly transition: Accessor<PageTransitionProps["transition"]>;
    readonly scrim: Accessor<boolean | undefined>;
    readonly fadeThroughProps: TabsProps["fadeThroughProps"];
    readonly sharedAxisProps: TabsProps["horizontalSharedAxisProps"];
    readonly panel: (item: Accessor<TabsItem<JSX.Element>>) => object;
}): JSX.Element {
    const { api } = context.use("Content");
    const index = createMemo(() =>
        props.items().findIndex((item) => item.value === api().value),
    );
    const panel = (at: PageKey) => {
        const item = untrack(() => props.items()[Number(at)]);
        return item ? (
            <Present value={item.content}>
                {(content) => (
                    <Content value={item.value} {...props.panel(() => item)}>
                        {content()}
                    </Content>
                )}
            </Present>
        ) : null;
    };
    return (
        <Show
            when={props.transition() === "fadeThrough"}
            fallback={
                <HorizontalSharedAxis
                    {...props.sharedAxisProps}
                    index={index()}
                    scrim={props.scrim()}
                >
                    {(at: number) => panel(at)}
                </HorizontalSharedAxis>
            }
        >
            <FadeThrough {...props.fadeThroughProps} value={index()}>
                {(at: PageKey) => panel(at)}
            </FadeThrough>
        </Show>
    );
}

/** Material's tabs. Use them ready-made, `<Tabs aria-label="Trips" items={[{ value: "flights",
 *  label: "Flights", content: … }, …]} />`, or compose their parts under `Tabs.Root`: `List`
 *  holding a `Tab` per tab, each with `Icon`, `Label`, and `Indicator` (which the tab wraps in its
 *  content), then a `Content` per panel. */
export const Tabs = Object.assign(ReadyMade, {
    Root,
    List,
    Tab,
    Icon,
    Label,
    Indicator,
    Content,
});
