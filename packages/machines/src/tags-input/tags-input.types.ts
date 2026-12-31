import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export type Direction = "ltr" | "rtl";
export type TagsInputBlurBehavior = "add" | "clear";

export interface TagsInputElementIds {
    readonly root?: string | undefined;
    readonly input?: string | undefined;
    readonly hiddenInput?: string | undefined;
    readonly clearBtn?: string | undefined;
    readonly label?: string | undefined;
    readonly control?: string | undefined;
    readonly item?:
        | ((opts: { value: string; index: number }) => string)
        | undefined;
    readonly itemDeleteTrigger?:
        | ((opts: { value: string; index: number }) => string)
        | undefined;
    readonly itemInput?:
        | ((opts: { value: string; index: number }) => string)
        | undefined;
}

export interface TagsInputValueChangeDetails {
    readonly value: string[];
}

export interface TagsInputInputValueChangeDetails {
    readonly inputValue: string;
}

export interface TagsInputHighlightChangeDetails {
    readonly highlightedValue: string | null;
}

export interface TagsInputValidityChangeDetails {
    readonly reason: "rangeOverflow" | "invalidTag";
}

export interface TagsInputValidateArgs {
    readonly inputValue: string;
    readonly value: readonly string[];
}

export interface TagsInputDismissEvent {
    preventDefault(): void;
    readonly defaultPrevented: boolean;
}

export type TagsInputInteractOutsideHandlers = {
    readonly onPointerDownOutside?:
        | ((event: TagsInputDismissEvent) => void)
        | undefined;
    readonly onFocusOutside?:
        | ((event: TagsInputDismissEvent) => void)
        | undefined;
    readonly onInteractOutside?:
        | ((event: TagsInputDismissEvent) => void)
        | undefined;
    readonly onRequestDismiss?:
        | ((event: TagsInputDismissEvent) => void)
        | undefined;
    readonly persistentElements?: readonly (() => Element | null)[] | undefined;
};

export interface TagsInputTranslations {
    readonly deleteTagTriggerLabel?: ((value: string) => string) | undefined;
    readonly clearTriggerLabel?: string | undefined;
    readonly noTagsSelected?: string | undefined;
    readonly inputLabel?: ((count: number) => string) | undefined;
    readonly tagAdded?: ((value: string) => string) | undefined;
    readonly tagsPasted?: ((values: string[]) => string) | undefined;
    readonly tagEdited?: ((value: string) => string) | undefined;
    readonly tagUpdated?: ((value: string) => string) | undefined;
    readonly tagDeleted?: ((value: string) => string) | undefined;
    readonly tagSelected?: ((value: string) => string) | undefined;
}

export type TagsInputProps = TagsInputInteractOutsideHandlers & {
    readonly id: string;
    readonly ids?: TagsInputElementIds | undefined;
    readonly dir?: Direction | undefined;
    readonly value?: readonly string[] | undefined;
    readonly defaultValue?: readonly string[] | undefined;
    readonly onValueChange?:
        | ((details: TagsInputValueChangeDetails) => void)
        | undefined;
    readonly inputValue?: string | undefined;
    readonly defaultInputValue?: string | undefined;
    readonly onInputValueChange?:
        | ((details: TagsInputInputValueChangeDetails) => void)
        | undefined;
    readonly onHighlightChange?:
        | ((details: TagsInputHighlightChangeDetails) => void)
        | undefined;
    readonly onValueInvalid?:
        | ((details: TagsInputValidityChangeDetails) => void)
        | undefined;
    readonly disabled?: boolean | undefined;
    readonly invalid?: boolean | undefined;
    readonly required?: boolean | undefined;
    readonly readOnly?: boolean | undefined;
    readonly editable?: boolean | undefined;
    readonly autoFocus?: boolean | undefined;
    readonly allowOverflow?: boolean | undefined;
    readonly placeholder?: string | undefined;
    readonly name?: string | undefined;
    readonly form?: string | undefined;
    readonly max?: number | undefined;
    readonly maxLength?: number | undefined;
    readonly delimiter?: string | RegExp | null | undefined;
    readonly addOnPaste?: boolean | undefined;
    readonly allowDuplicates?: boolean | undefined;
    readonly blurBehavior?: TagsInputBlurBehavior | undefined;
    readonly sanitizeValue?: ((value: string) => string) | undefined;
    readonly validate?:
        | ((details: TagsInputValidateArgs) => boolean)
        | undefined;
    readonly translations?: TagsInputTranslations | undefined;
};

export type ResolvedTagsInputProps = TagsInputProps & {
    readonly dir: Direction;
    readonly disabled: boolean;
    readonly invalid: boolean;
    readonly required: boolean;
    readonly readOnly: boolean;
    readonly editable: boolean;
    readonly autoFocus: boolean;
    readonly allowOverflow: boolean;
    readonly max: number;
    readonly delimiter: string | RegExp | null;
    readonly addOnPaste: boolean;
    readonly allowDuplicates: boolean;
};

