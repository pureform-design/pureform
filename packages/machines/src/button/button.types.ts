import type {
    InteractionState,
    MutableInteractionSource,
    PointerKind,
    PressOrigin,
} from "@pureform/binding-core/interaction";
import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";
import type { FormControl, PointerCapture, Timer } from "@pureform/fsm-host";

export interface SelectedChangeDetails {
    readonly selected: boolean;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly label?: string | undefined;
}

export type ButtonProps = {
    readonly id?: string | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    /** The ids of the elements in the button. Useful for composition. */
    readonly ids?: ElementIds | undefined;
    /** Whether the button is disabled. A disabled fieldset around it disables it too. */
    readonly disabled?: boolean | undefined;
    /** The native button type. @default "button" */
    readonly type?: "button" | "submit" | "reset" | undefined;
    /** The name the button submits its value under when it submits the form. */
    readonly name?: string | undefined;
    /** The value the button submits when it submits the form. */
    readonly value?: string | undefined;
    /** The id of the form the button belongs to, for a button outside it. */
    readonly form?: string | undefined;
    /** Whether a press toggles the selected state, which `aria-pressed` reports.
     *  @default true when `selected` or `defaultSelected` is set, else false */
    readonly toggle?: boolean | undefined;
    /** The controlled selected state of a toggle button. */
    readonly selected?: boolean | undefined;
    /** The selected state a toggle button starts with, when `selected` isn't controlled. */
    readonly defaultSelected?: boolean | undefined;
    /** Called when the user toggles the button, with the state it asks for. */
    readonly onSelectedChange?:
        | ((details: SelectedChangeDetails) => void)
        | undefined;
    /** Shared interaction source for ripples and state layers. */
    readonly interactionSource?: MutableInteractionSource | undefined;
};

export type ResolvedButtonProps = ButtonProps & {
    readonly id: string;
    readonly type: "button" | "submit" | "reset";
    readonly toggle: boolean;
    readonly defaultSelected: boolean;
};

/** How a press started: a pointer, or Enter or Space on the focused button. */
export type PressSource = "pointer" | "keyboard";

export type ButtonEvent =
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
      }
    | { readonly type: "SELECTED.TOGGLE" }
    | { readonly type: "SELECTED.SET"; readonly selected: boolean };

export type ButtonContext = {
    selected: boolean;
    focused: boolean;
    fieldsetDisabled: boolean;
    /** The interaction source's state, kept in step with it while the machine runs. */
    interaction: InteractionState;
};

export type ButtonRefs = {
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

export type ButtonComputed = {
    readonly disabled: boolean;
};

export type ButtonHost = {
    readonly timer?: Timer;
    readonly formControl?: FormControl;
    readonly pointerCapture?: PointerCapture;
};

export type ButtonPart = "root";

export type ButtonAction =
    | "startPress"
    | "clearPressSource"
    | "emitRelease"
    | "emitCancel"
    | "blurAndCancel";

export type ButtonEffect =
    | "trackFormControl"
    | "trackInteractionSource"
    | "trackPointerRelease";

export interface ButtonSchema extends MachineSchema {
    readonly state: "idle" | "pressed";
    readonly part: ButtonPart;
    readonly action: ButtonAction;
    readonly effect: ButtonEffect;
    readonly props: ResolvedButtonProps;
    readonly context: ButtonContext;
    readonly refs: ButtonRefs;
    readonly computed: ButtonComputed;
    readonly event: ButtonEvent;
    readonly host: ButtonHost;
}

export type ButtonService = Service<ButtonSchema>;
export type ButtonMachine = Machine<ButtonSchema>;

/** Platform-agnostic button API (state + semantic actions). */
export interface ButtonApi {
    /** Whether the button's interaction source is pressed. */
    readonly pressed: boolean;
    /** Whether the button has focus. */
    readonly focused: boolean;
    /** Whether the button's interaction source has visible focus. */
    readonly focusVisible: boolean;
    /** Whether the button's interaction source is hovered. */
    readonly hovered: boolean;
    /** Whether the button is disabled, by its prop or a disabled fieldset. */
    readonly disabled: boolean;
    /** Whether a press toggles the selected state. */
    readonly toggle: boolean;
    /** Whether a toggle button is selected. Always false for other buttons. */
    readonly selected: boolean;
    /** Ask for a toggle button's selected state, as a user action would. */
    readonly setSelected: (selected: boolean) => void;
    /** Toggle a toggle button's selected state, as a press would. */
    readonly toggleSelected: () => void;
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
