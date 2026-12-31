// The tabs, and the navigation bar and rail: a row (or column) of destinations, each a pressable
// with its icon and label, one of them selected. Tabs wrap them in the tab's content and draw an
// indicator under the selected tab's (across the tab, for secondary tabs), which slides in from the
// tab selected before; a navigation destination fills its active indicator and its icon.

import {
    navigationBarAnatomy,
    navigationRailAnatomy,
    tabsAnatomy,
    tabsCompositeAnatomy,
} from "@pureform/anatomy";
import type { PartName, TestIdOverride } from "@pureform/anatomy";
import {
    filterEntries,
    flattenEntries,
    isEntryGroup,
    isEntrySeparator,
    isPresent,
    navigationSelection,
    resolveItemBadge,
    tabsHaveIcons,
    tabsSelection,
} from "@pureform/binding-core";
import type {
    ChangeDetails,
    IndicationProps,
    NavigationComponent,
    NavigationInstances,
    NavigationItem,
    NavigationItemInstance,
    NavigationModalProps,
    NavigationRailEntry,
    NavigationVariantProps,
    TabsItem,
    TabsVariantProps,
} from "@pureform/binding-core";
import type { Indication } from "@pureform/binding-core/indication";
import { useMachine } from "@pureform/fsm-react-native";
import * as dialog from "@pureform/machines/dialog";
import * as navigation from "@pureform/machines/navigation";
import * as tabs from "@pureform/machines/tabs";
import type { SlideMotion } from "@pureform/rn-adapter/animated";
import type { Selection } from "@pureform/styling";
import { Fragment, memo, useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import {
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    View,
} from "react-native";
import type { LayoutChangeEvent, ScrollViewInstance } from "react-native";

import { IconSlot, iconSlot } from "./icon-style";
import { ownText } from "./icon-style";
import { useSurfaceIndication } from "./indication";
import { useLayer } from "./layer";
import { dismissTopOverlay, useDismiss } from "./overlay";
import {
    testIdOf,
    unselectable,
    useStableCallback,
    useStableSelection,
    withEngine,
} from "./parts";
import { PortalHost } from "./portal-host";
import { useDirection, useEngine } from "./provider";
import { resolveText } from "./resolve-text";
import { Badge, Separator } from "./single-part";
import { Scrim } from "./single-part";
import {
    useNativeScrimSlots,
    useNativeSlotReader,
    withUnselectable,
} from "./slot-props";
import type { PartSlots } from "./slot-props";
import type { NativeSlotProps } from "./slot-props";
import { useComponentSlots } from "./styles";
import { omitSpring, useIndicatorSlides } from "./tab-indicator";
import type { IndicatorSlides } from "./tab-indicator";

type TabsPart = PartName<typeof tabsAnatomy>;
// The parts an instance addresses, as the web's: `root` around the list, then the `list` (the
// preset's `root` slot) and its tabs. A tab's panels are the app's, so there is no `content`.
type TabsInstancePart = Exclude<
    PartName<typeof tabsCompositeAnatomy>,
    "content"
>;
// The tabs read the preset's slot `root` for the list, which the instance calls `list`, and the
// instance's `root` is the wrapper around it, with no slot.
const TABS_KEYS = (part: string): string =>
    part === "root" ? "list" : part === "wrapper" ? "root" : part;
type NavigationPart =
    | PartName<typeof navigationBarAnatomy>
    | "header"
    | "sectionLabel";
type RailPart = PartName<typeof navigationRailAnatomy>;

const [TAB_INDICATION] = tabsAnatomy.indication!;

/** What each part renders as, for its keyed `style` and `slotProps`. */
export interface TabsHosts {
    readonly root: "View";
    readonly list: "View";
    readonly tab: "Pressable";
    readonly tabContent: "View";
    readonly icon: "View";
    readonly label: "Text";
    readonly indicator: "View";
}

export interface TabsProps
    extends
        Omit<TabsVariantProps, "icon">,
        IndicationProps,
        NativeSlotProps<TabsHosts> {
    readonly items: readonly TabsItem<ReactNode>[];
    /** Disables every tab. */
    readonly disabled?: boolean | undefined;
    /** The selected tab's value. Controlled when defined. */
    readonly value?: string | undefined;
    readonly defaultValue?: string | undefined;
    readonly onValueChange?:
        | ((details: ChangeDetails<"value", string>) => void)
        | undefined;
    readonly "aria-label"?: string | undefined;
    readonly testId?: TestIdOverride<TabsInstancePart> | undefined;
}

// A row gets only what it reads, each stable while the tabs render with the same props, so a row
// renders again when its item or selection changes, not with every render of the tabs.
interface TabProps {
    /** The tabs' per-part props. */
    readonly slot: PartSlots;
    readonly item: TabsItem<ReactNode>;
    readonly selection: Selection<"tabs">;
    readonly indication: Indication | undefined;
    readonly testId: TestIdOverride<TabsInstancePart> | undefined;
    /** Every tab is disabled. */
    readonly disabled: boolean;
    readonly selected: boolean;
    readonly onPick: (value: string) => void;
    /** The slide its indicator is drawn with, while it's the latest. */
    readonly slide: SlideMotion | undefined;
    readonly onLayout: IndicatorSlides["onLayout"];
}

const spanOf = (event: LayoutChangeEvent) => ({
    x: event.nativeEvent.layout.x,
    width: event.nativeEvent.layout.width,
});

function TabImpl(props: TabProps): ReactNode {
    const { item } = props;
    const disabled = item.disabled === true || props.disabled;
    const slid = useEngine().useSlide?.(props.slide);
    const indication = useSurfaceIndication(TAB_INDICATION!, {
        indication: props.indication,
        interactionSource: item.interactionSource,
        disabled,
    });
    const {
        styles: s,
        selected,
        views: v,
    } = useComponentSlots<TabsPart>(
        "tabs",
        indication.select(props.selection),
        indication.states({
            selected: props.selected,
            ...(disabled ? { disabled: true } : {}),
            ...(item.mirrorIcon ? { mirrored: true } : {}),
        }),
    );
    const id = (part: TabsPart) =>
        testIdOf(tabsCompositeAnatomy, part, props.testId);
    const slot = props.slot;
    return (
        <v.tab.Pressable
            {...slot.props("tab")}
            {...slot.with("tab", indication.handlers)}
            role="tab"
            aria-selected={props.selected}
            {...(item["aria-label"] === undefined
                ? {}
                : { "aria-label": item["aria-label"] })}
            disabled={disabled}
            onPress={slot.on("tab", "onPress", () => props.onPick(item.value))}
            onLayout={(event: LayoutChangeEvent) =>
                props.onLayout(item.value, "tab", spanOf(event))
            }
            // A sliding indicator crosses the tabs after its own: its tab draws over them.
            style={slot.style("tab", {
                ...s.tab,
                ...unselectable,
                ...(props.slide ? { zIndex: 1 } : {}),
            })}
            testID={id("tab")}
        >
            <v.tabContent.View
                {...slot.props("tabContent")}
                onLayout={(event: LayoutChangeEvent) =>
                    props.onLayout(item.value, "tabContent", spanOf(event))
                }
                style={slot.style("tabContent", s.tabContent)}
                testID={id("tabContent")}
            >
                {isPresent(item.icon) ? (
                    <v.icon.View
                        {...slot.props("icon")}
                        style={slot.style("icon", s.icon)}
                        testID={id("icon")}
                    >
                        <IconSlot
                            {...iconSlot(selected, "icon")}
                            motion={s.icon}
                        >
                            {item.icon}
                        </IconSlot>
                    </v.icon.View>
                ) : null}
                {isPresent(item.label) ? (
                    <v.label.Text
                        {...slot.props("label")}
                        selectable={false}
                        style={slot.style("label", s.label)}
                        testID={id("label")}
                    >
                        {item.label}
                    </v.label.Text>
                ) : null}
                {(() => {
                    const badge = resolveItemBadge(
                        item.badge,
                        isPresent(item.icon) ? "anchored" : "flow",
                    );
                    return badge ? (
                        <Badge
                            size={badge.size}
                            placement={badge.placement}
                            label={badge.label}
                        >
                            {badge.content}
                        </Badge>
                    ) : null;
                })()}
                <v.indicator.View
                    {...slot.props("indicator")}
                    pointerEvents="none"
                    onLayout={(event: LayoutChangeEvent) =>
                        props.onLayout(item.value, "indicator", spanOf(event))
                    }
                    style={slot.style(
                        "indicator",
                        slid ? { ...s.indicator, ...slid } : s.indicator,
                    )}
                    testID={id("indicator")}
                />
            </v.tabContent.View>
            {indication.layer(selected)}
        </v.tab.Pressable>
    );
}

const Tab = memo(withEngine(TabImpl, "Tab"));

function TabsImpl(props: TabsProps): ReactNode {
    const nativeSlots = useNativeSlotReader("tabs");
    const slot = nativeSlots(props, TABS_KEYS);
    const icon = tabsHaveIcons(props.items);
    const machineId = useId();
    const service = useMachine(tabs.machine, {
        id: machineId,
        value: props.value,
        defaultValue: props.defaultValue ?? props.items[0]?.value ?? "",
        onValueChange: (details) => {
            if (details.value !== null) {
                props.onValueChange?.({ value: details.value });
            }
        },
    });
    const api = tabs.createApi(service);
    const value = api.value ?? props.items[0]?.value ?? "";
    const selection = useStableSelection(tabsSelection({ ...props, icon }));
    const pick = useStableCallback((next: string) => {
        if (props.disabled) return;
        if (service.getStatus() === "NotStarted") {
            service.start();
        }
        api.setValue(next);
    });
    const {
        styles: s,
        views: v,
        selected,
    } = useComponentSlots<TabsPart>("tabs", selection);
    const engine = useEngine();
    const transform = selected.transitions.indicator?.find(
        (transition) => transition.property === "transform",
    );
    const slides = useIndicatorSlides(
        value,
        engine.slideSpring || !transform?.spring
            ? transform
            : omitSpring(transform),
    );
    // Scrollable tabs scroll in a horizontal view (the adapter drops `overflow: auto`), which
    // brings the selected tab into view, centered where it can be.
    const scroller = useRef<ScrollViewInstance>(null);
    const viewport = useRef(0);
    const spans = useRef(new Map<string, { x: number; width: number }>());
    const scrollable = props.scrollable === true;
    const reveal = useStableCallback((animated: boolean) => {
        const span = spans.current.get(value);
        if (!scrollable || !span) return;
        scroller.current?.scrollTo({
            x: Math.max(0, span.x - (viewport.current - span.width) / 2),
            animated,
        });
    });
    const onLayout: IndicatorSlides["onLayout"] = useStableCallback(
        (...args: Parameters<IndicatorSlides["onLayout"]>) => {
            const [key, part, span] = args;
            slides.onLayout(key, part, span);
            if (part !== "tab") return;
            spans.current.set(key, span);
            if (key === value) reveal(false);
        },
    );
    useEffect(() => reveal(true), [value, reveal]);
    const rtl = useDirection() === "rtl";
    // On the web, as the web's tabs: the arrow keys across (by direction) select the tab before
    // or after, going round, and Home and End the first and last; focus moves with it.
    const onKeyDown = (event: {
        readonly key: string;
        readonly currentTarget: HTMLElement;
        preventDefault(): void;
    }) => {
        if (props.disabled) return;
        const enabled = props.items.filter((item) => !item.disabled);
        const at = enabled.findIndex((item) => item.value === value);
        const forward = rtl ? "ArrowLeft" : "ArrowRight";
        const backward = rtl ? "ArrowRight" : "ArrowLeft";
        const next =
            event.key === forward
                ? enabled[(at + 1) % enabled.length]
                : event.key === backward
                  ? enabled[(at - 1 + enabled.length) % enabled.length]
                  : event.key === "Home"
                    ? enabled[0]
                    : event.key === "End"
                      ? enabled.at(-1)
                      : undefined;
        if (!next) return;
        event.preventDefault();
        pick(next.value);
        const tabs =
            event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]');
        tabs[props.items.indexOf(next)]?.focus();
    };
    const list = (
        <v.root.View
            {...slot.props("root")}
            {...(Platform.OS === "web" ? ({ onKeyDown } as object) : {})}
            role="tablist"
            {...(props["aria-label"] === undefined
                ? {}
                : { "aria-label": props["aria-label"] })}
            style={slot.style("root", s.root)}
            testID={testIdOf(tabsCompositeAnatomy, "list", props.testId)}
        >
            {props.items.map((item) => (
                <Tab
                    slot={slot}
                    key={item.value}
                    item={item}
                    selection={selection}
                    indication={props.indication}
                    testId={props.testId}
                    disabled={props.disabled === true}
                    selected={value === item.value}
                    onPick={pick}
                    slide={slides.motionOf(item.value)}
                    onLayout={scrollable ? onLayout : slides.onLayout}
                />
            ))}
        </v.root.View>
    );
    const body = scrollable ? (
        <ScrollView
            {...slot.props("root")}
            ref={scroller}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={scrollStyles.content}
            onLayout={(event: LayoutChangeEvent) => {
                viewport.current = event.nativeEvent.layout.width;
                reveal(false);
            }}
            testID={
                testIdOf(tabsCompositeAnatomy, "list", props.testId) + "-scroll"
            }
        >
            {list}
        </ScrollView>
    ) : (
        list
    );
    return (
        <View
            {...slot.props("wrapper")}
            style={slot.style("wrapper", undefined)}
            testID={testIdOf(tabsCompositeAnatomy, "root", props.testId)}
        >
            {body}
        </View>
    );
}

