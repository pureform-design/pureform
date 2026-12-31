import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export interface ValueChangeDetails {
    readonly value: string[];
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly item?: ((value: string) => string) | undefined;
}

export interface ItemProps {
    readonly value: string;
    readonly disabled?: boolean | undefined;
}

export interface ItemState {
    readonly id: string;
    readonly pressed: boolean;
    readonly disabled: boolean;
    readonly focused: boolean;
}

export type ButtonGroupProps = {
    readonly id?: string | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    readonly ids?: ElementIds | undefined;
    /** Controlled selected values. */
    readonly value?: string[] | undefined;
    /** Initial selected values when uncontrolled. @default [] */
    readonly defaultValue?: string[] | undefined;
    /** Called when the selected values change. */
    readonly onValueChange?:
        | ((details: ValueChangeDetails) => void)
        | undefined;
    /** Whether multiple items can be selected at once. @default false */
    readonly multiple?: boolean | undefined;
    /** Whether the last selected item can be deselected. @default true */
    readonly deselectable?: boolean | undefined;
    /** Whether the whole group is disabled. @default false */
    readonly disabled?: boolean | undefined;
    /** Whether arrow-key roving tabindex is enabled. @default true */
    readonly rovingFocus?: boolean | undefined;
    /** Whether arrow-key focus wraps around. @default true */
    readonly loopFocus?: boolean | undefined;
    /** Layout orientation for arrow-key navigation. @default "horizontal" */
    readonly orientation?: "horizontal" | "vertical" | undefined;
    /** Whether the button group is rendered inside a toolbar (delegating roving tabindex to the toolbar). @default false */
    readonly isWithinToolbar?: boolean | undefined;
};

export type ResolvedButtonGroupProps = ButtonGroupProps & {
    readonly id: string;
    readonly dir: "ltr" | "rtl";
    readonly defaultValue: string[];
    readonly multiple: boolean;
    readonly deselectable: boolean;
    readonly disabled: boolean;
    readonly rovingFocus: boolean;
    readonly loopFocus: boolean;
    readonly orientation: "horizontal" | "vertical";
    readonly isWithinToolbar: boolean;
};

export type ButtonGroupEvent =
    | { readonly type: "VALUE.SET"; readonly value: string[] }
    | {
          readonly type: "VALUE.TOGGLE";
          readonly value: string;
          readonly disabled?: boolean | undefined;
      }
    | { readonly type: "ITEM.FOCUS"; readonly value: string }
    | { readonly type: "ITEM.BLUR"; readonly value?: string | undefined }
    | {
          readonly type: "ITEM.DISABLED";
          readonly value: string;
          readonly disabled: boolean;
      };

export type ButtonGroupContext = {
    value: string[];
    focusedValue: string | null;
    disabledValues: string[];
};

export type ButtonGroupRefs = Record<string, never>;
export type ButtonGroupComputed = Record<string, never>;
export type ButtonGroupHost = Record<string, never>;
export type ButtonGroupPart = "root";

export interface ButtonGroupSchema extends MachineSchema {
    readonly state: "idle";
    readonly part: ButtonGroupPart;
    readonly props: ResolvedButtonGroupProps;
    readonly context: ButtonGroupContext;
    readonly refs: ButtonGroupRefs;
    readonly computed: ButtonGroupComputed;
    readonly event: ButtonGroupEvent;
    readonly host: ButtonGroupHost;
}

export type ButtonGroupService = Service<ButtonGroupSchema>;
export type ButtonGroupMachine = Machine<ButtonGroupSchema>;

/** Platform-agnostic button-group / toggle-group API. */
export interface ButtonGroupApi {
    readonly value: string[];
    readonly disabled: boolean;
    readonly multiple: boolean;
    readonly deselectable: boolean;
    readonly orientation: "horizontal" | "vertical";
    readonly rovingFocus: boolean;
    readonly loopFocus: boolean;
    readonly isWithinToolbar: boolean;
    readonly focusedValue: string | null;
    readonly setValue: (value: string[]) => void;
    readonly toggleValue: (value: string, disabled?: boolean) => void;
    readonly focusItem: (value: string) => void;
    readonly blurItem: (value?: string) => void;
    readonly getItemState: (item: ItemProps) => ItemState;
}
