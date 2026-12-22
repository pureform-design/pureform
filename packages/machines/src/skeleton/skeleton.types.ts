import type { Machine, Service } from "@zag-js/core";
import type {
    CommonProperties,
    DirectionProperty,
    PropTypes,
    RequiredBy,
} from "@zag-js/types";

export interface LoadingChangeDetails {
    loading: boolean;
}

export interface ElementIds {
    root?: string | undefined;
    placeholder?: string | undefined;
    shimmer?: string | undefined;
    content?: string | undefined;
}

export interface SkeletonProps extends DirectionProperty, CommonProperties {
    /** The ids of the elements in the skeleton. Useful for composition. */
    ids?: ElementIds | undefined;
    /** Whether the skeleton is in its loading state (controlled). */
    loading?: boolean | undefined;
    /** The initial loading state when `loading` isn't controlled. @default true */
    defaultLoading?: boolean | undefined;
    /** Called when the loading state changes via machine actions. */
    onLoadingChange?: ((details: LoadingChangeDetails) => void) | undefined;
    /** Accessible status label announced while loading (`role="status"` + `aria-label`). */
    label?: string | undefined;
}

type PropsWithDefault = "defaultLoading";

export type SkeletonEvent =
    | { type: "LOADING.SET"; loading: boolean }
    | { type: "LOADING.TOGGLE" }
    | { type: "LOADING.START" }
    | { type: "LOADING.END" };

export interface SkeletonSchema {
    state: "loading" | "loaded";
    props: RequiredBy<SkeletonProps, PropsWithDefault>;
    context: {
        loading: boolean;
    };
    event: SkeletonEvent;
    action: string;
}

export type SkeletonService = Service<SkeletonSchema>;
export type SkeletonMachine = Machine<SkeletonSchema>;

export interface SkeletonApi<T extends PropTypes = PropTypes> {
    /** Whether the skeleton is currently showing its placeholder. */
    loading: boolean;
    /** Set the loading state. */
    setLoading: (loading: boolean) => void;
    /** Toggle the loading state. */
    toggleLoading: VoidFunction;
    getRootProps: () => T["element"];
    getPlaceholderProps: () => T["element"];
    getShimmerProps: () => T["element"];
    getContentProps: () => T["element"];
}
