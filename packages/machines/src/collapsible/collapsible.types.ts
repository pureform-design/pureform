import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export type Direction = "ltr" | "rtl";
export type CollapsibleState = "closed" | "open" | "closing";

export interface CollapsibleElementIds {
    readonly root?: string | undefined;
    readonly trigger?: string | undefined;
    readonly content?: string | undefined;
}

export interface OpenChangeDetails {
    readonly open: boolean;
}

export interface CollapsibleSize {
    readonly width: number;
    readonly height: number;
}

export type CollapsibleProps = {
    readonly id: string;
    readonly dir?: Direction | undefined;
    readonly ids?: CollapsibleElementIds | undefined;
    readonly open?: boolean | undefined;
    readonly defaultOpen?: boolean | undefined;
    readonly disabled?: boolean | undefined;
    readonly collapsible?: boolean | undefined;
    readonly collapsedHeight?: number | string | undefined;
    readonly collapsedWidth?: number | string | undefined;
    readonly trackTabbableElements?: boolean | undefined;
    readonly onOpenChange?: ((details: OpenChangeDetails) => void) | undefined;
    readonly onExitComplete?: (() => void) | undefined;
};

export type ResolvedCollapsibleProps = {
    readonly id: string;
    readonly dir: Direction;
    readonly ids: CollapsibleElementIds;
    readonly open: boolean | undefined;
    readonly defaultOpen: boolean;
    readonly disabled: boolean;
    readonly collapsible: boolean;
    readonly collapsedHeight: number | string | undefined;
    readonly collapsedWidth: number | string | undefined;
    readonly trackTabbableElements: boolean;
    readonly onOpenChange: ((details: OpenChangeDetails) => void) | undefined;
    readonly onExitComplete: (() => void) | undefined;
};

export type CollapsibleContext = {
    size: CollapsibleSize;
    initial: boolean;
    measureRequested: number;
};

export type CollapsibleComputed = {
    readonly hasCollapsedSize: boolean;
};

export type CollapsibleEvent =
    | { readonly type: "OPEN" }
    | { readonly type: "CLOSE" }
    | { readonly type: "TOGGLE" }
    | { readonly type: "CONTROLLED.OPEN" }
    | { readonly type: "CONTROLLED.CLOSE" }
    | { readonly type: "ANIMATION.END" }
    | {
          readonly type: "SIZE.MEASURE";
          readonly width: number;
          readonly height: number;
      }
    | { readonly type: "MEASURE" };

export interface CollapsibleSchema extends MachineSchema {
    readonly props: ResolvedCollapsibleProps;
    readonly state: CollapsibleState;
    readonly context: CollapsibleContext;
    readonly computed: CollapsibleComputed;
    readonly event: CollapsibleEvent;
    readonly action: string;
    readonly guard: string;
    readonly effect: never;
}

export type CollapsibleMachine = Machine<CollapsibleSchema>;
export type CollapsibleService = Service<CollapsibleSchema>;

export interface CollapsibleApi {
    readonly open: boolean;
    readonly visible: boolean;
    readonly disabled: boolean;
    readonly collapsible: boolean;
    readonly state: CollapsibleState;
    readonly size: CollapsibleSize;
    readonly initial: boolean;
    readonly collapsedHeight: number | string | undefined;
    readonly collapsedWidth: number | string | undefined;
    readonly trackTabbableElements: boolean;
    readonly dir: Direction;
    readonly ids: {
        readonly root: string;
        readonly trigger: string;
        readonly content: string;
    };
    setOpen(open: boolean): void;
    measureSize(size?: CollapsibleSize): void;
}
