// The skeleton: Root on `@pureform/machines/skeleton`, its Placeholder (holding the Shimmer band)
// and Content, and the ready-made Skeleton over them.

import { skeletonAnatomy } from "@pureform/anatomy";
import {
    SKELETON_ROOT_PROPS,
    skeletonMachineProps,
    skeletonSelection,
} from "@pureform/binding-core";
import type { SkeletonRootOwnProps } from "@pureform/binding-core";
import { connectSkeletonWeb } from "@pureform/binding-web";
import type { SkeletonWebApi } from "@pureform/binding-web";
import { normalizeSolidProps, useMachine } from "@pureform/fsm-solid-web";
import * as skeleton from "@pureform/machines/skeleton";
import type { JSX, ValidComponent } from "@solidjs/web";
import { type Accessor, createMemo, createUniqueId, omit } from "solid-js";

import { createPartContext } from "../part-context";
import { createSlotProps, useComponent } from "../parts";
import type { ComponentScope, SlotKeyedProps } from "../parts";
import type { PartProps } from "../props";
import { useDirection } from "../provider";

type Anatomy = typeof skeletonAnatomy;

/** What Root shares with its parts. */
interface SkeletonContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly api: Accessor<SkeletonWebApi>;
}

const context = createPartContext<SkeletonContextValue>("Skeleton");

/** Root's props: the variants and tokens, loading state, `label`, `testId` and `unstyled` for
 *  every part, `as`, and the element's own props. */
export interface SkeletonRootProps
    extends Omit<PartProps, keyof SkeletonRootOwnProps>, SkeletonRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ValidComponent | undefined;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export interface SkeletonPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** The skeleton's root: runs `@pureform/machines/skeleton` to coordinate loading state and ARIA. */
function Root(props: SkeletonRootProps): JSX.Element {
    const id = createUniqueId();
    const dir = useDirection();
    const service = useMachine(skeleton.machine, () => ({
        dir: dir(),
        ...skeletonMachineProps({
            id,
            ids: props.ids,
            loading: props.loading,
            defaultLoading: props.defaultLoading,
            onLoadingChange: props.onLoadingChange,
            label: props.label,
        }),
    }));
    const api = createMemo(() =>
        connectSkeletonWeb(service, normalizeSolidProps),
    );
    const scope = useComponent(skeletonAnatomy, {
        selection: () => skeletonSelection(props, api().loading),
        testId: () => props.testId,
        unstyled: () => props.unstyled,
    });
    const rest = omit(props, "as", ...SKELETON_ROOT_PROPS);
    return (
        <context.Provider value={{ scope, api }}>
            {scope.render("root", {
                element: "div",
                as: () => props.as,
                machine: () => api().getRootProps(),
                props: rest,
            })}
        </context.Provider>
    );
}

/** The placeholder surface shown while loading; holds `Shimmer`. */
function Placeholder(props: SkeletonPartProps): JSX.Element {
    const { scope, api } = context.use("Placeholder");
    const rest = omit(props, "unstyled");
    return scope.render("placeholder", {
        element: "span",
        machine: () => api().getPlaceholderProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The animated highlight band inside `Placeholder` when `animation="shimmer"`. */
function Shimmer(props: SkeletonPartProps): JSX.Element {
    const { scope, api } = context.use("Shimmer");
    const rest = omit(props, "unstyled");
    return scope.render("shimmer", {
        element: "span",
        machine: () => api().getShimmerProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The wrapped content, hidden while loading and revealed once loaded. */
function Content(props: SkeletonPartProps): JSX.Element {
    const { scope, api } = context.use("Content");
    const rest = omit(props, "unstyled");
    return scope.render("content", {
        element: "div",
        machine: () => api().getContentProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The ready-made skeleton's props: Root's, with `class`, `style`, and `slotProps` keyed by
 *  part. */
export interface SkeletonProps
    extends
        Omit<SkeletonRootProps, keyof SlotKeyedProps<Anatomy>>,
        SlotKeyedProps<Anatomy> {}

/** The ready-made skeleton: Root, its placeholder with shimmer, and its content slot. */
function ReadyMade(props: SkeletonProps): JSX.Element {
    const slots = createSlotProps(props);
    const own = omit(
        props,
        "class",
        "style",
        "slotProps",
        "children",
    ) as SkeletonRootProps;
    const root = slots("root") as object;
    const placeholder = slots("placeholder");
    const shimmer = slots("shimmer");
    const content = slots("content");
    return (
        <Root {...own} {...root} unstyled={props.unstyled}>
            <Placeholder {...placeholder}>
                <Shimmer {...shimmer} />
            </Placeholder>
            <Content {...content}>{props.children}</Content>
        </Root>
    );
}

/** Loading placeholder backed by `@pureform/machines/skeleton`. Use it standalone
 *  (`<Skeleton shape="text" />`), wrapping content (`<Skeleton loading={busy}>...</Skeleton>`),
 *  or compose `Skeleton.Root` around `Placeholder`, `Shimmer`, and `Content`. */
export const Skeleton = Object.assign(ReadyMade, {
    Root,
    Placeholder,
    Shimmer,
    Content,
});
