import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import type { ListCollection } from "@pureform/fsm-collections";
import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";
import type { Placement, PositionOptions } from "@pureform/fsm-host";

import type { ScrollToIndexFn } from "../shared/scroll-to-index";
export type {
    ScrollToIndexDetails,
    ScrollToIndexFn,
} from "../shared/scroll-to-index";

export type InputValueChangeReason =
    | "input-change"
    | "item-select"
    | "clear-trigger"
    | "script"
    | "interact-outside";

export type OpenChangeReason =
    | "input-click"
    | "input-change"
    | "trigger-click"
    | "item-select"
    | "escape-key"
    | "interact-outside"
    | "script";

export type SelectionBehavior = "replace" | "clear" | "preserve";

export type InputBehavior = "autohighlight" | "autocomplete" | "none";

export interface ComboboxDismissEvent {
    preventDefault(): void;
    readonly defaultPrevented: boolean;
}

export type ComboboxInteractOutsideHandlers = {
    readonly onPointerDownOutside?:
        | ((event: ComboboxDismissEvent) => void)
        | undefined;
    readonly onFocusOutside?:
        | ((event: ComboboxDismissEvent) => void)
        | undefined;
    readonly onInteractOutside?:
        | ((event: ComboboxDismissEvent) => void)
        | undefined;
    readonly onRequestDismiss?:
        | ((event: ComboboxDismissEvent) => void)
        | undefined;
    readonly persistentElements?: readonly (() => unknown)[] | undefined;
};

export interface ComboboxTranslations {
    readonly triggerLabel?: string | undefined;
    readonly clearTriggerLabel?: string | undefined;
    readonly countAnnouncement?: ((count: number) => string) | undefined;
    readonly noResultsAnnouncement?: string | undefined;
}

export interface ComboboxNavigateDetails {
    readonly value: string;
    readonly node: unknown;
    readonly href: string;
}

export interface ComboboxTriggerProps {
    readonly focusable?: boolean | undefined;
}

export interface ComboboxOpenChangeDetails {
    readonly open: boolean;
    readonly reason?: OpenChangeReason | undefined;
}

export interface ComboboxInputValueChangeDetails {
    readonly inputValue: string;
    readonly reason?: InputValueChangeReason | undefined;
}

export interface ComboboxValueChangeDetails<T = unknown> {
    readonly value: string[];
    readonly items: T[];
}

export interface ComboboxHighlightChangeDetails<T = unknown> {
    readonly highlightedValue: string | null;
    readonly highlightedItem: T | null;
}

export interface ComboboxSelectionDetails {
    readonly value: string[];
    readonly itemValue: string;
}

export interface ComboboxElementIds {
    readonly root?: string | undefined;
    readonly label?: string | undefined;
    readonly control?: string | undefined;
    readonly input?: string | undefined;
    readonly trigger?: string | undefined;
    readonly clearTrigger?: string | undefined;
    readonly positioner?: string | undefined;
    readonly content?: string | undefined;
    readonly list?: string | undefined;
    readonly item?: ((value: string) => string) | undefined;
    readonly itemGroup?: ((id: string) => string) | undefined;
    readonly itemGroupLabel?: ((id: string) => string) | undefined;
}

export type ComboboxPositioningOptions = Omit<
    PositionOptions,
    "anchorPart" | "floatingPart" | "onUpdate"
> & {
    readonly gutter?: number | undefined;
    readonly sameWidth?: boolean | undefined;
    readonly fitViewport?: boolean | undefined;
};

export interface ComboboxItemProps<T = unknown> {
    readonly item: T;
    readonly persistFocus?: boolean | undefined;
}

export interface ComboboxItemState {
    readonly value: string;
    readonly disabled: boolean;
    readonly selected: boolean;
    readonly highlighted: boolean;
}