const scrollStyles = StyleSheet.create({
    content: { flexGrow: 1 },
});

/** Material's tabs: `<Tabs items={[{ value: "mail", label: "Mail" }]} defaultValue="mail" />`.
 *  Panels are the app's: render the one for the value. */
export const Tabs = withEngine(TabsImpl, "Tabs");

/** What each part of a navigation bar or rail renders as, for its keyed `style` and
 *  `slotProps`. */
export interface NavigationHosts {
    readonly root: "View";
    readonly header: "View";
    readonly item: "Pressable";
    readonly indicator: "View";
    readonly activeIndicator: "View";
    readonly icon: "View";
    readonly label: "Text";
    readonly sectionLabel: "Text";
}

export type NavigationProps<C extends NavigationComponent> =
    NavigationVariantProps<C> &
        (C extends "navigationRail"
            ? NavigationModalProps & {
                  /** The rail's header, above the destinations: a menu button and a FAB, say. */
                  readonly header?: ReactNode;
              }
            : unknown) &
        IndicationProps &
        NativeSlotProps<NavigationHosts, NavigationInstances<ReactNode>> & {
            readonly items: C extends "navigationRail"
                ? readonly NavigationRailEntry<ReactNode>[]
                : readonly NavigationItem<ReactNode>[];
            /** Disables every destination. */
            readonly disabled?: boolean | undefined;
            /** The current destination's value. Controlled when defined. */
            readonly value?: string | undefined;
            readonly defaultValue?: string | undefined;
            readonly onValueChange?:
                | ((details: ChangeDetails<"value", string>) => void)
                | undefined;
            readonly "aria-label"?: string | undefined;
            readonly testId?: TestIdOverride<NavigationPart> | undefined;
        };

