"use client";

import { useIconStyle } from "@pureform/react-web";
import {
    type CSSProperties,
    type ComponentType,
    type ReactElement,
    type SVGAttributes,
    createElement,
} from "react";

import {
    type LucideFilledBehavior,
    type LucideIconNode,
    isLucideIconNode,
    resolveLucideFill,
} from "./shared";

export type { LucideFilledBehavior, LucideIconNode };

export interface LucideComponentProps {
    readonly size?: number | string | undefined;
    readonly color?: string | undefined;
    readonly strokeWidth?: number | string | undefined;
    readonly fill?: string | undefined;
    readonly absoluteStrokeWidth?: boolean | undefined;
    readonly className?: string | undefined;
    readonly style?: CSSProperties | undefined;
    readonly [key: string]: unknown;
}

export type LucideIconComponent = ComponentType<LucideComponentProps>;

export interface LucideIconProps extends Omit<
    SVGAttributes<SVGSVGElement>,
    "color" | "fill" | "strokeWidth"
> {
    /** A Lucide React component (from `lucide-react`) or a Lucide `IconNode` tuple array (from `lucide`). */
    readonly icon: LucideIconComponent | LucideIconNode;
    /** Optional replacement icon rendered when the Pureform slot requests a filled icon. */
    readonly filledIcon?: LucideIconComponent | LucideIconNode | undefined;
    /** How to respond when the slot requests `filled` and `filledIcon` is not provided. Defaults to `"none"`. */
    readonly filledBehavior?: LucideFilledBehavior | undefined;
    /** Explicit fill state override. Defaults to `useIconStyle().filled`. */
    readonly filled?: boolean | undefined;
    /** Explicit icon size. Defaults to `"1em"` to inherit the Pureform icon slot size. */
    readonly size?: number | string | undefined;
    /** Explicit icon color. Defaults to `"currentColor"` to inherit the slot color. */
    readonly color?: string | undefined;
    /** Explicit SVG stroke width. */
    readonly strokeWidth?: number | string | undefined;
    /** Explicit SVG fill color. */
    readonly fill?: string | undefined;
    /** Forwarded to `lucide-react` components when rendering a component icon. */
    readonly absoluteStrokeWidth?: boolean | undefined;
}

/** Renders a Lucide icon component or `IconNode` sized and colored for Pureform icon slots. */
export function LucideIcon(props: LucideIconProps): ReactElement {
    const {
        icon,
        filledIcon,
        filledBehavior = "none",
        filled,
        size = "1em",
        color = "currentColor",
        strokeWidth,
        fill,
        absoluteStrokeWidth,
        ...rest
    } = props;

    const slot = useIconStyle();
    const isFilled = filled ?? slot.filled;
    const hasFilledIcon = filledIcon !== undefined;
    const activeIcon = isFilled && hasFilledIcon ? filledIcon : icon;

    const resolved = resolveLucideFill({
        filled: isFilled,
        filledBehavior,
        hasFilledIcon,
        fill,
        strokeWidth,
    });

    if (isLucideIconNode(activeIcon)) {
        return createElement(
            "svg",
            {
                xmlns: "http://www.w3.org/2000/svg",
                width: size,
                height: size,
                viewBox: "0 0 24 24",
                fill: resolved.fill ?? "none",
                stroke: color,
                strokeWidth: resolved.strokeWidth ?? 2,
                strokeLinecap: "round",
                strokeLinejoin: "round",
                ...rest,
            },
            ...activeIcon.map(([tag, attrs], index) =>
                createElement(tag, { key: attrs.key ?? index, ...attrs }),
            ),
        );
    }

    return createElement(activeIcon, {
        ...rest,
        size,
        color,
        ...(resolved.fill !== undefined ? { fill: resolved.fill } : {}),
        ...(resolved.strokeWidth !== undefined
            ? { strokeWidth: resolved.strokeWidth }
            : {}),
        ...(absoluteStrokeWidth !== undefined ? { absoluteStrokeWidth } : {}),
    });
}

/** Creates a reusable React icon component pre-bound to a Lucide component or `IconNode`. */
export function adaptLucide(
    icon: LucideIconComponent | LucideIconNode,
    defaults?: Omit<LucideIconProps, "icon">,
): (props: Omit<LucideIconProps, "icon">) => ReactElement {
    const Adapted = (props: Omit<LucideIconProps, "icon">): ReactElement =>
        createElement(LucideIcon, {
            ...defaults,
            ...props,
            icon,
        });
    const label =
        typeof icon === "function"
            ? icon.name || "Icon"
            : Array.isArray(icon)
              ? "IconNode"
              : "Icon";
    Adapted.displayName = `LucideIcon(${label})`;
    return Adapted;
}
