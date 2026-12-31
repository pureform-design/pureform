import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";
import type { Focus, FormControl } from "@pureform/fsm-host";

export interface ValueChangeDetails {
    readonly value: string;
}

export interface VisibilityChangeDetails {
    readonly visible: boolean;
}

export interface TextFieldTranslations {
    readonly visibilityTrigger?: ((visible: boolean) => string) | undefined;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly input?: string | undefined;
    readonly label?: string | undefined;
    readonly supportingText?: string | undefined;
    readonly counter?: string | undefined;
    readonly visibilityTrigger?: string | undefined;
}

/** How the field decides it's invalid besides `invalid` and `error`: `"native"` lets the input's
 *  own constraints (`required`, `pattern`, `minLength`, …) decide, once the user has changed the
 *  value or tried to submit, as `:user-invalid` does. */
export type ValidateMode = "native";

export type TextFieldProps = {
    readonly id?: string | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    /** The ids of the elements in the text field. Useful for composition. */
    readonly ids?: ElementIds | undefined;
    /** The controlled value. */
    readonly value?: string | undefined;
    /** The value the field starts with, and resets to, when `value` isn't controlled. */
    readonly defaultValue?: string | undefined;
    /** Called when the user changes the value, with the value it asks for. */
    readonly onValueChange?:
        | ((details: ValueChangeDetails) => void)
        | undefined;
    /** A disabled fieldset around the input disables it too. */
    readonly disabled?: boolean | undefined;
    readonly readOnly?: boolean | undefined;
    readonly required?: boolean | undefined;
    /** Marks the field invalid (`aria-invalid`); nothing else changes. */
    readonly invalid?: boolean | undefined;
    /** An error message: marks the field invalid, is the supporting text's, and is the input's
     *  custom validity, so the browser blocks submitting. */
    readonly error?: string | undefined;
    /** Let the native constraints decide whether the field is invalid. */
    readonly validate?: ValidateMode | undefined;
    /** The input's placeholder. The label floats while the placeholder isn't shown, so an empty
     *  field needs one: a single space by default. */
    readonly placeholder?: string | undefined;
    /** The name the input submits its value under. */
    readonly name?: string | undefined;
    /** The id of the form the input belongs to, for a field outside it. */
    readonly form?: string | undefined;
    /** The most characters the counter allows. The counter shows `count / counterMax`, and a
     *  longer value marks the field invalid. */
    readonly counterMax?: number | undefined;
    /** A secure (password) field: the text is hidden until the visibility toggle reveals it. */
    readonly secure?: boolean | undefined;
    /** Whether the secure field's text is visible (controlled). */
    readonly visible?: boolean | undefined;
    /** Initial visibility for a secure field when uncontrolled. @default false */
    readonly defaultVisible?: boolean | undefined;
    /** Called when visibility changes for a secure field. */
    readonly onVisibilityChange?:
        | ((details: VisibilityChangeDetails) => void)
        | undefined;
    /** When true, ensures a secure field starts masked on mount (even if `defaultVisible` is true). */
    readonly maskedForMount?: boolean | undefined;
    /** When true, emits password-manager ignore attributes on the input. */
    readonly ignorePasswordManagers?: boolean | undefined;
    /** The input's `autoComplete` attribute. Defaults to `"current-password"` when `secure` is true. */
    readonly autoComplete?: string | undefined;
    /** Localized labels for interactive parts. */
    readonly translations?: TextFieldTranslations | undefined;
    /** The visibility toggle's accessible name. @default "Show password" */
    readonly revealLabel?: string | undefined;
};

export type ResolvedTextFieldProps = TextFieldProps & {
    readonly id: string;
    readonly defaultValue: string;
    readonly defaultVisible: boolean;
    readonly placeholder: string;
    readonly revealLabel: string;
};

export type TextFieldEvent =
    | { readonly type: "FOCUS" }
    | { readonly type: "BLUR" }
    | { readonly type: "VALUE.SET"; readonly value: string }
    | { readonly type: "REVEALED.SET"; readonly revealed: boolean }
    | { readonly type: "VISIBILITY.TOGGLE" }
    | { readonly type: "RESET"; readonly value: string }
    | { readonly type: "COMMIT" }
    | { readonly type: "INVALID" }
    | { readonly type: "VALIDITY.SYNC"; readonly validationMessage: string };

export type TextFieldContext = {
    value: string;
    fieldsetDisabled: boolean;
    /** The user changed the value or tried to submit: native validation shows from now. */
    interacted: boolean;
    /** The input's `validationMessage`, synced by the platform driver. */
    validationMessage: string;
    /** A secure field shows its text. */
    revealed: boolean;
};

export type TextFieldComputed = {
    readonly disabled: boolean;
    readonly filled: boolean;
    readonly invalid: boolean;
    readonly errorText: string | undefined;
    readonly overflow: boolean;
};

export type TextFieldHost = {
    readonly formControl?: FormControl;
    readonly focus?: Focus;
};

export type TextFieldAction =
    | "setValue"
    | "setRevealed"
    | "toggleVisible"
    | "markInteracted"
    | "clearInteracted"
    | "setValidationMessage";

export type TextFieldEffect = "trackFormControl" | "enforceMaskedForMount";

export interface TextFieldSchema extends MachineSchema {
    readonly state: "idle" | "focused";
    readonly part: "input";
    readonly action: TextFieldAction;
    readonly effect: TextFieldEffect;
    readonly props: ResolvedTextFieldProps;
    readonly context: TextFieldContext;
    readonly refs: Record<string, never>;
    readonly computed: TextFieldComputed;
    readonly event: TextFieldEvent;
    readonly host: TextFieldHost;
}

export type TextFieldService = Service<TextFieldSchema>;
export type TextFieldMachine = Machine<TextFieldSchema>;

export interface TextFieldApi {
    readonly value: string;
    readonly focused: boolean;
    /** Whether the field holds a value, which floats the label. */
    readonly filled: boolean;
    readonly disabled: boolean;
    /** `invalid`, an `error`, or a native constraint the user broke under `validate="native"`. */
    readonly invalid: boolean;
    /** The message the supporting text shows instead of its own: `error`, or the browser's
     *  `validationMessage` under `validate="native"`. */
    readonly errorText: string | undefined;
    /** What the counter shows, `"3 / 20"`, or `undefined` without `counterMax`. */
    readonly counterText: string | undefined;
    /** The value is longer than `counterMax`. */
    readonly overflow: boolean;
    /** A secure field shows its text. */
    readonly revealed: boolean;
    /** Alias of `revealed`: whether a secure field's text is visible. */
    readonly visible: boolean;
    readonly setRevealed: (revealed: boolean) => void;
    readonly setVisible: (visible: boolean) => void;
    readonly toggleVisible: () => void;
    readonly setValue: (value: string) => void;
    /** Puts the value back after a form reset, and forgets the user's interaction. */
    readonly reset: (value: string) => void;
    readonly focus: () => void;
    readonly commit: () => void;
    readonly markInvalid: () => void;
    readonly syncValidity: (validationMessage: string) => void;
}
