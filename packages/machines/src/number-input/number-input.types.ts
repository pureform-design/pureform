import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export interface ValueChangeDetails {
    readonly value: string;
    readonly valueAsNumber: number;
}

export interface ValueInvalidDetails {
    readonly reason: "rangeUnderflow" | "rangeOverflow";
    readonly value: string;
    readonly valueAsNumber: number;
}

export interface FocusChangeDetails {
    readonly focused: boolean;
    readonly value: string;
    readonly valueAsNumber: number;
}

export interface NumberInputTranslations {
    readonly incrementLabel?: string | undefined;
    readonly decrementLabel?: string | undefined;
    readonly valueText?: ((value: string) => string) | undefined;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly label?: string | undefined;
    readonly input?: string | undefined;
    readonly control?: string | undefined;
    readonly valueText?: string | undefined;
    readonly incrementTrigger?: string | undefined;
    readonly decrementTrigger?: string | undefined;
    readonly scrubber?: string | undefined;
}

export type NumberInputProps = {
    readonly id: string;
    readonly dir?: "ltr" | "rtl" | undefined;
    readonly ids?: ElementIds | undefined;
    readonly locale?: string | undefined;
    readonly formatOptions?: Intl.NumberFormatOptions | undefined;
    readonly value?: string | undefined;
    readonly defaultValue?: string | undefined;
    readonly min?: number | undefined;
    readonly max?: number | undefined;
    readonly step?: number | undefined;
    readonly smallStep?: number | undefined;
    readonly largeStep?: number | undefined;
    readonly allowOverflow?: boolean | undefined;
    readonly clampValueOnBlur?: boolean | undefined;
    readonly allowMouseWheel?: boolean | undefined;
    readonly spinOnPress?: boolean | undefined;
    readonly focusInputOnChange?: boolean | undefined;
    readonly disabled?: boolean | undefined;
    readonly invalid?: boolean | undefined;
    readonly required?: boolean | undefined;
    readonly readOnly?: boolean | undefined;
    readonly name?: string | undefined;
    readonly form?: string | undefined;
    readonly inputMode?: "text" | "tel" | "numeric" | "decimal" | undefined;
    readonly pattern?: string | undefined;
    readonly translations?: NumberInputTranslations | undefined;
    readonly onValueChange?:
        | ((details: ValueChangeDetails) => void)
        | undefined;
    readonly onValueCommit?:
        | ((details: ValueChangeDetails) => void)
        | undefined;
    readonly onValueInvalid?:
        | ((details: ValueInvalidDetails) => void)
        | undefined;
    readonly onFocusChange?:
        | ((details: FocusChangeDetails) => void)
        | undefined;
    readonly onScrubStart?: ((details: ValueChangeDetails) => void) | undefined;
    readonly onScrubEnd?: ((details: ValueChangeDetails) => void) | undefined;
};

export type NumberInputContext = {
    value: string;
    hint: "increment" | "decrement" | null;
    fieldsetDisabled: boolean;
};

export type NumberInputRefs = {
    initialValue: string;
    focusedBeforeSpin: boolean;
    committedValue: string | null;
    scrubbedValue: string | null;
};

export type NumberInputState =
    | "idle"
    | "focused"
    | "before:spin"
    | "spinning"
    | "scrubbing";

export type NumberInputEvent =
    | { type: "FOCUS" }
    | { type: "INPUT.FOCUS" }
    | { type: "INPUT.BLUR" }
    | { type: "INPUT.COMMIT" }
    | { type: "INPUT.CHANGE"; value: string }
    | { type: "INPUT.INCREMENT"; step?: number | undefined }
    | { type: "INPUT.DECREMENT"; step?: number | undefined }
    | { type: "INPUT.WHEEL"; deltaY: number; preventDefault?: () => void }
    | { type: "INPUT.SET_MIN" }
    | { type: "INPUT.SET_MAX" }
    | {
          type: "TRIGGER.PRESS_DOWN";
          hint: "increment" | "decrement";
          pointerType?: string | undefined;
      }
    | {
          type: "TRIGGER.PRESS_UP";
          hint?: "increment" | "decrement" | undefined;
          pointerType?: string | undefined;
      }
    | { type: "SPIN.START" }
    | { type: "SCRUBBER.START" }
    | {
          type: "SCRUBBER.MOVE";
          delta: number;
          step?: number | undefined;
      }
    | { type: "SCRUBBER.END" }
    | { type: "VALUE.SET"; value: string | number }
    | { type: "VALUE.CLEAR" }
    | { type: "FIELDSET.DISABLED_CHANGE"; disabled: boolean }
    | { type: "FORM.RESET" };

export interface NumberInputSchema extends MachineSchema {
    state: NumberInputState;
    props: NumberInputProps;
    context: NumberInputContext;
    refs: NumberInputRefs;
    event: NumberInputEvent;
    action: string;
    guard: string;
    effect: string;
}

export type NumberInputMachine = Machine<NumberInputSchema>;
export type NumberInputService = Service<NumberInputSchema>;

export interface NumberInputApi {
    readonly focused: boolean;
    readonly scrubbing: boolean;
    readonly invalid: boolean;
    readonly empty: boolean;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly required: boolean;
    readonly value: string;
    readonly valueAsNumber: number;
    readonly valueText: string | undefined;
    readonly min: number;
    readonly max: number;
    readonly step: number;
    readonly smallStep: number;
    readonly largeStep: number;
    readonly isOutOfRange: boolean;
    readonly canIncrement: boolean;
    readonly canDecrement: boolean;
    readonly dir: "ltr" | "rtl";
    readonly locale: string;
    readonly rootId: string;
    readonly labelId: string;
    readonly controlId: string;
    readonly inputId: string;
    readonly valueTextId: string;
    readonly incrementTriggerId: string;
    readonly decrementTriggerId: string;
    readonly scrubberId: string;
    readonly focus: () => void;
    readonly setValue: (value: number | string) => void;
    readonly clearValue: () => void;
    readonly increment: (step?: number) => void;
    readonly decrement: (step?: number) => void;
    readonly setToMax: () => void;
    readonly setToMin: () => void;
}
