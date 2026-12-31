import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";
import type { Placement, PositionOptions } from "@pureform/fsm-host";

export interface MenuOpenChangeDetails {
    readonly open: boolean;
}

export interface MenuHighlightChangeDetails {
    readonly highlightedValue: string | null;
}

export interface MenuSelectionModifiers {
    readonly shiftKey: boolean;
    readonly ctrlKey: boolean;
    readonly metaKey: boolean;
    readonly altKey: boolean;
}

export interface MenuSelectDetails {
    readonly value: string;
    readonly modifiers?: MenuSelectionModifiers | undefined;
}

export interface MenuPoint {
    readonly x: number;
    readonly y: number;
}

export interface MenuAnchorPointChangeDetails {
    readonly point: MenuPoint | null;
}

export interface MenuTriggerValueChangeDetails {
    readonly value: string | null;
}

export interface MenuNavigateDetails {
    readonly value: string;
    readonly node: unknown;
    readonly href: string;
}

export interface MenuItemListenerProps {
    readonly id: string;
    readonly onSelect?: (() => void) | undefined;
}

export interface MenuElementIds {
    readonly trigger?: string | ((value: string) => string) | undefined;
    readonly contextTrigger?: string | ((value: string) => string) | undefined;
    readonly positioner?: string | undefined;
    readonly content?: string | undefined;
    readonly arrow?: string | undefined;
    readonly item?: ((value: string) => string) | undefined;
    readonly group?: ((id: string) => string) | undefined;
    readonly groupLabel?: ((id: string) => string) | undefined;
}

export type MenuPositioningOptions = Omit<
    PositionOptions,
    "anchorPart" | "floatingPart" | "onUpdate" | "offset" | "shift"
> & {
    readonly gutter?: number | undefined;
    readonly strategy?: "absolute" | "fixed" | undefined;
    readonly offset?:
        | { readonly mainAxis?: number; readonly crossAxis?: number }
        | undefined;
    readonly flip?: boolean | undefined;
    readonly shift?: number | undefined;
    readonly sameWidth?: boolean | undefined;
    readonly fitViewport?: boolean | undefined;
    readonly overflowPadding?: number | undefined;
};

export interface MenuItemProps {
    readonly value: string;
    readonly valueText?: string | undefined;
    readonly disabled?: boolean | undefined;
    readonly closeOnSelect?: boolean | undefined;
}

export interface MenuOptionItemProps extends MenuItemProps {
    readonly type: "checkbox" | "radio";
    readonly checked: boolean;
    readonly onCheckedChange?: ((checked: boolean) => void) | undefined;
}

export interface MenuItemGroupProps {
    readonly id: string;
    readonly labelled?: boolean | undefined;
    readonly first?: boolean | undefined;
    readonly last?: boolean | undefined;
}

export interface MenuItemGroupLabelProps {
    readonly htmlFor: string;
}

export interface MenuTriggerProps {
    readonly value?: string | undefined;
}

export interface MenuContextTriggerProps {
    readonly value?: string | undefined;
}

export interface MenuItemState {
    readonly id: string;
    readonly highlighted: boolean;
    readonly disabled: boolean;
}

export interface MenuOptionItemState extends MenuItemState {
    readonly checked: boolean;
}

export interface MenuDismissEvent {
    preventDefault(): void;
    readonly defaultPrevented: boolean;
}

export type MenuProps = {
    readonly id?: string | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    readonly ids?: MenuElementIds | undefined;
    readonly open?: boolean | undefined;
    readonly defaultOpen?: boolean | undefined;
    readonly onOpenChange?:
        | ((details: MenuOpenChangeDetails) => void)
        | undefined;
    readonly highlightedValue?: string | null | undefined;
    readonly defaultHighlightedValue?: string | null | undefined;
    readonly onHighlightChange?:
        | ((details: MenuHighlightChangeDetails) => void)
        | undefined;
    readonly anchorPoint?: MenuPoint | null | undefined;
    readonly onAnchorPointChange?:
        | ((details: MenuAnchorPointChangeDetails) => void)
        | undefined;
    readonly triggerValue?: string | null | undefined;
    readonly defaultTriggerValue?: string | null | undefined;
    readonly onTriggerValueChange?:
        | ((details: MenuTriggerValueChangeDetails) => void)
        | undefined;
    readonly onSelect?: ((details: MenuSelectDetails) => void) | undefined;
    readonly navigate?: ((details: MenuNavigateDetails) => void) | undefined;
    readonly initialFocusEl?: (() => unknown) | undefined;
    readonly finalFocusEl?: (() => unknown) | undefined;
    readonly onEscapeKeyDown?: ((event: MenuDismissEvent) => void) | undefined;
    readonly onPointerDownOutside?:
        | ((event: MenuDismissEvent) => void)
        | undefined;
    readonly onFocusOutside?: ((event: MenuDismissEvent) => void) | undefined;
    readonly onInteractOutside?:
        | ((event: MenuDismissEvent) => void)
        | undefined;
    readonly onRequestDismiss?: ((event: MenuDismissEvent) => void) | undefined;
    readonly persistentElements?: readonly (() => unknown)[] | undefined;
    readonly closeOnSelect?: boolean | undefined;
    readonly loopFocus?: boolean | undefined;
    readonly typeahead?: boolean | undefined;
    readonly composite?: boolean | undefined;
    readonly positioning?: MenuPositioningOptions | undefined;
    readonly "aria-label"?: string | undefined;
    readonly itemInteractionSource?:
        | ((value: string) => MutableInteractionSource | undefined)
        | undefined;
};

