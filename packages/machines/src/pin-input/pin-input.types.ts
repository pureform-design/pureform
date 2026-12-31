import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";
import type { FormControl } from "@pureform/fsm-host";

export type Direction = "ltr" | "rtl";
export type PinInputType = "numeric" | "alphanumeric" | "alphabetic";
export type PinInputPart = "root" | "hiddenInput";
export type PinInputEffect = "trackFormControl";
export type PinInputHost = {
    readonly formControl?: FormControl;
};

export interface PinInputElementIds {
    readonly root?: string | undefined;
    readonly hiddenInput?: string | undefined;
    readonly label?: string | undefined;
    readonly control?: string | undefined;
    readonly input?: ((id: string) => string) | undefined;
}

export interface PinInputValueChangeDetails {
    readonly value: string[];
    readonly valueAsString: string;
}

export interface PinInputValueInvalidDetails {
    readonly value: string;
    readonly index: number;
}

export interface PinInputTranslations {
    readonly inputLabel?:
        | ((index: number, length: number) => string)
        | undefined;
}

export type PinInputProps = {
    readonly id: string;
    readonly ids?: PinInputElementIds | undefined;
    readonly dir?: Direction | undefined;
    readonly count?: number | undefined;
    readonly value?: readonly string[] | undefined;
    readonly defaultValue?: readonly string[] | undefined;
    readonly onValueChange?:
        | ((details: PinInputValueChangeDetails) => void)
        | undefined;
    readonly onValueComplete?:
        | ((details: PinInputValueChangeDetails) => void)
        | undefined;
    readonly onValueInvalid?:
        | ((details: PinInputValueInvalidDetails) => void)
        | undefined;
    readonly type?: PinInputType | undefined;
    readonly pattern?: string | undefined;
    readonly sanitizeValue?: ((value: string) => string) | undefined;
    readonly otp?: boolean | undefined;
    readonly mask?: boolean | undefined;
    readonly autoFocus?: boolean | undefined;
    readonly autoSubmit?: boolean | undefined;
    readonly blurOnComplete?: boolean | undefined;
    readonly selectOnFocus?: boolean | undefined;
    readonly placeholder?: string | undefined;
    readonly disabled?: boolean | undefined;
    readonly invalid?: boolean | undefined;
    readonly required?: boolean | undefined;
    readonly readOnly?: boolean | undefined;
    readonly name?: string | undefined;
    readonly form?: string | undefined;
    readonly translations?: PinInputTranslations | undefined;
};

export type ResolvedPinInputProps = PinInputProps & {
    readonly dir: Direction;
    readonly count: number;
    readonly type: PinInputType;
    readonly otp: boolean;
    readonly mask: boolean;
    readonly autoFocus: boolean;
    readonly autoSubmit: boolean;
    readonly blurOnComplete: boolean;
    readonly selectOnFocus: boolean;
    readonly placeholder: string;
    readonly disabled: boolean;
    readonly invalid: boolean;
    readonly required: boolean;
    readonly readOnly: boolean;
};

export type PinInputContext = {
    value: readonly string[];
    focusedIndex: number;
    fieldsetDisabled: boolean;
};

export type PinInputComputed = {
    readonly items: readonly number[];
    readonly normalizedValue: readonly string[];
    readonly valueAsString: string;
    readonly isValueComplete: boolean;
    readonly filledValueLength: number;
    readonly isDisabled: boolean;
};

export type PinInputState = "idle" | "focused";

export type PinInputEvent =
    | { readonly type: "INPUT.FOCUS"; readonly index: number }
    | { readonly type: "INPUT.BLUR" }
    | {
          readonly type: "INPUT.CHANGE";
          readonly index: number;
          readonly value: string;
      }
    | {
          readonly type: "INPUT.PASTE";
          readonly index: number;
          readonly value: string;
      }
    | { readonly type: "INPUT.BACKSPACE"; readonly index: number }
    | { readonly type: "INPUT.DELETE"; readonly index: number }
    | { readonly type: "INPUT.ARROW_LEFT"; readonly index: number }
    | { readonly type: "INPUT.ARROW_RIGHT"; readonly index: number }
    | { readonly type: "INPUT.HOME" }
    | { readonly type: "INPUT.END" }
    | { readonly type: "VALUE.SET"; readonly value: readonly string[] }
    | {
          readonly type: "VALUE.SET_AT_INDEX";
          readonly index: number;
          readonly value: string;
      }
    | { readonly type: "VALUE.CLEAR" }
    | { readonly type: "FOCUS" }
    | {
          readonly type: "FIELDSET.DISABLED_CHANGE";
          readonly disabled: boolean;
      }
    | { readonly type: "FORM.RESET" };

export interface PinInputSchema extends MachineSchema {
    readonly props: ResolvedPinInputProps;
    readonly state: PinInputState;
    readonly context: PinInputContext;
    readonly computed: PinInputComputed;
    readonly event: PinInputEvent;
    readonly part: PinInputPart;
    readonly effect: PinInputEffect;
    readonly host: PinInputHost;
    readonly action: string;
    readonly guard: string;
}

export type PinInputMachine = Machine<PinInputSchema>;
export type PinInputService = Service<PinInputSchema>;

export interface PinInputApi {
    readonly items: readonly number[];
    readonly value: readonly string[];
    readonly valueAsString: string;
    readonly complete: boolean;
    readonly focusedIndex: number;
    readonly count: number;
    readonly dir: Direction;
    readonly type: PinInputType;
    readonly pattern: string | undefined;
    readonly otp: boolean;
    readonly mask: boolean;
    readonly autoFocus: boolean;
    readonly autoSubmit: boolean;
    readonly selectOnFocus: boolean;
    readonly blurOnComplete: boolean;
    readonly placeholder: string;
    readonly disabled: boolean;
    readonly invalid: boolean;
    readonly required: boolean;
    readonly readOnly: boolean;
    readonly name: string | undefined;
    readonly form: string | undefined;
    readonly ids: {
        readonly root: string;
        readonly hiddenInput: string;
        readonly label: string;
        readonly control: string;
        input(index: number): string;
    };
    getInputLabel(index: number): string;
    setValue(value: readonly string[]): void;
    clearValue(): void;
    setValueAtIndex(index: number, value: string): void;
    focus(): void;
}
