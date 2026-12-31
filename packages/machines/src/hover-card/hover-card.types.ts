import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";
import type { Placement, Timer } from "@pureform/fsm-host";

export type Direction = "ltr" | "rtl";

export interface HoverCardPositioningOptions {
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

export interface HoverCardElementIds {
    readonly trigger?: string | ((value: string) => string) | undefined;
    readonly positioner?: string | undefined;
    readonly content?: string | undefined;
    readonly arrow?: string | undefined;
    readonly arrowTip?: string | undefined;
}

export interface HoverCardOpenChangeDetails {
    readonly open: boolean;
}

export interface HoverCardTriggerValueChangeDetails {
    readonly value: string | null;
}

export interface HoverCardTriggerProps {
    readonly value?: string | undefined;
}

export interface HoverCardDismissEvent {
    preventDefault(): void;
    readonly defaultPrevented: boolean;
}

export type HoverCardProps = {
    readonly id?: string | undefined;
    readonly ids?: HoverCardElementIds | undefined;
    readonly dir?: Direction | undefined;
    readonly open?: boolean | undefined;
    readonly defaultOpen?: boolean | undefined;
    readonly onOpenChange?:
        | ((details: HoverCardOpenChangeDetails) => void)
        | undefined;
    readonly triggerValue?: string | null | undefined;
    readonly defaultTriggerValue?: string | null | undefined;
    readonly onTriggerValueChange?:
        | ((details: HoverCardTriggerValueChangeDetails) => void)
        | undefined;
    readonly openDelay?: number | undefined;
    readonly closeDelay?: number | undefined;
    readonly disabled?: boolean | undefined;
    readonly closeOnEscape?: boolean | undefined;
    readonly closeOnClick?: boolean | undefined;
    readonly closeOnInteractOutside?: boolean | undefined;
    readonly positioning?: HoverCardPositioningOptions | undefined;
    readonly onEscapeKeyDown?:
        | ((event: HoverCardDismissEvent) => void)
        | undefined;
    readonly onPointerDownOutside?:
        | ((event: HoverCardDismissEvent) => void)
        | undefined;
    readonly onFocusOutside?:
        | ((event: HoverCardDismissEvent) => void)
        | undefined;
    readonly onInteractOutside?:
        | ((event: HoverCardDismissEvent) => void)
        | undefined;
    readonly onRequestDismiss?:
        | ((event: HoverCardDismissEvent) => void)
        | undefined;
    readonly persistentElements?: readonly (() => unknown)[] | undefined;
    readonly "aria-label"?: string | undefined;
};

export type ResolvedHoverCardProps = HoverCardProps & {
    readonly id: string;
    readonly dir: Direction;
    readonly defaultOpen: boolean;
    readonly openDelay: number;
    readonly closeDelay: number;
    readonly disabled: boolean;
    readonly closeOnEscape: boolean;
    readonly closeOnInteractOutside: boolean;
    readonly positioning: HoverCardPositioningOptions;
};

export type HoverCardState = "closed" | "opening" | "open" | "closing";

export type HoverCardEvent =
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
    | { readonly type: "CONTENT.FOCUS" }
    | { readonly type: "BLUR" }
    | { readonly type: "ESCAPE" }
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

export interface HoverCardSchema extends MachineSchema {
    readonly props: ResolvedHoverCardProps;
    readonly state: HoverCardState;
    readonly tag: "open";
    readonly context: {
        currentPlacement: Placement;
        triggerValue: string | null;
    };
    readonly host: {
        readonly timer?: Timer;
    };
    readonly event: HoverCardEvent;
    readonly action:
        | "invokeOnOpen"
        | "invokeOnClose"
        | "toggleVisibility"
        | "closeIfDisabled"
        | "setCurrentPlacement"
        | "setTriggerValue";
    readonly guard:
        | "isOpenControlled"
        | "isNotDisabled"
        | "noOpenDelay"
        | "noCloseDelay"
        | "closeOnEscape";
    readonly effect: "waitForOpenDelay" | "waitForCloseDelay";
}

export type HoverCardMachine = Machine<HoverCardSchema>;
export type HoverCardService = Service<HoverCardSchema>;

export interface HoverCardApi {
    readonly open: boolean;
    readonly currentPlacement: Placement;
    readonly triggerValue: string | null;
    readonly setOpen: (open: boolean) => void;
    readonly setTriggerValue: (value: string | null) => void;
    readonly reposition: (
        options?: Partial<HoverCardPositioningOptions>,
    ) => void;
}
