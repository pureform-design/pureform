import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export type PresenceState = "mounted" | "unmountSuspended" | "unmounted";

export type PresenceProps = {
    readonly present?: boolean | undefined;
    readonly immediate?: boolean | undefined;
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
    | { readonly type: "UNMOUNT" };

export interface PresenceSchema extends MachineSchema {
    readonly props: ResolvedPresenceProps;
    readonly state: PresenceState;
    readonly tag: "present";
    readonly context: {
        present: boolean;
    };
    readonly event: PresenceEvent;
    readonly action: "invokeOnExitComplete" | "syncPresent";
    readonly guard: "isImmediate" | "isPresent";
}

export type PresenceMachine = Machine<PresenceSchema>;
export type PresenceService = Service<PresenceSchema>;

export interface PresenceApi {
    readonly present: boolean;
    readonly state: PresenceState;
    readonly skip: () => void;
    readonly unmount: () => void;
}
