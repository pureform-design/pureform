import type {
    MutableInteractionSource,
    PointerKind,
    PressOrigin,
} from "@pureform/binding-core/interaction";
import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";
import type { FormControl, PointerCapture, Timer } from "@pureform/fsm-host";

export interface ValueChangeDetails {
    readonly value: string | null;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly label?: string | undefined;
    readonly indicator?: string | undefined;
    readonly item?: ((value: string) => string) | undefined;
    readonly itemHiddenInput?: ((value: string) => string) | undefined;
    readonly itemControl?: ((value: string) => string) | undefined;
    readonly itemText?: ((value: string) => string) | undefined;
}

export interface ItemProps {
    readonly value: string;
    readonly disabled?: boolean | undefined;
    readonly invalid?: boolean | undefined;
}

export interface ItemState {
    readonly value: string;
    readonly checked: boolean;
    readonly disabled: boolean;
    readonly invalid: boolean;
    readonly focused: boolean;
    readonly focusVisible: boolean;
    readonly hovered: boolean;
    readonly active: boolean;
}

export type RadioGroupProps = {
    readonly id?: string | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    readonly ids?: ElementIds | undefined;
    /** The controlled value of the selected radio. */
    readonly value?: string | null | undefined;
    /** The initial value when uncontrolled. @default null */
    readonly defaultValue?: string | null | undefined;
    /** Called when the selected radio changes. */
    readonly onValueChange?:
        | ((details: ValueChangeDetails) => void)
        | undefined;
    /** Whether the entire group is disabled. */
    readonly disabled?: boolean | undefined;
    /** Whether the group is read-only. */
    readonly readOnly?: boolean | undefined;
    /** Whether the group is invalid. */
    readonly invalid?: boolean | undefined;
    /** Whether a selection is required. */
    readonly required?: boolean | undefined;
    /** The name of the radio inputs in a form. */
    readonly name?: string | undefined;
    /** The id of the form that the group belongs to. */
    readonly form?: string | undefined;
    /** Layout orientation of the radio group. @default "vertical" */
    readonly orientation?: "horizontal" | "vertical" | undefined;
    /** Per-item interaction source lookup for ripples and state layers. */
    readonly itemInteractionSource?:
        | ((value: string) => MutableInteractionSource | undefined)
        | undefined;
};

export type ResolvedRadioGroupProps = RadioGroupProps & {
    readonly id: string;
    readonly defaultValue: string | null;
    readonly orientation: "horizontal" | "vertical";
};

export type PressSource = "pointer" | "keyboard";

export type RadioGroupEvent =
    | {
          readonly type: "SET_VALUE";
          readonly value: string | null;
          readonly isTrusted?: boolean | undefined;
      }
    | {
          readonly type: "ITEM.PRESS.START";
          readonly value: string;
          readonly disabled?: boolean | undefined;
          readonly source: PressSource;
          readonly origin: PressOrigin;
          readonly pointer: PointerKind;
          readonly target?: unknown;
      }
    | {
          readonly type: "ITEM.PRESS.END";
          readonly value?: string | undefined;
          readonly source?: PressSource | undefined;
          readonly target?: unknown;
      }
    | {
          readonly type: "ITEM.PRESS.CANCEL";
          readonly value?: string | undefined;
          readonly target?: unknown;
      }
    | {
          readonly type: "ITEM.HOVER.ENTER";
          readonly value: string;
          readonly disabled?: boolean | undefined;
          readonly target?: unknown;
      }
    | {
          readonly type: "ITEM.HOVER.EXIT";
          readonly value: string;
          readonly target?: unknown;
      }
    | {
          readonly type: "ITEM.FOCUS";
          readonly value: string;
          readonly disabled?: boolean | undefined;
          readonly visible: boolean;
          readonly target?: unknown;
      }
    | {
          readonly type: "ITEM.BLUR";
          readonly value: string;
          readonly target?: unknown;
      }
    | {
          readonly type: "ITEM.CLICK";
          readonly value: string;
          readonly disabled?: boolean | undefined;
          readonly target?: unknown;
      }
    | {
          readonly type: "ITEM.DISABLE";
          readonly value: string;
      };

export type RadioGroupContext = {
    value: string | null;
    focusedValue: string | null;
    focusVisibleValue: string | null;
    hoveredValue: string | null;
    activeValue: string | null;
    fieldsetDisabled: boolean;
};

export type RadioGroupRefs = {
    pressSource: PressSource | null;
    pressValue: string | null;
    pressTarget: unknown;
    pressId: number | null;
    pressPointer: PointerKind | null;
    hoveredValue: string | null;
    focusedValue: string | null;
    focusedVisible: boolean | undefined;
    clickPendingValue: string | null;
    clickTimerCleanup: (() => void) | null;
};

export type RadioGroupComputed = {
    readonly disabled: boolean;
    readonly interactive: boolean;
};

export type RadioGroupHost = {
    readonly timer?: Timer;
    readonly formControl?: FormControl;
    readonly pointerCapture?: PointerCapture;
};

export type RadioGroupPart = "root";

export type RadioGroupAction =
    | "startPress"
    | "releasePress"
    | "cancelPress"
    | "handleBlur"
    | "endItemInteractions";

export type RadioGroupEffect =
    | "trackFormControl"
    | "trackPointerRelease"
    | "cleanupInteractions";

export interface RadioGroupSchema extends MachineSchema {
    readonly state: "idle" | "pressed";
    readonly part: RadioGroupPart;
    readonly action: RadioGroupAction;
    readonly effect: RadioGroupEffect;
    readonly props: ResolvedRadioGroupProps;
    readonly context: RadioGroupContext;
    readonly refs: RadioGroupRefs;
    readonly computed: RadioGroupComputed;
    readonly event: RadioGroupEvent;
    readonly host: RadioGroupHost;
}

export type RadioGroupService = Service<RadioGroupSchema>;
export type RadioGroupMachine = Machine<RadioGroupSchema>;

/** Platform-agnostic radio group API (state + semantic actions). */
export interface RadioGroupApi {
    readonly value: string | null;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly invalid: boolean;
    readonly required: boolean;
    readonly orientation: "horizontal" | "vertical";
    readonly focus: () => void;
    readonly setValue: (value: string | null, isTrusted?: boolean) => void;
    readonly clearValue: () => void;
    readonly getItemState: (item: ItemProps) => ItemState;
    readonly itemPressStart: (
        value: string,
        source: PressSource,
        origin: PressOrigin,
        pointer: PointerKind,
        disabled?: boolean,
        target?: unknown,
    ) => void;
    readonly itemPressEnd: (
        value?: string,
        target?: unknown,
        source?: PressSource,
    ) => void;
    readonly itemPressCancel: (value?: string, target?: unknown) => void;
    readonly itemHoverEnter: (
        value: string,
        disabled?: boolean,
        target?: unknown,
    ) => void;
    readonly itemHoverExit: (value: string, target?: unknown) => void;
    readonly itemFocus: (
        value: string,
        visible: boolean,
        disabled?: boolean,
        target?: unknown,
    ) => void;
    readonly itemBlur: (value: string, target?: unknown) => void;
    readonly itemClick: (
        value: string,
        disabled?: boolean,
        target?: unknown,
    ) => void;
    readonly itemDisable: (value: string) => void;
}
