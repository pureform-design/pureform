import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export type Direction = "ltr" | "rtl";
export type ToastPlacement =
    | "top-start"
    | "top"
    | "top-end"
    | "bottom-start"
    | "bottom"
    | "bottom-end";

export type ToastType =
    | "info"
    | "success"
    | "error"
    | "warning"
    | "loading"
    | (string & {});

export type ToastStatus = "visible" | "dismissing" | "unmounted";

/** Queue priority level from 1 (lowest) to 8 (highest). Defaults to 5. */
export type ToastPriority = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface ToastAction {
    readonly label: string;
    readonly onClick: () => void;
}

export interface ToastStatusChangeDetails {
    readonly status: ToastStatus;
}

export interface ToastTranslations {
    readonly closeTriggerLabel?: string | undefined;
}

export type ToastOptions<T = unknown> = {
    readonly id?: string | undefined;
    readonly type?: ToastType | undefined;
    readonly title?: T | undefined;
    readonly description?: T | undefined;
    readonly duration?: number | undefined;
    readonly removeDelay?: number | undefined;
    readonly closable?: boolean | undefined;
    /**
     * Queue priority from `1` (lowest) to `8` (highest). Defaults to `5`.
     * Higher-priority toasts are promoted from the queue first and can preempt
     * strictly lower-priority visible toasts when the store is at `max`.
     * Equal priorities preserve FIFO order.
     */
    readonly priority?: ToastPriority | undefined;
    readonly action?: ToastAction | undefined;
    readonly meta?: Record<string, unknown> | undefined;
    readonly translations?: ToastTranslations | undefined;
    readonly onStatusChange?:
        | ((details: ToastStatusChangeDetails) => void)
        | undefined;
};

export type ToastRecord<T = unknown> = ToastOptions<T> & {
    readonly id: string;
    readonly type: ToastType;
    readonly duration: number;
    readonly removeDelay: number;
    readonly closable: boolean;
    readonly priority: ToastPriority;
    readonly createdAt: number;
    readonly dismissing?: boolean | undefined;
    readonly paused?: boolean | undefined;
};

export interface ToastStoreProps {
    readonly placement?: ToastPlacement | undefined;
    readonly overlap?: boolean | undefined;
    readonly max?: number | undefined;
    readonly gap?: number | undefined;
    readonly offsets?:
        | string
        | {
              readonly left?: string | undefined;
              readonly right?: string | undefined;
              readonly top?: string | undefined;
              readonly bottom?: string | undefined;
          }
        | undefined;
    readonly duration?: number | undefined;
    readonly removeDelay?: number | undefined;
    readonly pauseOnPageIdle?: boolean | undefined;
}

export interface ToastPromiseOptions<V, T = unknown> {
    readonly loading: ToastOptions<T>;
    readonly success?:
        | ToastOptions<T>
        | ((data: V) => ToastOptions<T>)
        | undefined;
    readonly error?:
        | ToastOptions<T>
        | ((error: unknown) => ToastOptions<T>)
        | undefined;
    readonly warning?:
        | ToastOptions<T>
        | ((data: V) => ToastOptions<T>)
        | undefined;
    readonly finally?: (() => void) | undefined;
}

export interface ToastStore<T = unknown> {
    readonly attrs: {
        readonly placement: ToastPlacement;
        readonly overlap: boolean;
        readonly max: number;
        readonly gap: number;
        readonly offsets: {
            readonly left: string;
            readonly right: string;
            readonly top: string;
            readonly bottom: string;
        };
        readonly duration: number;
        readonly removeDelay: number;
        readonly pauseOnPageIdle: boolean;
    };
    getVisibleToasts(): ToastRecord<T>[];
    getCount(): number;
    isVisible(id: string): boolean;
    isDismissed(id: string): boolean;
    subscribe(listener: () => void): () => void;
    create(options: ToastOptions<T>): string;
    upsert(options: ToastOptions<T>): string;
    update(
        id: string,
        options: ToastOptions<T> | ((prev: ToastRecord<T>) => ToastOptions<T>),
    ): void;
    dismiss(id?: string): void;
    remove(id?: string): void;
    pause(id?: string): void;
    resume(id?: string): void;
    acquirePause(owner: symbol): void;
    releasePause(owner: symbol): void;
    success(options: ToastOptions<T>): string;
    error(options: ToastOptions<T>): string;
    warning(options: ToastOptions<T>): string;
    info(options: ToastOptions<T>): string;
    loading(options: ToastOptions<T>): string;
    promise<V>(
        promise: Promise<V> | (() => Promise<V>),
        options: ToastPromiseOptions<V, T>,
        shared?: ToastOptions<T>,
    ): { readonly id: string; readonly unwrap: () => Promise<V> };
    setHeight(id: string, height: number): void;
    getHeight(id: string): number;
}

/* ---- Toast Group Machine ---- */

export type ToastGroupProps<T = unknown> = {
    readonly id: string;
    readonly dir?: Direction | undefined;
    readonly store: ToastStore<T>;
    readonly placement?: ToastPlacement | undefined;
    readonly hotkey?: readonly string[] | undefined;
    readonly translations?: ToastTranslations | undefined;
};

