import type {
    InteractionState,
    MutableInteractionSource,
    PointerKind,
    PressOrigin,
} from "@pureform/binding-core/interaction";
import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";
import type { FormControl, PointerCapture, Timer } from "@pureform/fsm-host";

export interface CheckedChangeDetails {
    readonly checked: boolean;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly hiddenInput?: string | undefined;
    readonly control?: string | undefined;
    readonly thumb?: string | undefined;
    readonly label?: string | undefined;
}

export type SwitchProps = {
    readonly id?: string | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    /** The ids of the elements in the switch. Useful for composition. */
    readonly ids?: ElementIds | undefined;
    /** Whether the switch is checked (controlled). */
    readonly checked?: boolean | undefined;
    /** The initial checked state when uncontrolled. @default false */
    readonly defaultChecked?: boolean | undefined;
    /** Called when the checked state changes. */
    readonly onCheckedChange?:
        | ((details: CheckedChangeDetails) => void)
        | undefined;
    /** Whether the switch is disabled. */
    readonly disabled?: boolean | undefined;
    /** Whether the switch is invalid. */
    readonly invalid?: boolean | undefined;
    /** Whether the switch is required. */
    readonly required?: boolean | undefined;
    /** Whether the switch is read-only. */
    readonly readOnly?: boolean | undefined;
    /** Accessible label for the switch when no visible label is rendered. */
    readonly label?: string | undefined;
    /** The name of the input field in a switch. */
    readonly name?: string | undefined;
    /** The id of the form that the switch belongs to. */
    readonly form?: string | undefined;
    /** The value of the switch input. @default "on" */
    readonly value?: string | number | undefined;
    /** Shared interaction source for ripples and state layers. */
    readonly interactionSource?: MutableInteractionSource | undefined;
};

export type ResolvedSwitchProps = SwitchProps & {
    readonly id: string;
    readonly defaultChecked: boolean;
    readonly value: string | number;
};

export type PressSource = "pointer" | "keyboard";

export type SwitchEvent =
    | {
          readonly type: "CHECKED.SET";
          readonly checked: boolean;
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
    | {
          readonly type: "PRESS.END";
          readonly source?: PressSource | undefined;
          readonly target?: unknown;
      }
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

export type SwitchContext = {
    checked: boolean;
    focused: boolean;
    fieldsetDisabled: boolean;
    /** The interaction source's state, kept in step with it while the machine runs. */
    interaction: InteractionState;
};

export type SwitchRefs = {
    pressSource: PressSource | null;
    pressTarget: unknown;
    pressId: number | null;
    pressPointer: PointerKind | null;
    hovered: boolean;
    focusedVisible: boolean | undefined;
    clickPending: boolean;
    clickTimerCleanup: (() => void) | null;
    ownSource: MutableInteractionSource | undefined;
    unfollowSource: (() => void) | null;
};

export type SwitchComputed = {
    readonly checked: boolean;
    readonly disabled: boolean;
    readonly interactive: boolean;
};

export type SwitchHost = {
    readonly timer?: Timer;
    readonly formControl?: FormControl;
    readonly pointerCapture?: PointerCapture;
};

export type SwitchPart = "root" | "input";

export type SwitchAction =
    | "startPress"
    | "releasePress"
    | "cancelPress"
    | "handleBlur";

export type SwitchEffect =
    | "trackFormControl"
    | "trackInteractionSource"
    | "trackPointerRelease";

export interface SwitchSchema extends MachineSchema {
    readonly state: "idle" | "pressed";
    readonly part: SwitchPart;
    readonly action: SwitchAction;
    readonly effect: SwitchEffect;
    readonly props: ResolvedSwitchProps;
    readonly context: SwitchContext;
    readonly refs: SwitchRefs;
    readonly computed: SwitchComputed;
    readonly event: SwitchEvent;
    readonly host: SwitchHost;
}

export type SwitchService = Service<SwitchSchema>;
export type SwitchMachine = Machine<SwitchSchema>;

/** Platform-agnostic switch API (state + semantic actions). */
export interface SwitchApi {
    /** Whether the switch is checked. */
    readonly checked: boolean;
    /** Whether the switch is disabled, by its prop or a disabled fieldset. */
    readonly disabled: boolean;
    /** Whether the switch is read-only. */
    readonly readOnly: boolean;
    /** Whether the switch is invalid. */
    readonly invalid: boolean;
    /** Whether the switch is required. */
    readonly required: boolean;
    /** Whether the switch has focus. */
    readonly focused: boolean;
    /** Whether the switch's interaction source has visible focus. */
    readonly focusVisible: boolean;
    /** Whether the switch's interaction source is hovered. */
    readonly hovered: boolean;
    /** Whether the switch's interaction source is pressed. */
    readonly pressed: boolean;
    /** Set the checked state. */
    readonly setChecked: (checked: boolean, isTrusted?: boolean) => void;
    /** Toggle the checked state. */
    readonly toggleChecked: () => void;
    readonly pressStart: (
        source: PressSource,
        origin: PressOrigin,
        pointer: PointerKind,
        target?: unknown,
    ) => void;
    readonly pressEnd: (target?: unknown, source?: PressSource) => void;
    readonly pressCancel: (target?: unknown) => void;
    readonly hoverEnter: (target?: unknown) => void;
    readonly hoverExit: (target?: unknown) => void;
    readonly focusIn: (visible: boolean, target?: unknown) => void;
    readonly blur: (target?: unknown) => void;
    readonly click: (detail?: number, target?: unknown) => void;
}
