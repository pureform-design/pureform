import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";
import type { Placement, Timer } from "@pureform/fsm-host";

export type Direction = "ltr" | "rtl";

export interface TooltipPositioningOptions {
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

export interface TooltipElementIds {
    readonly trigger?: string | ((value: string) => string) | undefined;
    readonly positioner?: string | undefined;
    readonly content?: string | undefined;
    readonly arrow?: string | undefined;
    readonly arrowTip?: string | undefined;
}

export interface TooltipOpenChangeDetails {
    readonly open: boolean;
}

export interface TooltipTriggerValueChangeDetails {
    readonly value: string | null;
}

export interface TooltipTriggerProps {
    readonly value?: string | undefined;
}

export type TooltipProps = {
    readonly id?: string | undefined;
    readonly ids?: TooltipElementIds | undefined;
    readonly dir?: Direction | undefined;
    readonly open?: boolean | undefined;
    readonly defaultOpen?: boolean | undefined;
    readonly onOpenChange?:
        | ((details: TooltipOpenChangeDetails) => void)
        | undefined;
    readonly triggerValue?: string | null | undefined;
    readonly defaultTriggerValue?: string | null | undefined;
    readonly onTriggerValueChange?:
        | ((details: TooltipTriggerValueChangeDetails) => void)
        | undefined;
    readonly openDelay?: number | undefined;
    readonly closeDelay?: number | undefined;
    readonly disabled?: boolean | undefined;
    readonly interactive?: boolean | undefined;
    readonly closeOnEscape?: boolean | undefined;
    readonly closeOnClick?: boolean | undefined;
    readonly closeOnPointerDown?: boolean | undefined;
    readonly closeOnScroll?: boolean | undefined;
    readonly positioning?: TooltipPositioningOptions | undefined;
    readonly "aria-label"?: string | undefined;
};

export type ResolvedTooltipProps = TooltipProps & {
    readonly id: string;
    readonly dir: Direction;
    readonly defaultOpen: boolean;
    readonly openDelay: number;
    readonly closeDelay: number;
    readonly disabled: boolean;
    readonly interactive: boolean;
    readonly closeOnEscape: boolean;
    readonly closeOnClick: boolean;
    readonly closeOnPointerDown: boolean;
    readonly closeOnScroll: boolean;
    readonly positioning: TooltipPositioningOptions;
};

export type TooltipState = "closed" | "opening" | "open" | "closing";

export type TooltipEvent =
    | { readonly type: "OPEN"; readonly value?: string | null | undefined }
    | { readonly type: "CLOSE" }
    | {
          readonly type: "POINTER_ENTER";
          readonly value?: string | null | undefined;
      }
    | { readonly type: "POINTER_LEAVE" }
    | { readonly type: "CONTENT.POINTER_ENTER" }
    | { readonly type: "CONTENT.POINTER_LEAVE" }
    | { readonly type: "FOCUS"; readonly value?: string | null | undefined }
    | { readonly type: "BLUR" }
    | { readonly type: "CLICK" }
    | { readonly type: "POINTER_DOWN" }
    | { readonly type: "ESCAPE" }
    | { readonly type: "SCROLL" }
    | { readonly type: "TIMER.OPEN" }
    | { readonly type: "TIMER.CLOSE" }
    | { readonly type: "CONTROLLED.OPEN" }
    | { readonly type: "CONTROLLED.CLOSE" }
    | {
          readonly type: "TRIGGER_VALUE.SET";
          readonly value: string | null;
      }
    | {
          readonly type: "POSITIONING.SET";
          readonly placement: Placement;
      };

export interface TooltipSchema extends MachineSchema {
    readonly props: ResolvedTooltipProps;
    readonly state: TooltipState;
    readonly tag: "open";
    readonly context: {
        currentPlacement: Placement;
        triggerValue: string | null;
    };
    readonly host: {
        readonly timer?: Timer;
    };
    readonly event: TooltipEvent;
    readonly action:
        | "invokeOnOpen"
        | "invokeOnClose"
        | "toggleVisibility"
        | "closeIfDisabled"
        | "setGlobalActive"
        | "clearGlobalActive"
        | "setCurrentPlacement"
        | "setTriggerValue";
    readonly guard:
        | "isOpenControlled"
        | "isNotDisabled"
        | "noOpenDelay"
        | "noCloseDelay"
        | "closeOnClick"
        | "closeOnPointerDown"
        | "closeOnEscape"
        | "closeOnScroll"
        | "isInteractive";
    readonly effect:
        | "waitForOpenDelay"
        | "waitForCloseDelay"
        | "subscribeGlobalStore";
}

export type TooltipMachine = Machine<TooltipSchema>;
export type TooltipService = Service<TooltipSchema>;

export interface TooltipApi {
    readonly open: boolean;
    readonly currentPlacement: Placement;
    readonly triggerValue: string | null;
    readonly setOpen: (open: boolean) => void;
    readonly setTriggerValue: (value: string | null) => void;
    readonly reposition: (options?: Partial<TooltipPositioningOptions>) => void;
    readonly openTooltip: () => void;
    readonly closeTooltip: () => void;
}