const ANATOMIES = {
    navigationBar: navigationBarAnatomy,
    navigationRail: navigationRailAnatomy,
};

// A destination gets only what it reads, as a tab does.
interface DestinationProps {
    /** The bar's or rail's per-part props. */
    readonly slot: PartSlots;
    readonly name: NavigationComponent;
    readonly item: NavigationItem<ReactNode>;
    /** Its index among the items. */
    readonly index: number;
    readonly selection: Record<string, unknown>;
    readonly indication: Indication | undefined;
    readonly testId: TestIdOverride<NavigationPart> | undefined;
    /** Every destination is disabled. */
    readonly disabled: boolean;
    readonly badgePlacement: "anchored" | "flow";
    readonly selected: boolean;
    readonly onPick: (value: string) => void;
}

function DestinationImpl(props: DestinationProps): ReactNode {
    const { name, item } = props;
    const disabled = item.disabled === true || props.disabled;
    const indication = useSurfaceIndication(ANATOMIES[name].indication![0]!, {
        indication: props.indication,
        interactionSource: item.interactionSource,
        disabled,
    });
    const {
        styles: s,
        selected,
        views: v,
    } = useComponentSlots<NavigationPart>(
        name,
        indication.select(props.selection),
        indication.states({
            selected: props.selected,
            ...(disabled ? { disabled: true } : {}),
            ...(item.mirrorIcon ? { mirrored: true } : {}),
        }),
    );
    const id = (part: string) =>
        testIdOf(
            ANATOMIES[name] as typeof navigationBarAnatomy,
            part as PartName<typeof navigationBarAnatomy>,
            props.testId,
        );
    const slot = props.slot;
    const copy: NavigationItemInstance<ReactNode> | undefined =
        slot.each("item") ||
        slot.each("indicator") ||
        slot.each("activeIndicator") ||
        slot.each("icon") ||
        slot.each("label")
            ? { index: props.index, item, selected: props.selected }
            : undefined;
    return (
        <v.item.Pressable
            {...slot.props("item", copy)}
            {...slot.with("item", indication.handlers, copy)}
            // A button, as the web's destination without an `href`: React Native's have none.
            role="button"
            aria-current={props.selected ? "page" : undefined}
            disabled={disabled}
            onPress={slot.on(
                "item",
                "onPress",
                () => props.onPick(item.value),
                copy,
            )}
            style={slot.style("item", withUnselectable(s.item), copy)}
            testID={id("item")}
        >
            <v.indicator.View
                {...slot.props("indicator", copy)}
                style={slot.style("indicator", s.indicator, copy)}
                testID={id("indicator")}
            >
                <v.activeIndicator.View
                    {...slot.props("activeIndicator", copy)}
                    pointerEvents="none"
                    style={slot.style(
                        "activeIndicator",
                        s.activeIndicator,
                        copy,
                    )}
                    testID={id("activeIndicator")}
                />
                <v.icon.View
                    {...slot.props("icon", copy)}
                    style={slot.style("icon", s.icon, copy)}
                    testID={id("icon")}
                >
                    <IconSlot {...iconSlot(selected, "icon")} motion={s.icon}>
                        {item.icon}
                    </IconSlot>
                </v.icon.View>
                {(() => {
                    const badge = resolveItemBadge(
                        item.badge,
                        props.badgePlacement,
                    );
                    return badge && badge.placement === "anchored" ? (
                        <Badge
                            size={badge.size}
                            placement={badge.placement}
                            label={badge.label}
                        >
                            {badge.content}
                        </Badge>
                    ) : null;
                })()}
                {indication.layer(selected)}
            </v.indicator.View>
            <v.label.Text
                {...slot.props("label", copy)}
                selectable={false}
                style={slot.style("label", s.label, copy)}
                testID={id("label")}
            >
                {item.label}
            </v.label.Text>
            {(() => {
                const badge = resolveItemBadge(
                    item.badge,
                    props.badgePlacement,
                );
                return badge && badge.placement === "flow" ? (
                    <Badge
                        size={badge.size}
                        placement={badge.placement}
                        label={badge.label}
                    >
                        {badge.content}
                    </Badge>
                ) : null;
            })()}
        </v.item.Pressable>
    );
}

