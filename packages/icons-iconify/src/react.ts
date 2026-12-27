"use client";

import { useIconStyle } from "@pureform/react-web";
import {
    type CSSProperties,
    type ComponentType,
    type ReactElement,
    type ReactNode,
    type SVGAttributes,
    createContext,
    createElement,
    useContext,
    useId,
} from "react";

import {
    type IconifyIconData,
    buildIconifySvg,
    buildIconifySvgAttributes,
} from "./svg";

export { buildIconifySvg };
export type { IconifyIconData };

export interface IconifyRendererProps {
    readonly icon: string;
    readonly width?: number | string | undefined;
    readonly height?: number | string | undefined;
    readonly color?: string | undefined;
    readonly hFlip?: boolean | undefined;
    readonly vFlip?: boolean | undefined;
    readonly rotate?: number | undefined;
    readonly className?: string | undefined;
    readonly style?: CSSProperties | undefined;
    readonly [key: string]: unknown;
}

export type IconifyRenderer = ComponentType<IconifyRendererProps>;

const IconifyContext = createContext<IconifyRenderer | undefined>(undefined);

export interface IconifyProviderProps {
    /** Default renderer for string icon names (for example, `Icon` from `@iconify/react`). */
    readonly renderer: IconifyRenderer;
    readonly children?: ReactNode;
}

/** Provides a default string-name `IconifyRenderer` to descendant `IconifyIcon` components. */
export function IconifyProvider(props: IconifyProviderProps): ReactElement {
    return createElement(
        IconifyContext.Provider,
        { value: props.renderer },
        props.children,
    );
}

export interface IconifyIconProps extends Omit<
    SVGAttributes<SVGSVGElement>,
    "color" | "rotate" | "children"
> {
    /** An `IconifyIconData` object (rendered inline with zero runtime deps) or a string icon name. */
    readonly icon: IconifyIconData | string;
    /** Optional replacement icon rendered when the Pureform slot requests a filled icon. */
    readonly filledIcon?: IconifyIconData | string | undefined;
    /** Explicit fill state override. Defaults to `useIconStyle().filled`. */
    readonly filled?: boolean | undefined;
    /** Explicit icon size. Defaults to `"1em"` to inherit the Pureform icon slot size. */
    readonly size?: number | string | undefined;
    /** Explicit icon color. Defaults to `"currentColor"` to inherit the slot color. */
    readonly color?: string | undefined;
    /** Flip icon horizontally. */
    readonly hFlip?: boolean | undefined;
    /** Flip icon vertically. */
    readonly vFlip?: boolean | undefined;
    /** Rotate icon in 90-degree increments (0, 1, 2, 3). */
    readonly rotate?: number | undefined;
    /** Renderer used when `icon` (or `filledIcon`) is a string name. Overrides `IconifyProvider`. */
    readonly renderer?: IconifyRenderer | undefined;
}

/** Renders an Iconify icon (`IconifyIconData` inline or string via renderer) for Pureform icon slots. */
export function IconifyIcon(props: IconifyIconProps): ReactElement | null {
    const {
        icon,
        filledIcon,
        filled,
        size = "1em",
        color = "currentColor",
        hFlip,
        vFlip,
        rotate,
        renderer,
        className,
        style,
        ...rest
    } = props;

    const slot = useIconStyle();
    const contextRenderer = useContext(IconifyContext);
    const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, "");

    const isFilled = filled ?? slot.filled;
    const activeIcon = isFilled && filledIcon !== undefined ? filledIcon : icon;

    if (typeof activeIcon === "string") {
        const Renderer = renderer ?? contextRenderer;
        if (!Renderer) return null;
        return createElement(Renderer, {
            ...rest,
            icon: activeIcon,
            width: size,
            height: size,
            color,
            ...(hFlip !== undefined ? { hFlip } : {}),
            ...(vFlip !== undefined ? { vFlip } : {}),
            ...(rotate !== undefined ? { rotate } : {}),
            ...(className !== undefined ? { className } : {}),
            ...(style !== undefined ? { style } : {}),
        });
    }

    const attrs = buildIconifySvgAttributes(activeIcon, {
        width: size,
        height: size,
        hFlip,
        vFlip,
        rotate,
        idPrefix,
    });

    return createElement("svg", {
        xmlns: "http://www.w3.org/2000/svg",
        viewBox: attrs.viewBox,
        width: attrs.width,
        height: attrs.height,
        ...rest,
        className,
        style: { color, ...style },
        dangerouslySetInnerHTML: { __html: attrs.body },
    });
}

/** Creates a reusable React icon component pre-bound to an Iconify icon data object or name. */
export function adaptIconify(
    icon: IconifyIconData | string,
    defaults?: Omit<IconifyIconProps, "icon">,
): (props: Omit<IconifyIconProps, "icon">) => ReactElement | null {
    const Adapted = (
        props: Omit<IconifyIconProps, "icon">,
    ): ReactElement | null =>
        createElement(IconifyIcon, {
            ...defaults,
            ...props,
            icon,
        });
    Adapted.displayName =
        typeof icon === "string" ? `IconifyIcon(${icon})` : "IconifyIcon";
    return Adapted;
}