export type ResolvedMenuProps = MenuProps & {
    readonly id: string;
    readonly dir: "ltr" | "rtl";
    readonly defaultOpen: boolean;
    readonly closeOnSelect: boolean;
    readonly loopFocus: boolean;
    readonly typeahead: boolean;
    readonly composite: boolean;
    readonly positioning: MenuPositioningOptions;
};

export type MenuEvent =
    | {
          readonly type: "OPEN";
          readonly highlight?: "first" | "last" | null | undefined;
          readonly value?: string | null | undefined;
      }
    | {
          readonly type: "CLOSE";
          readonly restoreFocus?: boolean | undefined;
      }
    | { readonly type: "TOGGLE"; readonly value?: string | null | undefined }
    | {
          readonly type: "TRIGGER_VALUE.SET";
          readonly value: string | null;
      }
    | {
          readonly type: "CONTEXT_MENU";
          readonly point: MenuPoint;
          readonly value?: string | null | undefined;
      }
    | { readonly type: "CONTROLLED.OPEN" }
    | {
          readonly type: "CONTROLLED.CLOSE";
          readonly restoreFocus?: boolean | undefined;
      }
    | {
          readonly type: "HIGHLIGHTED_VALUE.SET";
          readonly value: string | null;
      }
    | {
          readonly type: "ITEM.SELECT";
          readonly value: string;
          readonly closeOnSelect?: boolean | undefined;
          readonly optionType?: "checkbox" | "radio" | undefined;
          readonly checked?: boolean | undefined;
          readonly onCheckedChange?: ((checked: boolean) => void) | undefined;
          readonly modifiers?: MenuSelectionModifiers | undefined;
      }
    | { readonly type: "POSITIONING.SET"; readonly placement: Placement }
    | { readonly type: "PARENT.SET"; readonly parent: MenuService | null }
    | { readonly type: "CHILD.ADD"; readonly child: MenuService }
    | { readonly type: "CHILD.REMOVE"; readonly child: MenuService };

export type MenuContext = {
    highlightedValue: string | null;
    anchorPoint: MenuPoint | null;
    triggerValue: string | null;
    currentPlacement: Placement;
    skipRestoreFocus: boolean;
    openHighlight: "first" | "last" | null;
    isSubmenu: boolean;
    hasChildren: boolean;
};

export type MenuRefs = {
    parent: MenuService | null;
    children: Set<MenuService>;
    hoveredItemValue: string | null;
    itemListeners: Map<string, Set<() => void>>;
};

export interface MenuSchema extends MachineSchema {
    props: ResolvedMenuProps;
    context: MenuContext;
    refs: MenuRefs;
    state: "closed" | "open";
    tag: "open";
    event: MenuEvent;
    action:
        | "invokeOnOpen"
        | "invokeOnClose"
        | "clearSkipRestoreFocus"
        | "setSkipRestoreFocus"
        | "setOpenHighlight"
        | "clearHighlight"
        | "setHighlightedValue"
        | "setTriggerValue"
        | "setAnchorPoint"
        | "clearAnchorPoint"
        | "setCurrentPlacement"
        | "selectItem"
        | "closeChildren"
        | "setParent"
        | "addChild"
        | "removeChild"
        | "toggleVisibility";
    guard: "isOpenControlled" | "isDifferentTriggerValue";
}

export type MenuMachine = Machine<MenuSchema>;
export type MenuService = Service<MenuSchema>;

export interface MenuApi {
    readonly open: boolean;
    readonly isSubmenu: boolean;
    readonly hasChildren: boolean;
    readonly highlightedValue: string | null;
    readonly anchorPoint: MenuPoint | null;
    readonly triggerValue: string | null;
    readonly currentPlacement: Placement;
    readonly dir: "ltr" | "rtl";
    readonly triggerId: string;
    readonly contextTriggerId: string;
    readonly positionerId: string;
    readonly contentId: string;
    readonly arrowId: string;
    readonly itemId: (value: string) => string;
    readonly itemGroupId: (id: string) => string;
    readonly itemGroupLabelId: (id: string) => string;
    readonly setOpen: (
        open: boolean,
        options?: { readonly restoreFocus?: boolean | undefined },
    ) => void;
    readonly close: (options?: {
        readonly restoreFocus?: boolean | undefined;
    }) => void;
    readonly setHighlightedValue: (value: string | null) => void;
    readonly setTriggerValue: (value: string | null) => void;
    readonly reposition: (options?: Partial<MenuPositioningOptions>) => void;
    readonly addItemListener: (props: MenuItemListenerProps) => () => void;
    readonly setParent: (parent: MenuService | null) => void;
    readonly setChild: (child: MenuService) => void;
    readonly removeChild: (child: MenuService) => void;
    readonly getItemState: (props: MenuItemProps) => MenuItemState;
    readonly getOptionItemState: (
        props: MenuOptionItemProps,
    ) => MenuOptionItemState;
}