const Destination = memo(withEngine(DestinationImpl, "NavigationDestination"));

function NavigationImpl<C extends NavigationComponent>(
    props: NavigationProps<C> & { readonly name: C },
): ReactNode {
    const nativeSlots = useNativeSlotReader(props.name);
    const slot = nativeSlots(props);
    const entries = filterEntries(
        props.items as readonly NavigationRailEntry<ReactNode>[],
    );
    const flatItems = flattenEntries(entries);
    const indexByValue = new Map(flatItems.map((item, at) => [item.value, at]));
    const machineId = useId();
    const service = useMachine(navigation.machine, {
        id: machineId,
        value: props.value,
        defaultValue: props.defaultValue ?? flatItems[0]?.value ?? "",
        onValueChange: (details) => {
            if (details.value !== null) {
                props.onValueChange?.({ value: details.value });
            }
        },
    });
    const api = navigation.createApi(service);
    const value = api.value;
    const selection = useStableSelection(
        navigationSelection(
            props as unknown as NavigationProps<NavigationComponent>,
        ) as Record<string, unknown>,
    );
    const pick = useStableCallback((next: string) => {
        if (service.getStatus() === "NotStarted") {
            service.start();
        }
        api.clickItem(next);
    });
    const { styles: s, views: v } = useComponentSlots<NavigationPart>(
        props.name,
        selection,
    );
    const isRail = props.name === "navigationRail";
    const rail = props as {
        readonly expanded?: boolean | undefined;
        readonly modal?: boolean | undefined;
    };
    const badgePlacement: "anchored" | "flow" =
        isRail && (rail.expanded ?? rail.modal) ? "flow" : "anchored";
    const renderDestination = (
        item: NavigationItem<ReactNode>,
        groupDisabled?: boolean,
    ) => (
        <Destination
            slot={slot}
            key={item.value}
            name={props.name}
            item={item}
            index={indexByValue.get(item.value) ?? -1}
            selection={selection}
            indication={props.indication}
            testId={props.testId as TestIdOverride<NavigationPart>}
            disabled={props.disabled === true || groupDisabled === true}
            badgePlacement={badgePlacement}
            selected={value === item.value}
            onPick={pick}
        />
    );
    return (
        <v.root.View
            {...slot.props("root")}
            role="navigation"
            {...(props["aria-label"] === undefined
                ? {}
                : { "aria-label": props["aria-label"] })}
            style={slot.style("root", s.root)}
            testID={testIdOf(
                ANATOMIES[props.name] as typeof navigationBarAnatomy,
                "root",
                props.testId as TestIdOverride<NavigationPart>,
            )}
        >
            {isRail &&
            isPresent((props as { readonly header?: ReactNode }).header) ? (
                <v.header.View
                    {...slot.props("header")}
                    style={slot.style("header", s.header)}
                    testID={testIdOf(
                        navigationRailAnatomy,
                        "header",
                        props.testId as TestIdOverride<RailPart>,
                    )}
                >
                    {resolveText(
                        (props as { readonly header?: ReactNode }).header,
                        v.header,
                        ownText(s.header),
                    )}
                </v.header.View>
            ) : null}
            {entries.map((entry, index) => {
                if (isEntrySeparator(entry)) {
                    return isRail ? <Separator key={`sep-${index}`} /> : null;
                }
                if (isEntryGroup(entry)) {
                    return (
                        <Fragment key={entry.id ?? `group-${index}`}>
                            {isRail && isPresent(entry.label) ? (
                                <v.sectionLabel.Text
                                    {...slot.props("sectionLabel")}
                                    selectable={false}
                                    style={slot.style(
                                        "sectionLabel",
                                        s.sectionLabel,
                                    )}
                                    testID={testIdOf(
                                        navigationRailAnatomy,
                                        "sectionLabel",
                                        props.testId as TestIdOverride<RailPart>,
                                    )}
                                >
                                    {entry.label as ReactNode}
                                </v.sectionLabel.Text>
                            ) : null}
                            {entry.items.map((item) =>
                                renderDestination(item, entry.disabled),
                            )}
                        </Fragment>
                    );
                }
                return renderDestination(entry);
            })}
        </v.root.View>
    );
}

