import type {
    MutableInteractionSource,
    PointerKind,
    PressOrigin,
} from "@pureform/binding-core/interaction";
import type { TypeaheadController } from "@pureform/fsm-behaviors";
import type {
    ListCollection,
    SelectionMemory,
} from "@pureform/fsm-collections";
import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";
import type {
    DismissLayer,
    Focus,
    FormControl,
    PointerCapture,
    Position,
    PositionOptions,
    Timer,
} from "@pureform/fsm-host";

import type { ScrollToIndexFn } from "../shared/scroll-to-index";
export type {
    ScrollToIndexDetails,
    ScrollToIndexFn,
} from "../shared/scroll-to-index";

export interface ValueChangeDetails<T = unknown> {
    readonly value: string[];
    readonly items: T[];
}

export interface SelectionDetails<T = unknown> {
    readonly value: string;
    readonly item: T;
}

export interface HighlightChangeDetails<T = unknown> {
    readonly highlightedValue: string | null;
    readonly highlightedItem: T | null;
    readonly highlightedIndex: number;
}

export interface OpenChangeDetails {
    readonly open: boolean;
    readonly value: string[];
}

export interface SelectDismissEvent {
    preventDefault(): void;
    readonly defaultPrevented: boolean;
}

export type InteractOutsideHandlers = {
    readonly onPointerDownOutside?:
        | ((event: SelectDismissEvent) => void)
        | undefined;
    readonly onFocusOutside?: ((event: SelectDismissEvent) => void) | undefined;
    readonly onInteractOutside?:
        | ((event: SelectDismissEvent) => void)
        | undefined;
    readonly onRequestDismiss?:
        | ((event: SelectDismissEvent) => void)
        | undefined;
    readonly persistentElements?: readonly (() => unknown)[] | undefined;
};

export interface SelectTranslations {
    readonly clearTriggerLabel?: string | undefined;
}

export interface SelectElementIds {
    readonly root?: string | undefined;
    readonly control?: string | undefined;
    readonly trigger?: string | undefined;
    readonly clearTrigger?: string | undefined;
    readonly label?: string | undefined;
    readonly hiddenSelect?: string | undefined;
    readonly positioner?: string | undefined;
    readonly content?: string | undefined;
    readonly list?: string | undefined;
    readonly item?: ((value: string | number) => string) | undefined;
    readonly itemGroup?: ((id: string) => string) | undefined;
    readonly itemGroupLabel?: ((id: string) => string) | undefined;
}

export interface ItemProps<T = unknown> {
    readonly item: T;
    readonly persistFocus?: boolean | undefined;
}

export type SelectPositioningOptions = Omit<
    PositionOptions,
    "anchorPart" | "floatingPart" | "onUpdate"
> & {
    readonly gutter?: number | undefined;
};

export type SelectProps<T = unknown> = InteractOutsideHandlers & {
    readonly id?: string | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    readonly ids?: SelectElementIds | undefined;
    readonly collection: ListCollection<T>;
    readonly value?: string[] | undefined;
    readonly defaultValue?: string[] | undefined;
    readonly onValueChange?:
        | ((details: ValueChangeDetails<T>) => void)
        | undefined;
    readonly onSelect?: ((details: SelectionDetails<T>) => void) | undefined;
    readonly open?: boolean | undefined;
    readonly defaultOpen?: boolean | undefined;
    readonly onOpenChange?: ((details: OpenChangeDetails) => void) | undefined;
    readonly highlightedValue?: string | null | undefined;
    readonly defaultHighlightedValue?: string | null | undefined;
    readonly onHighlightChange?:
        | ((details: HighlightChangeDetails<T>) => void)
        | undefined;
    readonly scrollToIndexFn?: ScrollToIndexFn | undefined;
    readonly multiple?: boolean | undefined;
    readonly deselectable?: boolean | undefined;
    readonly closeOnSelect?: boolean | undefined;
    readonly loopFocus?: boolean | undefined;
    readonly disabled?: boolean | undefined;
    readonly invalid?: boolean | undefined;
    readonly required?: boolean | undefined;
    readonly readOnly?: boolean | undefined;
    readonly name?: string | undefined;
    readonly form?: string | undefined;
    readonly autoComplete?: string | undefined;
    readonly positioning?: SelectPositioningOptions | undefined;
    readonly translations?: SelectTranslations | undefined;
    /** Per-item interaction source for ripples and state layers. */
    readonly itemInteractionSource?:
        | ((value: string) => MutableInteractionSource | undefined)
        | undefined;
};

export type ResolvedSelectProps<T = unknown> = SelectProps<T> & {
    readonly id: string;
    readonly dir: "ltr" | "rtl";
    readonly defaultValue: string[];
    readonly multiple: boolean;
    readonly deselectable: boolean;
    readonly closeOnSelect: boolean;
    readonly loopFocus: boolean;
};

