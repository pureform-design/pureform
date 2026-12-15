import { useIconStyle } from "@pureform/react-native";
import { type ComponentType, type ReactElement, createElement } from "react";

import { type PhosphorWeight, resolvePhosphorWeight } from "./shared";

export type { PhosphorWeight };

export interface PhosphorComponentProps {
    readonly size?: number | string | undefined;
    readonly color?: string | undefined;
    readonly weight?: PhosphorWeight | undefined;
    readonly mirrored?: boolean | undefined;
    readonly [key: string]: unknown;
}

export type PhosphorIconComponent = ComponentType<PhosphorComponentProps>;

export interface PhosphorAdaptedProps {
    /** Explicit Phosphor weight override (takes precedence over slot fill state). */
    readonly weight?: PhosphorWeight | undefined;
    /** Weight used when the slot is not filled. Defaults to `"regular"`. */
    readonly defaultWeight?: PhosphorWeight | undefined;
    /** Weight used when the slot requests a filled icon. Defaults to `"fill"`. */
    readonly filledWeight?: PhosphorWeight | undefined;
    /** Explicit fill state override. Defaults to `useIconStyle().filled`. */
    readonly filled?: boolean | undefined;
    /** Explicit icon size in logical pixels. Defaults to `useIconStyle().size ?? 24`. */
    readonly size?: number | undefined;
    /** Explicit icon color. Defaults to `useIconStyle().color`. */
    readonly color?: string | undefined;
    /** Mirrors the icon horizontally (Phosphor's `mirrored` prop). */
    readonly mirrored?: boolean | undefined;
    readonly [key: string]: unknown;
}

export interface PhosphorIconProps extends PhosphorAdaptedProps {
    /** A Phosphor React Native icon component (from `phosphor-react-native`). */
    readonly icon: PhosphorIconComponent;
}

/** Renders a `phosphor-react-native` icon sized, colored, and weight-switched from Pureform's `useIconStyle()`. */
export function PhosphorIcon(props: PhosphorIconProps): ReactElement {
    const {
        icon,
        weight,
        defaultWeight,
        filledWeight,
        filled,
        size,
        color,
        mirrored,
        ...rest
    } = props;

    const slot = useIconStyle();
    const resolvedSize = size ?? slot.size ?? 24;
    const resolvedColor = color ?? slot.color;
    const resolvedWeight = resolvePhosphorWeight({
        weight,
        filled: filled ?? slot.filled,
        defaultWeight,
        filledWeight,
    });

    return createElement(icon, {
        ...rest,
        size: resolvedSize,
        ...(resolvedColor !== undefined ? { color: resolvedColor } : {}),
        weight: resolvedWeight,
        ...(mirrored !== undefined ? { mirrored } : {}),
    });
}

/** Creates a reusable React Native icon component pre-bound to a `phosphor-react-native` component. */
export function adaptPhosphor(
    icon: PhosphorIconComponent,
    defaults?: PhosphorAdaptedProps,
): (props: PhosphorAdaptedProps) => ReactElement {
    const Adapted = (props: PhosphorAdaptedProps): ReactElement =>
        createElement(PhosphorIcon, {
            ...defaults,
            ...props,
            icon,
        });
    const label = typeof icon === "function" ? icon.name || "Icon" : "Icon";
    Adapted.displayName = `PhosphorIcon(${label})`;
    return Adapted;
}