const Navigation = withEngine(NavigationImpl, "Navigation") as <
    C extends NavigationComponent,
>(
    props: NavigationProps<C> & { readonly name: C },
) => ReactNode;

export type NavigationBarProps = NavigationProps<"navigationBar">;
/** What a modal rail's own pieces render as: the scrim, and the dialog around the rail. */
export interface NavigationRailHosts extends NavigationHosts {
    readonly scrim: "View";
    readonly dialog: "View";
}

export type NavigationRailProps = Omit<
    NavigationProps<"navigationRail">,
    "style" | "slotProps" | "testId"
> &
    NativeSlotProps<NavigationRailHosts, NavigationInstances<ReactNode>> & {
        /** A prefix for every part's test id, or ids by part (a modal rail's `scrim` and
         *  `dialog` too). */
        readonly testId?:
            | TestIdOverride<NavigationPart | "scrim" | "dialog">
            | undefined;
    };

/** Material's navigation bar: `<NavigationBar items={destinations} defaultValue="mail" />`. */
export function NavigationBar(props: NavigationBarProps): ReactNode {
    return <Navigation {...props} name="navigationBar" />;
}

/** A modal rail: the scrim, and the rail over it along the start edge, while `open`. A press on
 *  the scrim, Escape, or the back button closes it. */