export type ComboboxProps<T = unknown> = ComboboxInteractOutsideHandlers & {
    readonly id?: string | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    readonly ids?: ComboboxElementIds | undefined;
    readonly collection: ListCollection<T>;
    readonly value?: string[] | undefined;
    readonly defaultValue?: string[] | undefined;
    readonly onValueChange?:
        | ((details: ComboboxValueChangeDetails<T>) => void)
        | undefined;
    readonly inputValue?: string | undefined;
    readonly defaultInputValue?: string | undefined;
    readonly onInputValueChange?:
        | ((details: ComboboxInputValueChangeDetails) => void)
        | undefined;
    readonly open?: boolean | undefined;
    readonly defaultOpen?: boolean | undefined;
    readonly onOpenChange?:
        | ((details: ComboboxOpenChangeDetails) => void)
        | undefined;
    readonly highlightedValue?: string | null | undefined;
    readonly defaultHighlightedValue?: string | null | undefined;
    readonly onHighlightChange?:
        | ((details: ComboboxHighlightChangeDetails<T>) => void)
        | undefined;
    readonly scrollToIndexFn?: ScrollToIndexFn | undefined;
    readonly onSelect?:
        | ((details: ComboboxSelectionDetails) => void)
        | undefined;
    readonly multiple?: boolean | undefined;
    readonly closeOnSelect?: boolean | undefined;
    readonly loopFocus?: boolean | undefined;
    readonly allowCustomValue?: boolean | undefined;
    readonly selectionBehavior?: SelectionBehavior | undefined;
    readonly inputBehavior?: InputBehavior | undefined;
    readonly autoFocus?: boolean | undefined;
    readonly openOnClick?: boolean | undefined;
    readonly openOnKeyPress?: boolean | undefined;
    readonly alwaysSubmitOnEnter?: boolean | undefined;
    readonly openOnChange?:
        | boolean
        | ((details: { readonly inputValue: string }) => boolean)
        | undefined;
    readonly loading?: boolean | undefined;
    readonly navigate?:
        | ((details: ComboboxNavigateDetails) => void)
        | undefined;
    readonly translations?: ComboboxTranslations | undefined;
    readonly disableLayer?: boolean | undefined;
    readonly disabled?: boolean | undefined;
    readonly invalid?: boolean | undefined;
    readonly required?: boolean | undefined;
    readonly readOnly?: boolean | undefined;
    readonly name?: string | undefined;
    readonly form?: string | undefined;
    readonly placeholder?: string | undefined;
    readonly positioning?: ComboboxPositioningOptions | undefined;
    readonly itemInteractionSource?:
        | ((value: string) => MutableInteractionSource | undefined)
        | undefined;
};

export type ResolvedComboboxProps<T = unknown> = ComboboxProps<T> & {
    readonly id: string;
    readonly dir: "ltr" | "rtl";
    readonly defaultValue: string[];
    readonly defaultInputValue: string;
    readonly defaultOpen: boolean;
    readonly multiple: boolean;
    readonly closeOnSelect: boolean;
    readonly loopFocus: boolean;
    readonly allowCustomValue: boolean;
    readonly selectionBehavior: SelectionBehavior;
    readonly inputBehavior: InputBehavior;
    readonly autoFocus: boolean;
    readonly openOnClick: boolean;
    readonly openOnKeyPress: boolean;
    readonly alwaysSubmitOnEnter: boolean;
    readonly openOnChange:
        | boolean
        | ((details: { readonly inputValue: string }) => boolean);
    readonly loading: boolean;
    readonly disableLayer: boolean;
    readonly disabled: boolean;
    readonly invalid: boolean;
    readonly required: boolean;
    readonly readOnly: boolean;
    readonly positioning: ComboboxPositioningOptions;
};