export type TagsInputContext = {
    value: readonly string[];
    inputValue: string;
    highlightedTagId: string | null;
    editedTagId: string | null;
    editedTagValue: string;
    focused: boolean;
    fieldsetDisabled: boolean;
};

export type TagsInputRefs = {
    initialValue: readonly string[];
};

export type TagsInputComputed = {
    readonly count: number;
    readonly empty: boolean;
    readonly isAtMax: boolean;
    readonly valueAsString: string;
};

export type TagsInputState =
    | "idle"
    | "focused:input"
    | "navigating:tag"
    | "editing:tag";

export type TagsInputEvent =
    | { readonly type: "INPUT.FOCUS" }
    | { readonly type: "ROOT.BLUR" }
    | { readonly type: "INPUT.CHANGE"; readonly value: string }
    | { readonly type: "INPUT.SET"; readonly value: string }
    | { readonly type: "INPUT.ENTER" }
    | { readonly type: "INPUT.BACKSPACE" }
    | { readonly type: "INPUT.DELETE" }
    | { readonly type: "INPUT.ARROW_LEFT" }
    | { readonly type: "INPUT.ARROW_RIGHT" }
    | { readonly type: "INPUT.HOME" }
    | { readonly type: "INPUT.END" }
    | { readonly type: "INPUT.ESCAPE" }
    | { readonly type: "INPUT.PASTE"; readonly value: string }
    | { readonly type: "TAG.CLICK"; readonly id: string }
    | {
          readonly type: "TAG.DBLCLICK";
          readonly id: string;
          readonly value: string;
      }
    | {
          readonly type: "TAG.DELETE";
          readonly index: number;
          readonly value?: string | undefined;
      }
    | { readonly type: "TAG.INPUT.CHANGE"; readonly value: string }
    | { readonly type: "TAG.INPUT.COMMIT" }
    | { readonly type: "TAG.INPUT.CANCEL" }
    | { readonly type: "VALUE.ADD"; readonly value: string }
    | { readonly type: "VALUE.SET"; readonly value: readonly string[] }
    | {
          readonly type: "VALUE.UPDATE";
          readonly index: number;
          readonly value: string;
      }
    | { readonly type: "VALUE.CLEAR"; readonly id?: string | undefined }
    | { readonly type: "INPUT.CLEAR" }
    | { readonly type: "HIGHLIGHT.RECONCILE" }
    | { readonly type: "FIELDSET.DISABLED_CHANGE"; readonly disabled: boolean }
    | { readonly type: "FORM.RESET" };

export interface TagsInputSchema extends MachineSchema {
    readonly props: ResolvedTagsInputProps;
    readonly state: TagsInputState;
    readonly context: TagsInputContext;
    readonly refs: TagsInputRefs;
    readonly computed: TagsInputComputed;
    readonly event: TagsInputEvent;
    readonly action: string;
    readonly guard: string;
}

export type TagsInputMachine = Machine<TagsInputSchema>;
export type TagsInputService = Service<TagsInputSchema>;

export interface TagsInputItemProps {
    readonly index: number;
    readonly value: string;
    readonly disabled?: boolean | undefined;
}

export interface TagsInputItemState {
    readonly id: string;
    readonly editing: boolean;
    readonly highlighted: boolean;
    readonly disabled: boolean;
}

export interface TagsInputApi {
    readonly empty: boolean;
    readonly atMax: boolean;
    readonly count: number;
    readonly value: readonly string[];
    readonly valueAsString: string;
    readonly inputValue: string;
    readonly focused: boolean;
    readonly editing: boolean;
    readonly highlightedTagId: string | null;
    readonly editedTagId: string | null;
    readonly editedTagValue: string;
    readonly disabled: boolean;
    readonly invalid: boolean;
    readonly required: boolean;
    readonly readOnly: boolean;
    readonly editable: boolean;
    readonly dir: Direction;
    readonly placeholder: string | undefined;
    readonly name: string | undefined;
    readonly form: string | undefined;
    readonly maxLength: number | undefined;
    readonly ids: {
        readonly root: string;
        readonly input: string;
        readonly hiddenInput: string;
        readonly clearBtn: string;
        readonly label: string;
        readonly control: string;
        item(opts: { value: string; index: number }): string;
        itemDeleteTrigger(opts: { value: string; index: number }): string;
        itemInput(opts: { value: string; index: number }): string;
    };
    getItemState(props: TagsInputItemProps): TagsInputItemState;
    getDeleteTagTriggerLabel(value: string): string;
    focus(): void;
    addValue(value: string): void;
    setValue(value: readonly string[]): void;
    clearValue(id?: string): void;
    setValueAtIndex(index: number, value: string): void;
    setInputValue(value: string): void;
    clearInputValue(): void;
}
