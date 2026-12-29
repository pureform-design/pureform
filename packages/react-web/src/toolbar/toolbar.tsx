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
import type {
    CSSProperties,
    ElementType,
    KeyboardEvent,
    ReactNode,
} from "react";
import { Fragment, useLayoutEffect, useRef, useState } from "react";

import { Button } from "../button";
import { MoreIcon } from "../glyphs";
import { IconButton } from "../icon-button";
import type { IconButtonProps } from "../icon-button";
import { useIcon } from "../icons";
import { Menu } from "../menu";
import { asRoot, useComponent, useSlotProps } from "../parts";
import type { InnerPropsOf, MenuScopeProps, SlotKeyedProps } from "../parts";
import { omitProps } from "../props";
import type { PartProps } from "../props";
import { ProvidedTokens } from "../provided-tokens";
import { useComponentState, useDirection } from "../provider";
import { Separator } from "../separator";

/** Root's props: the variants and tokens, `overflow`, `testId`, `as`, and the element's own
 *  props. Name the toolbar with `aria-label` or `aria-labelledby`. */
export interface ToolbarRootProps
    extends Omit<PartProps, keyof ToolbarRootOwnProps>, ToolbarRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ElementType | undefined;
    /** Opts the root out of the registry's styles. An unstyled `vibrant` toolbar still gives its
     *  icon buttons the accent that follows its content color. */
    readonly unstyled?: Unstyled<ToolbarPart> | undefined;
}

const HIDDEN: CSSProperties = { display: "none" };

/** The toolbar's root, a `<div role="toolbar">`. The arrow keys along its orientation, Home
 *  and End move focus among its elements. */
function Root(props: ToolbarRootProps): ReactNode {
    const dir = useDirection();
    const { defaults } = useComponentState();
    const scope = useComponent(toolbarAnatomy, {
        selection: toolbarSelection(props),
        testId: props.testId,
        unstyled: props.unstyled,
    });
    const {
        as,
        unstyled: _unstyled,
        ...rest
    } = omitProps(props, TOOLBAR_ROOT_PROPS);
    const provided = isUnstyled(props.unstyled, "root")
        ? unstyledToolbarProvidedTokens(props, defaults)
        : undefined;
    return scope.render("root", {
        element: "div",
        as,
        machine: {
            ...toolbarRootProps(props),
            onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
                const moved = moveToolbarFocus(
                    event.currentTarget,
                    event.key,
                    props.orientation,
                    dir,
                );
                if (moved) event.preventDefault();
            },
        },
        props: provided
            ? {
                  ...rest,
                  children: (
                      <ProvidedTokens tokens={provided}>
                          {rest.children}
                      </ProvidedTokens>
                  ),
              }
            : rest,
    });
}

type Keyed = SlotKeyedProps<typeof toolbarAnatomy>;
type ButtonDefaults = InnerPropsOf<typeof buttonAnatomy>;
type IconButtonDefaults = InnerPropsOf<typeof iconButtonAnatomy>;
/** The overflow menu's own props, keyed by the menu's parts (an entry's also by entry). */
type MenuInnerProps = MenuScopeProps<
    typeof menuOverlayAnatomy,
    MenuItem<ReactNode>
>;

const NO_MENU_PROPS: MenuInnerProps = {};

/** One action of the ready-made toolbar, as data, with its own customizing props over the defaults
 *  for its kind (`iconButtonProps` with an icon, `buttonProps` without). */
export type ToolbarAction = ToolbarItem<ReactNode> &
    Omit<ButtonDefaults & IconButtonDefaults, "testId">;

/** One entry in the ready-made toolbar's `items`: an action, a group of actions, or a separator. */
export type ToolbarEntry = CollectionEntry<ToolbarAction, ReactNode>;

/** The ready-made toolbar's props: Root's, with `className`, `style` and `slotProps` keyed by the
 *  toolbar's own part (`root`), the elements as data, and the defaults of the buttons it draws:
 *  `iconButtonProps` for elements with an icon, `buttonProps` for text ones. */
export interface ToolbarProps
    extends
        Omit<ToolbarRootProps, keyof Keyed | "children">,
        Keyed,
        Omit<ToolbarContentProps<ReactNode>, "items"> {
    /** The elements, in order: each its data and its own `className`, `style`, `slotProps`,
     *  `unstyled` and `tokens`, over the defaults for its kind. */
    readonly items?: readonly ToolbarEntry[] | undefined;
    /** Every text button's `className`, `style`, `slotProps`, `unstyled`, `testId` and `tokens`,
     *  keyed by the button's parts. An element's own `testId` wins. */
    readonly buttonProps?: ButtonDefaults | undefined;
    /** The same for every icon button, keyed by the icon button's parts. */
    readonly iconButtonProps?: IconButtonDefaults | undefined;
    /** The overflow menu's own props, keyed by the menu's parts; its `trigger` is the overflow
     *  button. */
    readonly menuProps?: MenuInnerProps | undefined;
}

const ITEM = "data-pf-toolbar-item";
const OVERFLOW = "data-pf-toolbar-overflow";

