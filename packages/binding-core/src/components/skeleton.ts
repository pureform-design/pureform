// The skeleton's contract, shared by every binding: a loading placeholder backed by
// `@pureform/machines/skeleton` with `shape` (`rectangle`, `text`, `circle`), `animation`
// (`pulse`, `shimmer`, `none`), and controllable `loading` state.

import type {
    PartName,
    skeletonAnatomy,
    TestIdOverride,
} from "@pureform/anatomy";
import type { InstanceTokens, Selection } from "@pureform/styling";

import type { Unstyled } from "../parts";
import type { VariantProp } from "./variants";

/** The skeleton's parts: `"root" | "placeholder" | "shimmer" | "content"`. */
export type SkeletonPart = PartName<typeof skeletonAnatomy>;

/** The ids of the skeleton's elements, for composition. */
export interface SkeletonElementIds {
    readonly root?: string | undefined;
    readonly placeholder?: string | undefined;
    readonly shimmer?: string | undefined;
    readonly content?: string | undefined;
}

/** Reported when the skeleton's loading state changes. */
export interface SkeletonLoadingChangeDetails {
    readonly loading: boolean;
}

/** The skeleton's variant groups and instance tokens. */
export interface SkeletonVariantProps {
    /** Shape of the placeholder. @default "rectangle" @control */
    readonly shape?: VariantProp<"skeleton", "shape">;
    /** Motion style while loading. @default "pulse" @control */
    readonly animation?: VariantProp<"skeleton", "animation">;
    readonly tokens?: InstanceTokens<"skeleton"> | undefined;
}

/** The skeleton's behavioral props, forwarded to `@pureform/machines/skeleton`. */
export interface SkeletonBehaviorProps {
    /** Whether the skeleton is loading (controlled). @control */
    readonly loading?: boolean | undefined;
    /** Initial loading state when uncontrolled. @default true */
    readonly defaultLoading?: boolean | undefined;
    /** Called when the loading state changes via machine actions. */
    readonly onLoadingChange?:
        | ((details: SkeletonLoadingChangeDetails) => void)
        | undefined;
    /** Accessible status label announced while loading (`role="status"` + `aria-label`). */
    readonly label?: string | undefined;
    /** Element ids for composition. */
    readonly ids?: SkeletonElementIds | undefined;
}

/** Everything Root takes for itself, besides the element's own props and `as`. */
export interface SkeletonRootOwnProps
    extends SkeletonVariantProps, SkeletonBehaviorProps {
    /** A prefix for every part's test id, or ids by part. */
    readonly testId?: TestIdOverride<SkeletonPart> | undefined;
    /** Every part, or some, without the registry's styles. */
    readonly unstyled?: Unstyled<SkeletonPart> | undefined;
}

/** The keys of `SkeletonRootOwnProps`, which Root keeps off its element. */
export const SKELETON_ROOT_PROPS = [
    "shape",
    "animation",
    "tokens",
    "loading",
    "defaultLoading",
    "onLoadingChange",
    "label",
    "ids",
    "testId",
    "unstyled",
] as const satisfies readonly (keyof SkeletonRootOwnProps)[];

/** The registry selection from the skeleton's props and resolved loading state. */
export const skeletonSelection = (
    props: SkeletonVariantProps,
    loading?: boolean,
): Selection<"skeleton"> => ({
    shape: props.shape,
    animation: props.animation,
    loading: loading === undefined ? undefined : loading ? "true" : "false",
    tokens: props.tokens,
});

/** Extracts the machine props for `@pureform/machines/skeleton`. */
export const skeletonMachineProps = (
    props: SkeletonBehaviorProps & { readonly id: string },
) => ({
    id: props.id,
    ids: props.ids,
    loading: props.loading,
    defaultLoading: props.defaultLoading,
    onLoadingChange: props.onLoadingChange,
    label: props.label,
});
