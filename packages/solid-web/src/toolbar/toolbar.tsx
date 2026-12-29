// The toolbar: Root, a bar (`toolbarAnatomy`) whose arrow keys move focus among its elements;
// and the ready-made Toolbar over it, an icon button or button per element, which with
// `overflow` moves those that don't fit into the menu component behind an overflow button.

import { toolbarAnatomy } from "@pureform/anatomy";
import type {
    buttonAnatomy,
    iconButtonAnatomy,
    menuOverlayAnatomy,
} from "@pureform/anatomy";
import {
    isPresent,
    isUnstyled,
    menuGrouped,
    TOOLBAR_CONTENT_PROPS,
    TOOLBAR_OVERFLOW_LABEL,
    TOOLBAR_ROOT_PROPS,
    toolbarEntriesSplit,
    toolbarMenuPositioning,
    toolbarMenuSelect,
    toolbarOverflowTestId,
    toolbarRootProps,
    toolbarSelection,
} from "@pureform/binding-core";
import type {
    CollectionEntry,
    MenuItem,
    MenuScopeInstances,
    ToolbarContentProps,
    ToolbarItem,
    ToolbarPart,
    ToolbarRootOwnProps,
    Unstyled,
} from "@pureform/binding-core";
import {
    overDefaults,
    unstyledToolbarProvidedTokens,
} from "@pureform/binding-web";
import { moveToolbarFocus, watchOverflow } from "@pureform/binding-web";
import type { JSX, ValidComponent } from "@solidjs/web";
import {
    createEffect,
    createMemo,
    createSignal,
    For,
    merge,
    omit,
    Show,
} from "solid-js";

import { Button } from "../button";
import { MoreIcon } from "../glyphs";
import { IconButton } from "../icon-button";
import type { IconButtonProps } from "../icon-button";
import { useIcon } from "../icons";
import { Menu } from "../menu";
import { MENU_TRIGGER_ATTRIBUTES } from "../menu/menu";
import {
    asRoot,
    createIconSlot,
    createSlotProps,
    Present,
    useComponent,
} from "../parts";
import type { InnerPropsOf, MenuScopeProps, SlotKeyedProps } from "../parts";
import { mergeStyles } from "../props";
import type { PartProps } from "../props";
import { ProvidedTokens } from "../provided-tokens";
import { useDirection, usePureform } from "../provider";
import { Separator } from "../separator";

function ToolbarOverflowIcon(): JSX.Element {
    const icon = useIcon("toolbar", "overflow", {
        semantic: "more",
        fallback: () => <MoreIcon />,
    });
    return <>{icon()}</>;
}

/** Root's props: the variants and tokens, `overflow`, `testId`, `as`, and the element's own
 *  props. Name the toolbar with `aria-label` or `aria-labelledby`. */
export interface ToolbarRootProps
    extends Omit<PartProps, keyof ToolbarRootOwnProps>, ToolbarRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ValidComponent | undefined;
    /** Opts the root out of the registry's styles. An unstyled `vibrant` toolbar still gives its
     *  icon buttons the accent that follows its content color. */
    readonly unstyled?: Unstyled<ToolbarPart> | undefined;
}

const HIDDEN: JSX.CSSProperties = { display: "none" };

/** The toolbar's root, a `<div role="toolbar">`. The arrow keys along its orientation, Home
 *  and End move focus among its elements. */
function Root(props: ToolbarRootProps): JSX.Element {
    const dir = useDirection();
    const state = usePureform();
    const scope = useComponent(toolbarAnatomy, {
        selection: () => toolbarSelection(props),
        testId: () => props.testId,
        unstyled: () => props.unstyled,
    });
    const provided = () =>
        isUnstyled(props.unstyled, "root")
            ? unstyledToolbarProvidedTokens(props, state().defaults)
            : undefined;
    const merged = merge(omit(props, "as", "unstyled", ...TOOLBAR_ROOT_PROPS), {
        get children() {
            return (
                <ProvidedTokens tokens={provided()}>
                    {props.children}
                </ProvidedTokens>
            );
        },
    });
    return scope.render("root", {
        element: "div",
        as: () => props.as,
        machine: () => ({
            ...toolbarRootProps(props),
            onKeyDown: (event: KeyboardEvent) => {
                const moved = moveToolbarFocus(
                    event.currentTarget as HTMLElement,
                    event.key,
                    props.orientation,
                    dir(),
                );
                if (moved) event.preventDefault();
            },
        }),
        props: merged,
    });
}

type Keyed = Pick<
    SlotKeyedProps<typeof toolbarAnatomy>,
    "class" | "style" | "slotProps"
>;
type ButtonDefaults = InnerPropsOf<typeof buttonAnatomy>;
type IconButtonDefaults = InnerPropsOf<typeof iconButtonAnatomy>;

/** One action of the ready-made toolbar, as data, with its own customizing props over the defaults
 *  for its kind (`iconButtonProps` with an icon, `buttonProps` without). */
