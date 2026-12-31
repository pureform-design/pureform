import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export type PresenceState = "mounted" | "unmountSuspended" | "unmounted";

export type PresenceProps = {
    readonly present?: boolean | undefined;
    readonly immediate?: boolean | undefined;
    readonly onEnterComplete?: (() => void) | undefined;
    readonly onExitComplete?: (() => void) | undefined;
};

export type ResolvedPresenceProps = PresenceProps & {
    readonly present: boolean;
    readonly immediate: boolean;
};

export type PresenceEvent =
    | { readonly type: "PRESENT.CHANGED"; readonly present: boolean }
    | { readonly type: "ANIMATION.START" }
    | { readonly type: "ANIMATION.END" }
    | { readonly type: "ENTER.COMPLETE" }
    | { readonly type: "UNMOUNT" };

export interface PresenceSchema extends MachineSchema {
    readonly props: ResolvedPresenceProps;
    readonly state: PresenceState;
    readonly tag: "present";
    readonly context: {
        present: boolean;
        initial: boolean;
    };
    readonly event: PresenceEvent;
    readonly action:
        | "invokeOnEnterComplete"
        | "invokeOnExitComplete"
        | "syncPresent";
    readonly guard: "isImmediate" | "isPresent";
}

export type PresenceMachine = Machine<PresenceSchema>;
export type PresenceService = Service<PresenceSchema>;

export interface PresenceApi {
    readonly present: boolean;
    readonly state: PresenceState;
    /** True on initial mount before `present` has changed, matching Zag's `skip` flag. */
    readonly skipAnimation: boolean;
    readonly skip: () => void;
    readonly unmount: () => void;
}
