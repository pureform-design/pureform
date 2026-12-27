"use client";

import { useIconStyle } from "@pureform/react-web";
import {
    type CSSProperties,
    type ComponentType,
    type ReactElement,
    type SVGAttributes,
    createElement,
} from "react";

import { type PhosphorWeight, resolvePhosphorWeight } from "./shared";

export type { PhosphorWeight };

export interface PhosphorComponentProps {
    readonly size?: number | string | undefined;
    readonly color?: string | undefined;
    readonly weight?: PhosphorWeight | undefined;
    readonly mirrored?: boolean | undefined;
    readonly className?: string | undefined;
    readonly style?: CSSProperties | undefined;
    readonly [key: string]: unknown;
}

export type PhosphorIconComponent = ComponentType<PhosphorComponentProps>;

export interface PhosphorIconProps extends Omit<
    SVGAttributes<SVGSVGElement>,
    "color"
> {
    /** A Phosphor React icon component (from `@phosphor-icons/react` or `phosphor-react`). */
    readonly icon: PhosphorIconComponent;
    /** Explicit Phosphor weight override (takes precedence over slot fill state). */
    readonly weight?: PhosphorWeight | undefined;
    /** Weight used when the slot is not filled. Defaults to `"regular"`. */
    readonly defaultWeight?: PhosphorWeight | undefined;
    /** Weight used when the slot requests a filled icon. Defaults to `"fill"`. */
    readonly filledWeight?: PhosphorWeight | undefined;
    /** Explicit fill state override. Defaults to `useIconStyle().filled`. */
    readonly filled?: boolean | undefined;
    /** Explicit icon size. Defaults to `"1em"` to inherit the Pureform icon slot size. */
    readonly size?: number | string | undefined;
    /** Explicit icon color. Defaults to `"currentColor"` to inherit the slot color. */
    readonly color?: string | undefined;
    /** Mirrors the icon horizontally (Phosphor's `mirrored` prop). */
    readonly mirrored?: boolean | undefined;
}

/** Renders a Phosphor icon component sized, colored, and weight-switched for Pureform icon slots. */
export function PhosphorIcon(props: PhosphorIconProps): ReactElement {
    const {
        icon,
        weight,
        defaultWeight,
        filledWeight,
        filled,
        size = "1em",
        color = "currentColor",
        mirrored,
        ...rest
    } = props;

    const slot = useIconStyle();
    const resolvedWeight = resolvePhosphorWeight({
        weight,
        filled: filled ?? slot.filled,
        defaultWeight,
        filledWeight,
    });

    return createElement(icon, {
        ...rest,
        size,
        color,
        weight: resolvedWeight,
        ...(mirrored !== undefined ? { mirrored } : {}),
    });
}

/** Creates a reusable React icon component pre-bound to a Phosphor icon component. */
export function adaptPhosphor(
    icon: PhosphorIconComponent,
    defaults?: Omit<PhosphorIconProps, "icon">,
): (props: Omit<PhosphorIconProps, "icon">) => ReactElement {
    const Adapted = (props: Omit<PhosphorIconProps, "icon">): ReactElement =>
        createElement(PhosphorIcon, {
            ...defaults,
            ...props,
            icon,
        });
    const label = typeof icon === "function" ? icon.name || "Icon" : "Icon";
    Adapted.displayName = `PhosphorIcon(${label})`;
    return Adapted;
}