export type ToolbarAction = ToolbarItem<JSX.Element> &
    Omit<ButtonDefaults & IconButtonDefaults, "testId">;

/** One entry in the ready-made toolbar's `items`: an action, a group of actions, or a separator. */
export type ToolbarEntry = CollectionEntry<ToolbarAction, JSX.Element>;

/** The ready-made toolbar's props: Root's, with `class`, `style` and `slotProps` keyed by the
 *  toolbar's own part (`root`), the elements as data, and the defaults of the buttons it draws:
 *  `iconButtonProps` for elements with an icon, `buttonProps` for text ones. */
export interface ToolbarProps
    extends
        Omit<ToolbarRootProps, keyof Keyed | "children">,
        Keyed,
        Omit<ToolbarContentProps<JSX.Element>, "items"> {
    /** The elements, in order: each its data and its own `class`, `style`, `slotProps`,
     *  `unstyled` and `tokens`, over the defaults for its kind. */
    readonly items?: readonly ToolbarEntry[] | undefined;
    /** Every text button's `class`, `style`, `slotProps`, `unstyled`, `testId` and `tokens`,
     *  keyed by the button's parts. An element's own `testId` wins. */
    readonly buttonProps?: ButtonDefaults | undefined;
    /** The same for every icon button, keyed by the icon button's parts. */
    readonly iconButtonProps?: IconButtonDefaults | undefined;
    /** The overflow menu's own props, keyed by the menu's parts; its `trigger` is the overflow
     *  button. */
    readonly menuProps?: MenuInnerProps | undefined;
}

/** The overflow menu's own props, keyed by the menu's parts (an entry's also by entry). */
type MenuInnerProps = MenuScopeProps<
    typeof menuOverlayAnatomy,
    MenuItem<JSX.Element>
>;

const READY_MADE_PROPS = [
    "class",
    "style",
    "slotProps",
    "buttonProps",
    "iconButtonProps",
    "menuProps",
    ...TOOLBAR_CONTENT_PROPS,
] as const;

const ITEM = "data-pf-toolbar-item";
const OVERFLOW = "data-pf-toolbar-overflow";

// One element in the row: an icon button named by its label, or a text button.
function Element(props: {
    readonly item: ToolbarAction;
    readonly hidden: boolean;
    readonly buttonProps: ButtonDefaults | undefined;
    readonly iconButtonProps: IconButtonDefaults | undefined;
}): JSX.Element {
    const own = () => ({
        [ITEM]: "",
        disabled: props.item.disabled,
        onClick: props.item.onClick,
        testId: props.item.testId,
        interactionSource: props.item.interactionSource,
        class: props.item.class,
        slotProps: props.item.slotProps,
        unstyled: props.item.unstyled,
        tokens: props.item.tokens,
        // The ready-made buttons take their style by part; the hidden overflow keeps the item's own.
        style: props.hidden
            ? {
                  ...(props.item.style as object),
                  root: mergeStyles([
                      (props.item.style as { root?: unknown } | undefined)
                          ?.root as never,
                      HIDDEN,
                  ]),
              }
            : props.item.style,
        ...(props.item.selected === undefined
            ? {}
            : {
                  selected: props.item.selected,
                  onSelectedChange: props.item.onSelectedChange,
              }),
    });
    const shared = (defaults: object | undefined) =>
        overDefaults(defaults as ReturnType<typeof own> | undefined, own());
    const icon = createIconSlot(() => props.item.icon);
    const iconButtonProps = () => {
        const merged = shared(
            props.iconButtonProps,
        ) as Partial<IconButtonProps>;
        const iconSlot = merged.slotProps?.icon;
        return {
            ...merged,
            slotProps: {
                ...merged.slotProps,
                icon: {
                    ...iconSlot,
                    ref: icon.ref(iconSlot),
                },
            },
        };
    };
    return (
        <Show
            when={isPresent(icon.content())}
            fallback={
                <Button
                    {...(shared(props.buttonProps) as object)}
                    variant="text"
                    label={props.item.label}
                />
            }
        >
            <IconButton
                {...(iconButtonProps() as object)}
                aria-label={props.item.label}
                icon={icon.content()}
            />
        </Show>
    );
}

// The overflow button the menu's trigger renders: an icon button keeping its own part.
function OverflowButton(props: IconButtonProps): JSX.Element {
    const own = omit(
        props as IconButtonProps & Record<string, unknown>,
        ...MENU_TRIGGER_ATTRIBUTES,
    );
    return <IconButton {...(own as IconButtonProps)} />;
}

/** The ready-made toolbar: an icon button per element with an icon, a text button per element
 *  without, and with `overflow`, the overflow button opening a menu of those that don't fit. */
