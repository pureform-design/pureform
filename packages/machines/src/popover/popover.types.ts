import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";
import type { Placement } from "@pureform/fsm-host";

export type Direction = "ltr" | "rtl";

export interface PopoverPositioningOptions {
    readonly placement?: Placement | undefined;
    readonly strategy?: "absolute" | "fixed" | undefined;
    readonly gutter?: number | undefined;
    readonly offset?:
        | { readonly mainAxis?: number; readonly crossAxis?: number }
        | undefined;
    readonly flip?: boolean | readonly Placement[] | undefined;
    readonly shift?: number | boolean | undefined;
    readonly sameWidth?: boolean | undefined;
    readonly fitViewport?: boolean | undefined;
    readonly overflowPadding?: number | undefined;
}

export interface PopoverElementIds {
    readonly anchor?: string | undefined;
    readonly trigger?: string | ((value: string) => string) | undefined;
    readonly positioner?: string | undefined;
    readonly content?: string | undefined;
    readonly title?: string | undefined;
    readonly description?: string | undefined;
    readonly closeTrigger?: string | undefined;
    readonly arrow?: string | undefined;
    readonly arrowTip?: string | undefined;
}

export interface PopoverTranslations {
    readonly closeTriggerLabel?: string | undefined;
}

export interface PopoverOpenChangeDetails {
    readonly open: boolean;
}

export interface PopoverTriggerValueChangeDetails {
    readonly value: string | null;
}

export interface PopoverTriggerProps {
    readonly value?: string | undefined;
}

export interface PopoverDismissEvent {
    preventDefault(): void;
    readonly defaultPrevented: boolean;
}

export type PopoverProps = {
    readonly id?: string | undefined;
    readonly ids?: PopoverElementIds | undefined;
    readonly dir?: Direction | undefined;
    readonly open?: boolean | undefined;
    readonly defaultOpen?: boolean | undefined;
    readonly onOpenChange?:
        | ((details: PopoverOpenChangeDetails) => void)
        | undefined;
    readonly triggerValue?: string | null | undefined;
    readonly defaultTriggerValue?: string | null | undefined;
    readonly onTriggerValueChange?:
        | ((details: PopoverTriggerValueChangeDetails) => void)
        | undefined;
    readonly modal?: boolean | undefined;
    readonly portalled?: boolean | undefined;
    readonly autoFocus?: boolean | undefined;
    readonly restoreFocus?: boolean | undefined;
    readonly closeOnEscape?: boolean | undefined;
    readonly closeOnInteractOutside?: boolean | undefined;
    readonly positioning?: PopoverPositioningOptions | undefined;
    readonly translations?: PopoverTranslations | undefined;
    readonly initialFocusEl?: (() => unknown) | undefined;
    readonly finalFocusEl?: (() => unknown) | undefined;
    readonly onEscapeKeyDown?:
        | ((event: PopoverDismissEvent) => void)
        | undefined;
    readonly onPointerDownOutside?:
        | ((event: PopoverDismissEvent) => void)
        | undefined;
    readonly onFocusOutside?:
        | ((event: PopoverDismissEvent) => void)
        | undefined;
    readonly onInteractOutside?:
        | ((event: PopoverDismissEvent) => void)
        | undefined;
    readonly onRequestDismiss?:
        | ((event: PopoverDismissEvent) => void)
        | undefined;
    readonly persistentElements?: readonly (() => unknown)[] | undefined;
};

export type ResolvedPopoverProps = PopoverProps & {
    readonly id: string;
    readonly dir: Direction;
    readonly defaultOpen: boolean;
    readonly modal: boolean;
    readonly portalled: boolean;
    readonly autoFocus: boolean;
    readonly restoreFocus: boolean;
    readonly closeOnEscape: boolean;
    readonly closeOnInteractOutside: boolean;
    readonly positioning: PopoverPositioningOptions;
};

export type PopoverState = "open" | "closed";

export type PopoverEvent =
    | { readonly type: "OPEN"; readonly value?: string | null | undefined }
    | { readonly type: "CLOSE"; readonly restoreFocus?: boolean | undefined }
    | { readonly type: "TOGGLE"; readonly value?: string | null | undefined }
    | {
          readonly type: "TRIGGER_VALUE.SET";
          readonly value: string | null;
      }
    | { readonly type: "CONTROLLED.OPEN" }
    | { readonly type: "CONTROLLED.CLOSE" }
    | {
          readonly type: "POSITIONING.SET";
          readonly placement: Placement;
      };

export interface PopoverSchema extends MachineSchema {
    readonly props: ResolvedPopoverProps;
    readonly state: PopoverState;
    readonly tag: "open";
    readonly context: {
        currentPlacement: Placement;
        skipRestoreFocus: boolean;
        triggerValue: string | null;
    };
    readonly event: PopoverEvent;
    readonly action:
        | "invokeOnOpen"
        | "invokeOnClose"
        | "toggleVisibility"
        | "setSkipRestoreFocus"
        | "clearSkipRestoreFocus"
        | "setCurrentPlacement"
        | "setTriggerValue";
    readonly guard: "isOpenControlled" | "isDifferentTriggerValue";
}

export type PopoverMachine = Machine<PopoverSchema>;
export type PopoverService = Service<PopoverSchema>;

export interface PopoverApi {
    readonly open: boolean;
    readonly modal: boolean;
    readonly portalled: boolean;
    readonly currentPlacement: Placement;
    readonly triggerValue: string | null;
    readonly setOpen: (open: boolean) => void;
    readonly setTriggerValue: (value: string | null) => void;
    readonly reposition: (options?: Partial<PopoverPositioningOptions>) => void;
    readonly close: (options?: { restoreFocus?: boolean }) => void;
}
