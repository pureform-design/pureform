import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export type Direction = "ltr" | "rtl";
export type DialogRole = "dialog" | "alertdialog";

export interface DialogElementIds {
    readonly trigger?: string | ((value: string) => string) | undefined;
    readonly backdrop?: string | undefined;
    readonly positioner?: string | undefined;
    readonly content?: string | undefined;
    readonly title?: string | undefined;
    readonly description?: string | undefined;
    readonly closeTrigger?: string | undefined;
}

export interface DialogOpenChangeDetails {
    readonly open: boolean;
}

export interface DialogTriggerValueChangeDetails {
    readonly value: string | null;
}

export interface DialogTriggerProps {
    readonly value?: string | undefined;
}

export interface DialogDismissEvent {
    preventDefault(): void;
    readonly defaultPrevented: boolean;
}

export type DialogProps = {
    readonly id?: string | undefined;
    readonly ids?: DialogElementIds | undefined;
    readonly dir?: Direction | undefined;
    readonly open?: boolean | undefined;
    readonly defaultOpen?: boolean | undefined;
    readonly onOpenChange?:
        | ((details: DialogOpenChangeDetails) => void)
        | undefined;
    readonly triggerValue?: string | null | undefined;
    readonly defaultTriggerValue?: string | null | undefined;
    readonly onTriggerValueChange?:
        | ((details: DialogTriggerValueChangeDetails) => void)
        | undefined;
    readonly modal?: boolean | undefined;
    readonly role?: DialogRole | undefined;
    readonly trapFocus?: boolean | undefined;
    readonly preventScroll?: boolean | undefined;
    readonly restoreFocus?: boolean | undefined;
    readonly closeOnEscape?: boolean | undefined;
    readonly closeOnInteractOutside?: boolean | undefined;
    readonly onEscapeKeyDown?:
        | ((event: DialogDismissEvent) => void)
        | undefined;
    readonly onPointerDownOutside?:
        | ((event: DialogDismissEvent) => void)
        | undefined;
    readonly onFocusOutside?: ((event: DialogDismissEvent) => void) | undefined;
    readonly onInteractOutside?:
        | ((event: DialogDismissEvent) => void)
        | undefined;
    readonly onRequestDismiss?:
        | ((event: DialogDismissEvent) => void)
        | undefined;
    readonly persistentElements?: readonly (() => unknown)[] | undefined;
    readonly initialFocusEl?: (() => unknown) | undefined;
    readonly finalFocusEl?: (() => unknown) | undefined;
    readonly "aria-label"?: string | undefined;
};

export type ResolvedDialogProps = DialogProps & {
    readonly id: string;
    readonly dir: Direction;
    readonly defaultOpen: boolean;
    readonly modal: boolean;
    readonly role: DialogRole;
    readonly trapFocus: boolean;
    readonly preventScroll: boolean;
    readonly restoreFocus: boolean;
    readonly closeOnEscape: boolean;
    readonly closeOnInteractOutside: boolean;
};

export type DialogState = "open" | "closed";

export type DialogEvent =
    | { readonly type: "OPEN"; readonly value?: string | null | undefined }
    | { readonly type: "CLOSE"; readonly restoreFocus?: boolean | undefined }
    | { readonly type: "TOGGLE"; readonly value?: string | null | undefined }
    | {
          readonly type: "TRIGGER_VALUE.SET";
          readonly value: string | null;
      }
    | { readonly type: "CONTROLLED.OPEN" }
    | { readonly type: "CONTROLLED.CLOSE" };

export interface DialogSchema extends MachineSchema {
    readonly props: ResolvedDialogProps;
    readonly state: DialogState;
    readonly tag: "open";
    readonly context: {
        triggerValue: string | null;
    };
    readonly event: DialogEvent;
    readonly action:
        | "invokeOnOpen"
        | "invokeOnClose"
        | "toggleVisibility"
        | "setTriggerValue";
    readonly guard: "isOpenControlled" | "isDifferentTriggerValue";
}

export type DialogMachine = Machine<DialogSchema>;
export type DialogService = Service<DialogSchema>;

export interface DialogApi {
    readonly open: boolean;
    readonly modal: boolean;
    readonly role: DialogRole;
    readonly triggerValue: string | null;
    readonly setOpen: (open: boolean) => void;
    readonly setTriggerValue: (value: string | null) => void;
    readonly openDialog: () => void;
    readonly closeDialog: () => void;
}