export type ComboboxEvent =
    | {
          readonly type: "OPEN";
          readonly reason?: OpenChangeReason | undefined;
      }
    | {
          readonly type: "CLOSE";
          readonly restoreFocus?: boolean | undefined;
          readonly reason?: OpenChangeReason | undefined;
      }
    | { readonly type: "TOGGLE" }
    | { readonly type: "CONTROLLED.OPEN" }
    | { readonly type: "CONTROLLED.CLOSE" }
    | { readonly type: "INPUT.CHANGE"; readonly value: string }
    | {
          readonly type: "INPUT_VALUE.SET";
          readonly value: string;
          readonly reason?: InputValueChangeReason | undefined;
          readonly src?: string | undefined;
      }
    | { readonly type: "VALUE.SET"; readonly value: string[] }
    | { readonly type: "ITEM.SELECT"; readonly value: string }
    | { readonly type: "ITEM.POINTER_MOVE"; readonly value: string }
    | { readonly type: "ITEM.POINTER_LEAVE" }
    | { readonly type: "HIGHLIGHT.NEXT" }
    | { readonly type: "HIGHLIGHT.PREV" }
    | { readonly type: "HIGHLIGHT.FIRST" }
    | { readonly type: "HIGHLIGHT.LAST" }
    | { readonly type: "HIGHLIGHT.SET"; readonly value: string | null }
    | { readonly type: "INPUT.FOCUS" }
    | { readonly type: "INPUT.BLUR" }
    | { readonly type: "CLEAR"; readonly value?: string | undefined }
    | { readonly type: "SELECTED_ITEMS.SYNC" }
    | { readonly type: "PLACEMENT.SET"; readonly placement: Placement }
    | {
          readonly type: "POSITIONING.SET";
          readonly options?: Partial<ComboboxPositioningOptions> | undefined;
      };

export type ComboboxContext = {
    value: string[];
    inputValue: string;
    highlightedValue: string | null;
    currentPlacement: Placement;
    inputReason: InputValueChangeReason;
    focused: boolean;
};

export type ComboboxRefs = {
    hoveredItemValue: string | null;
    lastSelectedValueKey: string;
    lastSelectedLabel: string;
    userTypedSinceValueChange: boolean;
};

export interface ComboboxSchema<T = unknown> extends MachineSchema {
    props: ResolvedComboboxProps<T>;
    context: ComboboxContext;
    refs: ComboboxRefs;
    state: "closed" | "open";
    tag: "open";
    event: ComboboxEvent;
    action:
        | "invokeOnOpen"
        | "invokeOnClose"
        | "clearHighlight"
        | "reconcileHighlight"
        | "syncHighlightedHover"
        | "setHighlightedValue"
        | "highlightNext"
        | "highlightPrev"
        | "highlightFirst"
        | "highlightLast"
        | "setInputValueFromChange"
        | "setInputValueDirect"
        | "setValueDirect"
        | "selectItem"
        | "setFocused"
        | "handleBlur"
        | "invokeOnBlurClose"
        | "clearValue"
        | "syncSelectedItems"
        | "setCurrentPlacement"
        | "setPositioning"
        | "toggleVisibility"
        | "syncValueToInput"
        | "syncCollectionValueToInput"
        | "handleDisabledChange";
    guard:
        | "isOpenControlled"
        | "isInteractive"
        | "hasLayer"
        | "hasLayerAndOpenControlled";
}

export type ComboboxMachine<T = unknown> = Machine<ComboboxSchema<T>>;
export type ComboboxService<T = unknown> = Service<ComboboxSchema<T>>;

export interface ComboboxApi<T = unknown> {
    readonly open: boolean;
    readonly focused: boolean;
    readonly loading: boolean;
    readonly multiple: boolean;
    readonly hasSelectedItems: boolean;
    readonly collection: ListCollection<T>;
    readonly value: string[];
    readonly valueAsString: string;
    readonly selectedItems: T[];
    readonly inputValue: string;
    readonly highlightedValue: string | null;
    readonly highlightedItem: T | null;
    readonly currentPlacement: Placement;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly invalid: boolean;
    readonly required: boolean;
    readonly dir: "ltr" | "rtl";
    readonly rootId: string;
    readonly labelId: string;
    readonly controlId: string;
    readonly inputId: string;
    readonly triggerId: string;
    readonly clearTriggerId: string;
    readonly positionerId: string;
    readonly contentId: string;
    readonly listId: string;
    readonly itemId: (value: string) => string;
    readonly itemGroupId: (id: string) => string;
    readonly itemGroupLabelId: (id: string) => string;
    setOpen(open: boolean, reason?: OpenChangeReason): void;
    setValue(value: string[]): void;
    selectValue(value: string): void;
    clearValue(value?: string): void;
    syncSelectedItems(): void;
    reposition(options?: Partial<ComboboxPositioningOptions>): void;
    setInputValue(value: string, reason?: InputValueChangeReason): void;
    setHighlightedValue(value: string | null): void;
    getItemState(props: ComboboxItemProps<T>): ComboboxItemState;
}
