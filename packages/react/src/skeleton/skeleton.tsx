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
import { normalizeReactProps, useMachine } from "@pureform/fsm-react-web";
import * as skeleton from "@pureform/machines/skeleton";
import type { ElementType, ReactNode } from "react";
import { useId } from "react";

import { createPartContext } from "../part-context";
import { useComponent, useSlotProps } from "../parts";
import type { ComponentScope, SlotKeyedProps } from "../parts";
import { omitProps } from "../props";
import type { PartProps } from "../props";
import { useDirection } from "../provider";

type Anatomy = typeof skeletonAnatomy;

/** What Root shares with its parts. */
interface SkeletonContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly api: SkeletonWebApi;
}

const context = createPartContext<SkeletonContextValue>("Skeleton");

/** Root's props: the variants and tokens, loading state, `label`, `testId` and `unstyled` for
 *  every part, `as`, and the element's own props. */
export interface SkeletonRootProps
    extends Omit<PartProps, keyof SkeletonRootOwnProps>, SkeletonRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ElementType | undefined;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export interface SkeletonPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** The skeleton's root: runs `@pureform/machines/skeleton` to coordinate loading state and ARIA. */
function Root(props: SkeletonRootProps): ReactNode {
    const generated = useId();
    const dir = useDirection();
    const service = useMachine(skeleton.machine, {
        dir,
        ...skeletonMachineProps({ ...props, id: props.id ?? generated }),
    });
    const api = connectSkeletonWeb(service, normalizeReactProps);
    const scope = useComponent(skeletonAnatomy, {
        selection: skeletonSelection(props, api.loading),
        testId: props.testId,
        unstyled: props.unstyled,
    });
    const { as, ...rest } = omitProps(props, SKELETON_ROOT_PROPS);
    return (
        <context.Provider value={{ scope, api }}>
            {scope.render("root", {
                element: "div",
                as,
                machine: api.getRootProps(),
                props: rest,
            })}
        </context.Provider>
    );
}

/** The placeholder surface shown while loading; holds `Shimmer`. */
function Placeholder({ unstyled, ...props }: SkeletonPartProps): ReactNode {
    const { scope, api } = context.use("Placeholder");
    return scope.render("placeholder", {
        element: "span",
        machine: api.getPlaceholderProps(),
        unstyled,
        props,
    });
}

/** The animated highlight band inside `Placeholder` when `animation="shimmer"`. */
function Shimmer({ unstyled, ...props }: SkeletonPartProps): ReactNode {
    const { scope, api } = context.use("Shimmer");
    return scope.render("shimmer", {
        element: "span",
        machine: api.getShimmerProps(),
        unstyled,
        props,
    });
}

/** The wrapped content, hidden while loading and revealed once loaded. */
function Content({ unstyled, ...props }: SkeletonPartProps): ReactNode {
    const { scope, api } = context.use("Content");
    return scope.render("content", {
        element: "div",
        machine: api.getContentProps(),
        unstyled,
        props,
    });
}

/** The ready-made skeleton's props: Root's, with `className`, `style`, and `slotProps` keyed by
 *  part. */
export interface SkeletonProps
    extends
        Omit<SkeletonRootProps, keyof SlotKeyedProps<Anatomy>>,
        SlotKeyedProps<Anatomy> {}

/** The ready-made skeleton: Root, its placeholder with shimmer, and its content slot. */
function ReadyMade(props: SkeletonProps): ReactNode {
    const {
        className: _className,
        style: _style,
        slotProps: _slotProps,
        children,
        ...rootProps
    } = props;
    const slot = useSlotProps(props);
    return (
        <Root
            {...rootProps}
            {...(slot("root") as object)}
            unstyled={rootProps.unstyled}
        >
            <Placeholder {...slot("placeholder")}>
                <Shimmer {...slot("shimmer")} />
            </Placeholder>
            <Content {...slot("content")}>{children}</Content>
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