export type ResolvedToastGroupProps<T = unknown> = ToastGroupProps<T> & {
    readonly dir: Direction;
    readonly hotkey: readonly string[];
};

export type ToastGroupContext<T = unknown> = {
    toasts: ToastRecord<T>[];
    expanded: boolean;
    pointerInside: boolean;
    focusInside: boolean;
    version: number;
};

export type ToastGroupComputed = {
    readonly count: number;
    readonly placement: ToastPlacement;
    readonly overlap: boolean;
    readonly gap: number;
};

export type ToastGroupState = "idle" | "expanded";

export type ToastGroupEvent =
    | { readonly type: "STORE.SYNC" }
    | { readonly type: "GROUP.POINTER_ENTER" }
    | { readonly type: "GROUP.POINTER_LEAVE" }
    | { readonly type: "GROUP.FOCUS" }
    | { readonly type: "GROUP.BLUR" }
    | { readonly type: "EXPAND" }
    | { readonly type: "COLLAPSE" }
    | { readonly type: "DISMISS_ALL" }
    | { readonly type: "DISMISS"; readonly id: string }
    | { readonly type: "PAUSE_ALL" }
    | { readonly type: "RESUME_ALL" };

export interface ToastGroupSchema<T = unknown> extends MachineSchema {
    readonly props: ResolvedToastGroupProps<T>;
    readonly state: ToastGroupState;
    readonly context: ToastGroupContext<T>;
    readonly refs: {
        pauseOwner: symbol;
        visibilityOwner: symbol;
    };
    readonly computed: ToastGroupComputed;
    readonly event: ToastGroupEvent;
    readonly guard: string;
    readonly action: string;
    readonly effect: string;
}

export type ToastGroupMachine<T = unknown> = Machine<ToastGroupSchema<T>>;
export type ToastGroupService<T = unknown> = Service<ToastGroupSchema<T>>;

export interface ToastGroupApi<T = unknown> {
    readonly count: number;
    readonly dir: Direction;
    readonly placement: ToastPlacement;
    readonly overlap: boolean;
    readonly expanded: boolean;
    readonly gap: number;
    readonly store: ToastStore<T>;
    getToasts(): ToastRecord<T>[];
    dismiss(id?: string): void;
    pause(id?: string): void;
    resume(id?: string): void;
    expand(): void;
    collapse(): void;
}

/* ---- Toast Item Machine ---- */

export type ToastItemProps<T = unknown> = ToastRecord<T> & {
    readonly dir?: Direction | undefined;
    readonly index: number;
    readonly parent: ToastGroupService<T>;
};

export type ResolvedToastItemProps<T = unknown> = ToastItemProps<T> & {
    readonly dir: Direction;
};

export type ToastItemContext = {
    remaining: number;
    createdAt: number;
    mounted: boolean;
};

export type ToastItemComputed = {
    readonly frontmost: boolean;
    readonly stacked: boolean;
    readonly offset: number;
    readonly zIndex: number;
    readonly height: number;
    readonly placement: ToastPlacement;
};

export type ToastItemState =
    | "visible"
    | "visible:paused"
    | "visible:persist"
    | "dismissing"
    | "unmounted";

export type ToastItemEvent =
    | { readonly type: "MOUNT" }
    | { readonly type: "PAUSE" }
    | { readonly type: "RESUME" }
    | { readonly type: "DISMISS" }
    | { readonly type: "REMOVE" }
    | { readonly type: "UPDATE_DURATION"; readonly duration: number };

export interface ToastItemSchema<T = unknown> extends MachineSchema {
    readonly props: ResolvedToastItemProps<T>;
    readonly state: ToastItemState;
    readonly context: ToastItemContext;
    readonly computed: ToastItemComputed;
    readonly event: ToastItemEvent;
    readonly action: string;
    readonly guard: string;
    readonly effect: string;
}

export type ToastItemMachine<T = unknown> = Machine<ToastItemSchema<T>>;
export type ToastItemService<T = unknown> = Service<ToastItemSchema<T>>;

export interface ToastItemApi<T = unknown> {
    readonly id: string;
    readonly type: ToastType;
    readonly title: T | undefined;
    readonly description: T | undefined;
    readonly action: ToastAction | undefined;
    readonly closable: boolean;
    readonly open: boolean;
    readonly visible: boolean;
    readonly paused: boolean;
    readonly mounted: boolean;
    readonly frontmost: boolean;
    readonly stacked: boolean;
    readonly index: number;
    readonly offset: number;
    readonly height: number;
    readonly zIndex: number;
    readonly placement: ToastPlacement;
    readonly dir: Direction;
    readonly ids: {
        readonly root: string;
        readonly title: string;
        readonly description: string;
        readonly closeTrigger: string;
        readonly actionTrigger: string;
    };
    dismiss(): void;
    pause(): void;
    resume(): void;
    setHeight(height: number): void;
}