export type SelectEvent =
    | { readonly type: "TRIGGER.CLICK" }
    | { readonly type: "TRIGGER.FOCUS" }
    | { readonly type: "TRIGGER.BLUR" }
    | { readonly type: "TRIGGER.ARROW_DOWN" }
    | { readonly type: "TRIGGER.ARROW_UP" }
    | { readonly type: "TRIGGER.ARROW_LEFT" }
    | { readonly type: "TRIGGER.ARROW_RIGHT" }
    | { readonly type: "TRIGGER.HOME" }
    | { readonly type: "TRIGGER.END" }
    | { readonly type: "TRIGGER.TYPEAHEAD"; readonly key: string }
    | { readonly type: "OPEN" }
    | { readonly type: "CLOSE"; readonly restoreFocus?: boolean | undefined }
    | { readonly type: "CONTROLLED.OPEN" }
    | {
          readonly type: "CONTROLLED.CLOSE";
          readonly restoreFocus?: boolean | undefined;
      }
    | { readonly type: "CONTENT.ARROW_DOWN" }
    | { readonly type: "CONTENT.ARROW_UP" }
    | { readonly type: "CONTENT.HOME" }
    | { readonly type: "CONTENT.END" }
    | { readonly type: "CONTENT.ENTER" }
    | { readonly type: "CONTENT.SPACE" }
    | { readonly type: "CONTENT.TAB" }
    | { readonly type: "CONTENT.TYPEAHEAD"; readonly key: string }
    | { readonly type: "ITEM.CLICK"; readonly value: string }
    | { readonly type: "ITEM.POINTER_MOVE"; readonly value: string }
    | { readonly type: "ITEM.POINTER_LEAVE" }
    | {
          readonly type: "ITEM.PRESS.START";
          readonly value: string;
          readonly origin: PressOrigin;
          readonly pointer: PointerKind;
          readonly target?: unknown;
      }
    | { readonly type: "ITEM.PRESS.END"; readonly target?: unknown }
    | { readonly type: "ITEM.PRESS.CANCEL"; readonly target?: unknown }
    | { readonly type: "VALUE.SET"; readonly value: string[] }
    | { readonly type: "VALUE.SELECT"; readonly value: string }
    | { readonly type: "VALUE.SELECT_ALL" }
    | { readonly type: "VALUE.CLEAR"; readonly value?: string | undefined }
    | { readonly type: "HIGHLIGHTED_VALUE.SET"; readonly value: string | null }
    | {
          readonly type: "POSITIONING.SET";
          readonly options?: Partial<SelectPositioningOptions> | undefined;
      };

export type SelectContext = {
    value: string[];
    highlightedValue: string | null;
    fieldsetDisabled: boolean;
    currentPlacement: string | undefined;
    positionStyle: Record<string, string | number>;
};

export type SelectRefs<T = unknown> = {
    selectionMemory: SelectionMemory<T>;
    typeahead: TypeaheadController | null;
    hoveredItemValue: string | null;
    itemPressId: number | null;
    itemPressValue: string | null;
    itemReleaseCleanup: (() => void) | null;
    itemClickPendingValue: string | null;
    itemClickTimerCleanup: (() => void) | null;
    pendingRestoreFocus: boolean;
};

export type SelectComputed<T = unknown> = {
    readonly isDisabled: boolean;
    readonly interactive: boolean;
    readonly selectedItems: T[];
    readonly hasSelectedItems: boolean;
    readonly valueAsString: string;
    readonly highlightedItem: T | null;
};

export type SelectHost = {
    readonly timer?: Timer;
    readonly focus?: Focus;
    readonly dismissLayer?: DismissLayer;
    readonly position?: Position;
    readonly formControl?: FormControl;
    readonly pointerCapture?: PointerCapture;
};

export type SelectPart =
    | "root"
    | "control"
    | "trigger"
    | "positioner"
    | "content"
    | "hiddenSelect";

export type SelectAction = "setInitialHighlight" | "focusContent";

export type SelectEffect =
    | "trackFormControl"
    | "cleanupInteractions"
    | "trackDismissLayer"
    | "trackPositioning"
    | "focusContent";

export interface SelectSchema<T = unknown> extends MachineSchema {
    readonly state: "idle" | "focused" | "open";
    readonly tag: "open" | "closed";
    readonly part: SelectPart;
    readonly action: SelectAction;
    readonly effect: SelectEffect;
    readonly props: ResolvedSelectProps<T>;
    readonly context: SelectContext;
    readonly refs: SelectRefs<T>;
    readonly computed: SelectComputed<T>;
    readonly event: SelectEvent;
    readonly host: SelectHost;
}

export type SelectService<T = unknown> = Service<SelectSchema<T>>;
export type SelectMachine<T = unknown> = Machine<SelectSchema<T>>;

export interface ItemState {
    readonly value: string;
    readonly disabled: boolean;
    readonly selected: boolean;
    readonly highlighted: boolean;
}

/** Platform-agnostic select API (state + semantic actions). */
export interface SelectApi<T = unknown> {
    readonly open: boolean;
    readonly focused: boolean;
    readonly empty: boolean;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly invalid: boolean;
    readonly required: boolean;
    readonly multiple: boolean;
    readonly value: string[];
    readonly selectedItems: T[];
    readonly valueAsString: string;
    readonly hasSelectedItems: boolean;
    readonly highlightedValue: string | null;
    readonly highlightedItem: T | null;
    readonly collection: ListCollection<T>;
    readonly currentPlacement: string | undefined;
    readonly positionStyle: Record<string, string | number>;
    readonly getItemState: (props: ItemProps<T>) => ItemState;
    readonly setOpen: (open: boolean) => void;
    readonly setValue: (value: string[]) => void;
    readonly selectValue: (value: string) => void;
    readonly selectAll: () => void;
    readonly clearValue: (value?: string) => void;
    readonly reposition: (options?: Partial<SelectPositioningOptions>) => void;
    readonly setHighlightedValue: (value: string | null) => void;
    readonly focus: () => void;
}