function ReadyMade(props: ToolbarProps): JSX.Element {
    const rootSlot = createSlotProps(
        props as Keyed as SlotKeyedProps<typeof toolbarAnatomy>,
    )("root");
    const menuSlots = createSlotProps<
        typeof menuOverlayAnatomy,
        never,
        MenuScopeInstances<MenuItem<JSX.Element>>
    >({
        get class() {
            return props.menuProps?.class;
        },
        get style() {
            return props.menuProps?.style;
        },
        get slotProps() {
            return props.menuProps?.slotProps;
        },
    } as SlotKeyedProps<
        typeof menuOverlayAnatomy,
        never,
        MenuScopeInstances<MenuItem<JSX.Element>>
    >);
    const menuRoot = menuSlots("root");
    const entries = () => props.items ?? [];
    const totalCount = createMemo(
        () =>
            toolbarEntriesSplit(entries(), Number.POSITIVE_INFINITY).flatItems
                .length,
    );
    const [root, setRoot] = createSignal<HTMLElement | undefined>(undefined, {
        ownedWrite: true,
    });
    // How many elements stay in the row; all of them, with the overflow button, until measured.
    const [count, setCount] = createSignal<number>();
    createEffect(
        () =>
            [
                root(),
                !!props.overflow,
                props.orientation === "vertical",
                entries(),
            ] as const,
        ([element, overflow, vertical]) => {
            if (!element || !overflow) return;
            const watcher = watchOverflow({
                root: element,
                elements: () => [
                    ...element.querySelectorAll<HTMLElement>(
                        `:scope > [${ITEM}]`,
                    ),
                ],
                trigger: () =>
                    element.querySelector<HTMLElement>(
                        `:scope > [${OVERFLOW}]`,
                    ),
                vertical: () => vertical,
                onCount: setCount,
            });
            return () => watcher.stop();
        },
    );
    const shown = () => count() ?? totalCount();
    const split = createMemo(() =>
        toolbarEntriesSplit<JSX.Element>(entries(), shown()),
    );
    const allItems = createMemo(
        () =>
            toolbarEntriesSplit<JSX.Element>(
                entries(),
                Number.POSITIVE_INFINITY,
            ).flatItems,
    );
    const visibleSepIndices = createMemo(() => {
        // Track which flat item indices have a visible separator immediately before them.
        const before = new Set<number>();
        const vis = split().visible;
        for (let i = 0; i < vis.length; i += 1) {
            const tok = vis[i]!;
            const next = vis[i + 1];
            if (tok.kind === "separator" && next?.kind === "item") {
                before.add(next.index);
            }
        }
        return before;
    });
    const overflowing = () =>
        !!props.overflow && (count() === undefined || shown() < totalCount());
    const separatorProps = () =>
        ({
            orientation:
                props.orientation === "vertical" ? "horizontal" : "vertical",
        }) as const;
    const own = omit(props, ...READY_MADE_PROPS) as ToolbarRootProps;
    return (
        <Root {...own} {...(rootSlot as object)} ref={setRoot}>
            <For each={allItems()} keyed={(item) => item.value}>
                {(item, index) => (
                    <>
                        <Show when={visibleSepIndices().has(index())}>
                            <Separator {...separatorProps()} />
                        </Show>
                        <Element
                            item={item() as ToolbarAction}
                            buttonProps={props.buttonProps}
                            iconButtonProps={props.iconButtonProps}
                            hidden={!!props.overflow && index() >= shown()}
                        />
                    </>
                )}
            </For>
            <Show when={props.overflow}>
                <Menu.Root
                    testId={props.menuProps?.testId}
                    unstyled={props.menuProps?.unstyled}
                    tokens={props.menuProps?.tokens}
                    grouped={menuGrouped(split().overflow)}
                    {...(menuRoot as object)}
                    {...{ [OVERFLOW]: "" }}
                    style={
                        overflowing()
                            ? menuRoot.style
                            : mergeStyles([menuRoot.style, HIDDEN])
                    }
                    positioning={toolbarMenuPositioning(props.orientation)}
                    onSelect={(details) =>
                        toolbarMenuSelect(entries(), details.value)
                    }
                >
                    <Menu.Trigger
                        as={OverflowButton}
                        aria-label={
                            props.overflowLabel ?? TOOLBAR_OVERFLOW_LABEL
                        }
                        icon={
                            <Present
                                value={props.overflowIcon}
                                fallback={<ToolbarOverflowIcon />}
                            />
                        }
                        testId={toolbarOverflowTestId(props.testId)}
                        {...asRoot(menuSlots("trigger"))}
                    />
                    <Menu.Positioner {...menuSlots("positioner")}>
                        <Menu.Content {...menuSlots("content")}>
                            <Menu.Items
                                items={split().overflow}
                                slot={menuSlots}
                                grouped={menuGrouped(split().overflow)}
                            />
                        </Menu.Content>
                    </Menu.Positioner>
                </Menu.Root>
            </Show>
        </Root>
    );
}

/** M3 Expressive's docked and floating toolbars. Use it ready-made, `<Toolbar aria-label="Edit"
 *  overflow items={[{ value: "bold", label: "Bold", icon: <BoldIcon /> }, …]} />`, or put
 *  buttons and icon buttons in `Toolbar.Root` yourself (no overflow then). */
export const Toolbar = Object.assign(ReadyMade, { Root });