// One element in the row: an icon button named by its label, or a text button.
function Element({
    item,
    hidden,
    buttonProps,
    iconButtonProps,
}: {
    readonly item: ToolbarAction;
    readonly hidden: boolean;
    readonly buttonProps: ButtonDefaults | undefined;
    readonly iconButtonProps: IconButtonDefaults | undefined;
}): ReactNode {
    const icon = isPresent(item.icon);
    const shared = {
        [ITEM]: "",
        disabled: item.disabled,
        onClick: item.onClick,
        testId: item.testId,
        interactionSource: item.interactionSource,
        className: item.className,
        slotProps: item.slotProps,
        unstyled: item.unstyled,
        tokens: item.tokens,
        // The ready-made buttons take their style by part; the hidden overflow keeps the item's own.
        style: hidden
            ? { ...item.style, root: { ...item.style?.root, ...HIDDEN } }
            : item.style,
        ...(item.selected === undefined
            ? {}
            : {
                  selected: item.selected,
                  onSelectedChange: item.onSelectedChange,
              }),
    };
    const own = overDefaults(
        (icon ? iconButtonProps : buttonProps) as typeof shared | undefined,
        shared,
    );
    return icon ? (
        <IconButton
            {...(own as object)}
            aria-label={item.label}
            icon={item.icon}
        />
    ) : (
        <Button {...(own as object)} variant="text" label={item.label} />
    );
}

function ToolbarOverflowIcon(): ReactNode {
    return useIcon("toolbar", "overflow", {
        semantic: "more",
        fallback: <MoreIcon />,
    });
}

// The overflow button the menu's trigger renders: an icon button keeping its own part.
function OverflowButton({
    "data-scope": _scope,
    "data-pf-part": _part,
    "data-testid": _testId,
    ...props
}: IconButtonProps & Record<string, unknown>): ReactNode {
    return <IconButton {...(props as IconButtonProps)} />;
}

/** The ready-made toolbar: an icon button per element with an icon, a text button per element
 *  without, and with `overflow`, the overflow button opening a menu of those that don't fit. */
function ReadyMade(props: ToolbarProps): ReactNode {
    const {
        items = [],
        overflowLabel,
        overflowIcon,
        className: _className,
        style: _style,
        slotProps: _slotProps,
        buttonProps,
        iconButtonProps,
        menuProps = NO_MENU_PROPS,
        ...rootProps
    } = props;
    const slot = useSlotProps(props);
    const menuSlot = useSlotProps<
        typeof menuOverlayAnatomy,
        never,
        MenuScopeInstances<MenuItem<ReactNode>>
    >(menuProps);
    const menuRoot = menuSlot("root");
    const root = useRef<HTMLElement>(null);
    // How many elements stay in the row; all of them, with the overflow button, until measured.
    const [count, setCount] = useState<number>();
    const overflow = !!props.overflow;
    const vertical = props.orientation === "vertical";
    useLayoutEffect(() => {
        const element = root.current;
        if (!element || !overflow) return;
        const watcher = watchOverflow({
            root: element,
            elements: () => [
                ...element.querySelectorAll<HTMLElement>(`:scope > [${ITEM}]`),
            ],
            trigger: () =>
                element.querySelector<HTMLElement>(`:scope > [${OVERFLOW}]`),
            vertical: () => vertical,
            onCount: setCount,
        });
        return () => watcher.stop();
    }, [overflow, vertical, props.items]);
    const { flatItems: allItems } = toolbarEntriesSplit<ReactNode>(
        items,
        Number.POSITIVE_INFINITY,
    );
    const shown = count ?? allItems.length;
    const split = toolbarEntriesSplit<ReactNode>(items, shown);
    const visibleSepIndices = new Set<number>();
    for (let i = 0; i < split.visible.length; i += 1) {
        const tok = split.visible[i]!;
        const next = split.visible[i + 1];
        if (tok.kind === "separator" && next?.kind === "item") {
            visibleSepIndices.add(next.index);
        }
    }
    const separatorProps = {
        orientation: vertical ? "horizontal" : "vertical",
    } as const;
    const overflowing =
        overflow && (count === undefined || shown < allItems.length);
    return (
        <Root {...rootProps} {...(slot("root") as object)} ref={root}>
            {allItems.map((item, index) => (
                <Fragment key={item.value}>
                    {visibleSepIndices.has(index) ? (
                        <Separator {...separatorProps} />
                    ) : null}
                    <Element
                        item={item as ToolbarAction}
                        buttonProps={buttonProps}
                        iconButtonProps={iconButtonProps}
                        hidden={overflow && index >= shown}
                    />
                </Fragment>
            ))}
            {overflow ? (
                <Menu.Root
                    testId={menuProps.testId}
                    unstyled={menuProps.unstyled}
                    tokens={menuProps.tokens}
                    grouped={menuGrouped(split.overflow)}
                    {...menuRoot}
                    {...{ [OVERFLOW]: "" }}
                    style={
                        overflowing
                            ? menuRoot.style
                            : { ...menuRoot.style, ...HIDDEN }
                    }
                    positioning={toolbarMenuPositioning(props.orientation)}
                    onSelect={(details) =>
                        toolbarMenuSelect(items, details.value)
                    }
                >
                    <Menu.Trigger
                        as={OverflowButton}
                        aria-label={overflowLabel ?? TOOLBAR_OVERFLOW_LABEL}
                        icon={
                            isPresent(overflowIcon) ? (
                                overflowIcon
                            ) : (
                                <ToolbarOverflowIcon />
                            )
                        }
                        testId={toolbarOverflowTestId(props.testId)}
                        {...asRoot(menuSlot("trigger"))}
                    />
                    <Menu.Positioner {...menuSlot("positioner")}>
                        <Menu.Content {...menuSlot("content")}>
                            <Menu.Items
                                items={split.overflow}
                                slot={menuSlot}
                                grouped={menuGrouped(split.overflow)}
                            />
                        </Menu.Content>
                    </Menu.Positioner>
                </Menu.Root>
            ) : null}
        </Root>
    );
}

/** M3 Expressive's docked and floating toolbars. Use it ready-made, `<Toolbar aria-label="Edit"
 *  overflow items={[{ value: "bold", label: "Bold", icon: <BoldIcon /> }, …]} />`, or put
 *  buttons and icon buttons in `Toolbar.Root` yourself (no overflow then). */
export const Toolbar = Object.assign(ReadyMade, { Root });