function ModalRail(props: NavigationRailProps): ReactNode {
    const nativeSlots = useNativeSlotReader("navigationRail");
    const scrimSlots = useNativeScrimSlots("navigationRail", "scrim");
    const {
        open: _open,
        defaultOpen,
        onOpenChange,
        closeOnEscape = true,
        closeOnInteractOutside = true,
        ...rail
    } = props;
    const machineId = useId();
    const service = useMachine(dialog.machine, {
        id: machineId,
        open: props.open,
        defaultOpen: defaultOpen ?? false,
        closeOnEscape,
        closeOnInteractOutside,
        onOpenChange,
    });
    const api = dialog.createApi(service);
    const open = api.open;
    const setOpen = useStableCallback((next: boolean) => {
        api.setOpen(next);
    });
    const layer = useLayer("dialog");
    const slot = nativeSlots(props);
    const scrimSlot = scrimSlots(props);
    const testId = props.testId;
    const modalId = (part: "scrim" | "dialog") =>
        typeof testId === "string" ? `${testId}-${part}` : testId?.[part];
    const scrimId = modalId("scrim");
    const close = useStableCallback(() => {
        if (open) setOpen(false);
    });
    useDismiss(open, () => {
        if (closeOnEscape) close();
    });
    return (
        <Modal
            transparent
            visible={open}
            animationType="none"
            statusBarTranslucent
            navigationBarTranslucent
            onRequestClose={() => {
                dismissTopOverlay();
            }}
        >
            <PortalHost>
                <View style={StyleSheet.absoluteFill}>
                    <Scrim
                        open={open}
                        testId={
                            scrimId === undefined
                                ? undefined
                                : { root: scrimId }
                        }
                        slot={scrimSlot}
                    />
                    <Pressable
                        accessible={false}
                        focusable={false}
                        style={StyleSheet.absoluteFill}
                        {...(closeOnInteractOutside ? { onPress: close } : {})}
                    />
                    <View
                        {...slot.props("dialog")}
                        pointerEvents="box-none"
                        aria-modal
                        role="dialog"
                        style={slot.style("dialog", [
                            modalStyles.positioner,
                            { zIndex: layer },
                        ])}
                        testID={modalId("dialog")}
                    >
                        <Navigation
                            {...(rail as NavigationProps<"navigationRail">)}
                            name="navigationRail"
                        />
                    </View>
                </View>
            </PortalHost>
        </Modal>
    );
}

const modalStyles = StyleSheet.create({
    positioner: {
        position: "absolute",
        top: 0,
        bottom: 0,
        start: 0,
        flexDirection: "row",
    },
});

/** Material's navigation rail, the bar's form along a side. `expanded` puts each label beside
 *  its icon; `modal` draws it over the page on a scrim while `open`. */
export function NavigationRail(props: NavigationRailProps): ReactNode {
    if (props.modal) return <ModalRail {...props} />;
    return <Navigation {...props} name="navigationRail" />;
}
