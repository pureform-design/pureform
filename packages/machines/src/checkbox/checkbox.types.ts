import type {
    InteractionState,
    MutableInteractionSource,
    PointerKind,
    PressOrigin,
} from "@pureform/binding-core/interaction";
import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";
import type { FormControl, PointerCapture, Timer } from "@pureform/fsm-host";

export type CheckedState = boolean | "indeterminate";

export interface CheckedChangeDetails {
    readonly checked: CheckedState;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly hiddenInput?: string | undefined;
    readonly control?: string | undefined;
    readonly label?: string | undefined;
    readonly indicator?: string | undefined;
}

export type CheckboxProps = {
    readonly id?: string | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    /** The ids of the elements in the checkbox. Useful for composition. */
    readonly ids?: ElementIds | undefined;
    /** Whether the checkbox is checked or indeterminate (controlled). */
    readonly checked?: CheckedState | undefined;
    /** The initial checked state when uncontrolled. @default false */
    readonly defaultChecked?: CheckedState | undefined;
    /** Called when the checked state changes. */
    readonly onCheckedChange?:
        | ((details: CheckedChangeDetails) => void)
        | undefined;
    /** Whether the checkbox is disabled. */
    readonly disabled?: boolean | undefined;
    /** Whether the checkbox is invalid. */
    readonly invalid?: boolean | undefined;
    /** Whether the checkbox is required. */
    readonly required?: boolean | undefined;
    /** Whether the checkbox is read-only. */
    readonly readOnly?: boolean | undefined;
    /** The name of the input field in a checkbox. */
    readonly name?: string | undefined;
    /** The id of the form that the checkbox belongs to. */
    readonly form?: string | undefined;
    /** The value of the checkbox input. @default "on" */
    readonly value?: string | undefined;
    /** Shared interaction source for ripples and state layers. */
    readonly interactionSource?: MutableInteractionSource | undefined;
};

export type ResolvedCheckboxProps = CheckboxProps & {
    readonly id: string;
    readonly defaultChecked: CheckedState;
    readonly value: string;
};

export type PressSource = "pointer" | "keyboard";

export type CheckboxEvent =
    | {
          readonly type: "CHECKED.SET";
          readonly checked: CheckedState;
          readonly isTrusted?: boolean | undefined;
      }
    | { readonly type: "CHECKED.TOGGLE" }
    | {
          readonly type: "PRESS.START";
          readonly source: PressSource;
          readonly origin: PressOrigin;
          readonly pointer: PointerKind;
          readonly target?: unknown;
      }
    | { readonly type: "PRESS.END"; readonly target?: unknown }
    | { readonly type: "PRESS.CANCEL"; readonly target?: unknown }
    | { readonly type: "HOVER.ENTER"; readonly target?: unknown }
    | { readonly type: "HOVER.EXIT"; readonly target?: unknown }
    | {
          readonly type: "FOCUS";
          readonly visible: boolean;
          readonly target?: unknown;
      }
    | { readonly type: "BLUR"; readonly target?: unknown }
    | {
          readonly type: "CLICK";
          readonly detail?: number | undefined;
          readonly target?: unknown;
      };

export type CheckboxContext = {
    checked: CheckedState;
    focused: boolean;
    fieldsetDisabled: boolean;
    /** The interaction source's state, kept in step with it while the machine runs. */
    interaction: InteractionState;
};

export type CheckboxRefs = {
    pressSource: PressSource | null;
    pressId: number | null;
    pressPointer: PointerKind | null;
    hovered: boolean;
    focusedVisible: boolean | undefined;
    clickPending: boolean;
    clickTimerCleanup: (() => void) | null;
    ownSource: MutableInteractionSource | undefined;
    unfollowSource: (() => void) | null;
};

export type CheckboxComputed = {
    readonly indeterminate: boolean;
    readonly checked: boolean;
    readonly disabled: boolean;
    readonly interactive: boolean;
};

export type CheckboxHost = {
    readonly timer?: Timer;
    readonly formControl?: FormControl;
    readonly pointerCapture?: PointerCapture;
};

export type CheckboxPart = "root" | "input";

export type CheckboxAction =
    | "startPress"
    | "releasePress"
    | "cancelPress"
    | "handleBlur";

export type CheckboxEffect =
    | "trackFormControl"
    | "trackInteractionSource"
    | "trackPointerRelease";

export interface CheckboxSchema extends MachineSchema {
    readonly state: "idle" | "pressed";
    readonly part: CheckboxPart;
    readonly action: CheckboxAction;
    readonly effect: CheckboxEffect;
    readonly props: ResolvedCheckboxProps;
    readonly context: CheckboxContext;
    readonly refs: CheckboxRefs;
    readonly computed: CheckboxComputed;
    readonly event: CheckboxEvent;
    readonly host: CheckboxHost;
}

export type CheckboxService = Service<CheckboxSchema>;
export type CheckboxMachine = Machine<CheckboxSchema>;

/** Platform-agnostic checkbox API (state + semantic actions). */
export interface CheckboxApi {
    /** Whether the checkbox is checked (`checkedState === true`). */
    readonly checked: boolean;
    /** Whether the checkbox is indeterminate (`checkedState === "indeterminate"`). */
    readonly indeterminate: boolean;
    /** The raw checked state: `true`, `false`, or `"indeterminate"`. */
    readonly checkedState: CheckedState;
    /** Whether the checkbox is disabled, by its prop or a disabled fieldset. */
    readonly disabled: boolean;
    /** Whether the checkbox is read-only. */
    readonly readOnly: boolean;
    /** Whether the checkbox is invalid. */
    readonly invalid: boolean;
    /** Whether the checkbox is required. */
    readonly required: boolean;
    /** Whether the checkbox has focus. */
    readonly focused: boolean;
    /** Whether the checkbox's interaction source has visible focus. */
    readonly focusVisible: boolean;
    /** Whether the checkbox's interaction source is hovered. */
    readonly hovered: boolean;
    /** Whether the checkbox's interaction source is pressed. */
    readonly pressed: boolean;
    /** Set the checked state. */
    readonly setChecked: (checked: CheckedState, isTrusted?: boolean) => void;
    /** Toggle the checked state (indeterminate -> true, false -> true, true -> false). */
    readonly toggleChecked: () => void;
    readonly pressStart: (
        source: PressSource,
        origin: PressOrigin,
        pointer: PointerKind,
        target?: unknown,
    ) => void;
    readonly pressEnd: (target?: unknown) => void;
    readonly pressCancel: (target?: unknown) => void;
    readonly hoverEnter: (target?: unknown) => void;
    readonly hoverExit: (target?: unknown) => void;
    readonly focusIn: (visible: boolean, target?: unknown) => void;
    readonly blur: (target?: unknown) => void;
    readonly click: (detail?: number, target?: unknown) => void;
}
