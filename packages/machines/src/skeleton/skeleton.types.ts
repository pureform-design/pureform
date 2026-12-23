import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export interface LoadingChangeDetails {
    readonly loading: boolean;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly placeholder?: string | undefined;
    readonly shimmer?: string | undefined;
    readonly content?: string | undefined;
}

export type SkeletonProps = {
    readonly id?: string | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    /** The ids of the elements in the skeleton. Useful for composition. */
    readonly ids?: ElementIds | undefined;
    /** Whether the skeleton is in its loading state (controlled). */
    readonly loading?: boolean | undefined;
    /** The initial loading state when `loading` isn't controlled. @default true */
    readonly defaultLoading?: boolean | undefined;
    /** Called when the loading state changes via machine actions. */
    readonly onLoadingChange?:
        | ((details: LoadingChangeDetails) => void)
        | undefined;
    /** Accessible status label announced while loading (`role="status"` + `aria-label`). */
    readonly label?: string | undefined;
};

export type ResolvedSkeletonProps = SkeletonProps & {
    readonly id: string;
    readonly defaultLoading: boolean;
};

export type SkeletonContext = {
    loading: boolean;
};

export type SkeletonEvent =
    | { readonly type: "LOADING.SET"; readonly loading: boolean }
    | { readonly type: "LOADING.TOGGLE" }
    | { readonly type: "LOADING.START" }
    | { readonly type: "LOADING.END" };

export type SkeletonAction = "setLoading" | "toggleLoading";

export interface SkeletonSchema extends MachineSchema {
    readonly state: "loading" | "loaded";
    readonly part: "root" | "placeholder" | "shimmer" | "content";
    readonly action: SkeletonAction;
    readonly effect: never;
    readonly props: ResolvedSkeletonProps;
    readonly context: SkeletonContext;
    readonly refs: Record<string, never>;
    readonly computed: Record<string, never>;
    readonly event: SkeletonEvent;
    readonly host: Record<string, never>;
}

export type SkeletonService = Service<SkeletonSchema>;
export type SkeletonMachine = Machine<SkeletonSchema>;

export interface SkeletonApi {
    /** Whether the skeleton is currently showing its placeholder. */
    readonly loading: boolean;
    /** Accessible status label announced while loading. */
    readonly label: string | undefined;
    /** Set the loading state. */
    setLoading(loading: boolean): void;
    /** Toggle the loading state. */
    toggleLoading(): void;
}
