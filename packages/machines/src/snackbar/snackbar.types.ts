import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";
import type { Timer } from "@pureform/fsm-host";

/** Why the snackbar opens or closes: the app asked (`"open"`, as `setOpen` does), its time ran
 *  out, the user chose the action or the close button, or pressed Escape in it. */
export type OpenChangeReason =
    | "open"
    | "timeout"
    | "action"
    | "close"
    | "escape";

export interface OpenChangeDetails {
    readonly open: boolean;
    readonly reason: OpenChangeReason;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly supportingText?: string | undefined;
    readonly action?: string | undefined;
    readonly close?: string | undefined;
}

export type SnackbarProps = {
    readonly id?: string | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    /** The ids of the elements in the snackbar. Useful for composition. */
    readonly ids?: ElementIds | undefined;
    /** The controlled open state. */
    readonly open?: boolean | undefined;
    /** The open state it starts with, when `open` isn't controlled. @default false */
    readonly defaultOpen?: boolean | undefined;
    /** Called when the snackbar asks to open or close, with why. */
    readonly onOpenChange?: ((details: OpenChangeDetails) => void) | undefined;
    /** How long it stays open, in milliseconds, while the pointer and focus are elsewhere.
     *  `null` keeps it open until the user or the app closes it. @default 5000 */
    readonly duration?: number | null | undefined;
    /** Called when the user chooses the action, before the snackbar asks to close. */
    readonly onAction?: (() => void) | undefined;
};

export type ResolvedSnackbarProps = SnackbarProps & {
    readonly id: string;
    readonly defaultOpen: boolean;
    readonly duration: number | null;
};

export type SnackbarEvent =
    | { readonly type: "OPEN"; readonly reason?: OpenChangeReason }
    | { readonly type: "CLOSE"; readonly reason: OpenChangeReason }
    | { readonly type: "ACTION" }
    | { readonly type: "CONTROLLED.OPEN" }
    | { readonly type: "CONTROLLED.CLOSE" }
    | { readonly type: "PAUSE"; readonly source: "pointer" | "focus" }
    | { readonly type: "RESUME"; readonly source: "pointer" | "focus" };

export type SnackbarContext = {
    /** What holds it open: the pointer over it, focus inside it. */
    pointerInside: boolean;
    focusInside: boolean;
};

export type SnackbarHost = {
    readonly timer?: Timer;
};

export type SnackbarAction =
    | "invokeOnOpen"
    | "invokeOnClose"
    | "invokeOnAction"
    | "toggleVisibility"
    | "setHold"
    | "clearHold";

export type SnackbarEffect = "waitForDuration";

export interface SnackbarSchema extends MachineSchema {
    readonly state: "open" | "paused" | "closed";
    readonly tag: "open";
    readonly part: "root";
    readonly action: SnackbarAction;
    readonly effect: SnackbarEffect;
    readonly props: ResolvedSnackbarProps;
    readonly context: SnackbarContext;
    readonly refs: Record<string, never>;
    readonly computed: Record<string, never>;
    readonly event: SnackbarEvent;
    readonly host: SnackbarHost;
}

export type SnackbarService = Service<SnackbarSchema>;
export type SnackbarMachine = Machine<SnackbarSchema>;

export interface SnackbarApi {
    /** Whether the snackbar shows. */
    readonly open: boolean;
    /** Whether its time is held: the pointer is over it or focus is inside it. */
    readonly paused: boolean;
    /** Ask to open or close it, as the app would (`reason: "open"` or `"close"`). */
    readonly setOpen: (open: boolean) => void;
    readonly close: (reason: OpenChangeReason) => void;
    readonly action: () => void;
    readonly pause: (source: "pointer" | "focus") => void;
    readonly resume: (source: "pointer" | "focus") => void;
}
