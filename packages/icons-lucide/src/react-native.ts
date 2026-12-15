import { useIconStyle } from "@pureform/react-native";
import { type ComponentType, type ReactElement, createElement } from "react";

import {
    type LucideFilledBehavior,
    type LucideIconNode,
    resolveLucideFill,
} from "./shared";

export type { LucideFilledBehavior, LucideIconNode };

export interface LucideComponentProps {
    readonly size?: number | string | undefined;
    readonly color?: string | undefined;
    readonly strokeWidth?: number | string | undefined;
    readonly fill?: string | undefined;
    readonly absoluteStrokeWidth?: boolean | undefined;
    readonly [key: string]: unknown;
}

export type LucideIconComponent = ComponentType<LucideComponentProps>;

export interface LucideAdaptedProps {
    /** Optional replacement icon rendered when the Pureform slot requests a filled icon. */
    readonly filledIcon?: LucideIconComponent | undefined;
    /** How to respond when the slot requests `filled` and `filledIcon` is not provided. Defaults to `"none"`. */
    readonly filledBehavior?: LucideFilledBehavior | undefined;
    /** Explicit fill state override. Defaults to `useIconStyle().filled`. */
    readonly filled?: boolean | undefined;
    /** Explicit icon size in logical pixels. Defaults to `useIconStyle().size ?? 24`. */
    readonly size?: number | undefined;
    /** Explicit icon color. Defaults to `useIconStyle().color`. */
    readonly color?: string | undefined;
    /** Explicit SVG stroke width. */
    readonly strokeWidth?: number | string | undefined;
    /** Explicit SVG fill color. */
    readonly fill?: string | undefined;
    /** Forwarded to `lucide-react-native` components. */
    readonly absoluteStrokeWidth?: boolean | undefined;
    readonly [key: string]: unknown;
}

export interface LucideIconProps extends LucideAdaptedProps {
    /** A Lucide React Native icon component (from `lucide-react-native`). */
    readonly icon: LucideIconComponent;
}

/** Renders a `lucide-react-native` icon sized and colored from Pureform's `useIconStyle()`. */
export function LucideIcon(props: LucideIconProps): ReactElement {
    const {
        icon,
        filledIcon,
        filledBehavior = "none",
        filled,
        size,
        color,
        strokeWidth,
        fill,
        absoluteStrokeWidth,
        ...rest
    } = props;

    const slot = useIconStyle();
    const isFilled = filled ?? slot.filled;
    const hasFilledIcon = filledIcon !== undefined;
    const activeIcon = isFilled && hasFilledIcon ? filledIcon : icon;

    const resolvedSize = size ?? slot.size ?? 24;
    const resolvedColor = color ?? slot.color;
    const resolved = resolveLucideFill({
        filled: isFilled,
        filledBehavior,
        hasFilledIcon,
        fill,
        strokeWidth,
    });

    return createElement(activeIcon, {
        ...rest,
        size: resolvedSize,
        ...(resolvedColor !== undefined ? { color: resolvedColor } : {}),
        ...(resolved.fill !== undefined ? { fill: resolved.fill } : {}),
        ...(resolved.strokeWidth !== undefined
            ? { strokeWidth: resolved.strokeWidth }
            : {}),
        ...(absoluteStrokeWidth !== undefined ? { absoluteStrokeWidth } : {}),
    });
}

/** Creates a reusable React Native icon component pre-bound to a `lucide-react-native` component. */
export function adaptLucide(
    icon: LucideIconComponent,
    defaults?: LucideAdaptedProps,
): (props: LucideAdaptedProps) => ReactElement {
    const Adapted = (props: LucideAdaptedProps): ReactElement =>
        createElement(LucideIcon, {
            ...defaults,
            ...props,
            icon,
        });
    const label = typeof icon === "function" ? icon.name || "Icon" : "Icon";
    Adapted.displayName = `LucideIcon(${label})`;
    return Adapted;
}
