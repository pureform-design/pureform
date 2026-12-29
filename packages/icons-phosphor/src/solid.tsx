import { useIconStyle } from "@pureform/solid-web";
import { type JSX, dynamic } from "@solidjs/web";
import { isStatic, merge, omit } from "solid-js";

import { type PhosphorWeight, resolvePhosphorWeight } from "./shared";

export type { PhosphorWeight };

export interface PhosphorComponentProps {
    readonly size?: number | string | undefined;
    readonly color?: string | undefined;
    readonly weight?: PhosphorWeight | undefined;
    readonly mirrored?: boolean | undefined;
    readonly class?: JSX.HTMLAttributes<SVGSVGElement>["class"] | undefined;
    readonly style?: JSX.HTMLAttributes<SVGSVGElement>["style"] | undefined;
    readonly [key: string]: unknown;
}

export type PhosphorIconComponent = (
    props: PhosphorComponentProps,
) => JSX.Element;

export interface PhosphorIconProps extends Omit<
    JSX.SvgSVGAttributes<SVGSVGElement>,
    "color"
> {
    /** A Phosphor Solid icon component. */
    readonly icon: PhosphorIconComponent;
    /** Explicit Phosphor weight override (takes precedence over slot fill state). */
    readonly weight?: PhosphorWeight | undefined;
    /** Weight used when the slot is not filled. Defaults to `"regular"`. */
    readonly defaultWeight?: PhosphorWeight | undefined;
    /** Weight used when the slot requests a filled icon. Defaults to `"fill"`. */
    readonly filledWeight?: PhosphorWeight | undefined;
    /** Explicit fill state override. Defaults to `useIconStyle()().filled`. */
    readonly filled?: boolean | undefined;
    /** Explicit icon size. Defaults to `"1em"` to inherit the Pureform icon slot size. */
    readonly size?: number | string | undefined;
    /** Explicit icon color. Defaults to `"currentColor"` to inherit the slot color. */
    readonly color?: string | undefined;
    /** Mirrors the icon horizontally (Phosphor's `mirrored` prop). */
    readonly mirrored?: boolean | undefined;
}

/** Renders a Phosphor icon component sized, colored, and weight-switched for Pureform icon slots. */
export function PhosphorIcon(props: PhosphorIconProps): JSX.Element {
    const rest = omit(
        props,
        "icon",
        "weight",
        "defaultWeight",
        "filledWeight",
        "filled",
        "size",
        "color",
        "mirrored",
    );

    const slot = useIconStyle();
    const resolvedWeight = () =>
        resolvePhosphorWeight({
            weight: props.weight,
            filled: props.filled ?? slot().filled,
            defaultWeight: props.defaultWeight,
            filledWeight: props.filledWeight,
        });

    const ActiveIcon = dynamic(() => props.icon, {
        static: isStatic(props, "icon"),
    });

    return (
        <ActiveIcon
            {...rest}
            size={props.size ?? "1em"}
            color={props.color ?? "currentColor"}
            weight={resolvedWeight()}
            mirrored={props.mirrored}
        />
    );
}

/** Creates a reusable Solid icon component pre-bound to a Phosphor icon component. */
export function adaptPhosphor(
    icon: PhosphorIconComponent,
    defaults?: Omit<PhosphorIconProps, "icon">,
): (props: Omit<PhosphorIconProps, "icon">) => JSX.Element {
    return (props: Omit<PhosphorIconProps, "icon">): JSX.Element => {
        const merged = (
            defaults !== undefined
                ? merge(defaults, props, { icon })
                : merge(props, { icon })
        ) as PhosphorIconProps;
        return <PhosphorIcon {...merged} />;
    };
}
