import { useIconStyle } from "@pureform/react-native";
import {
    type ComponentType,
    type ReactElement,
    type ReactNode,
    createContext,
    createElement,
    useContext,
} from "react";
import { SvgXml, type XmlProps } from "react-native-svg";

import { type IconifyIconData, buildIconifySvg } from "./svg";

export { buildIconifySvg };
export type { IconifyIconData };

export interface IconifyRendererProps {
    readonly icon: string;
    readonly width?: number | undefined;
    readonly height?: number | undefined;
    readonly color?: string | undefined;
    readonly hFlip?: boolean | undefined;
    readonly vFlip?: boolean | undefined;
    readonly rotate?: number | undefined;
    readonly [key: string]: unknown;
}

export type IconifyRenderer = ComponentType<IconifyRendererProps>;

const IconifyContext = createContext<IconifyRenderer | undefined>(undefined);

export interface IconifyProviderProps {
    /** Default renderer for string icon names on React Native. */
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
    XmlProps,
    "xml" | "width" | "height" | "color"
> {
    /** An `IconifyIconData` object (rendered via `react-native-svg`'s `SvgXml`) or a string icon name. */
    readonly icon: IconifyIconData | string;
    /** Optional replacement icon rendered when the Pureform slot requests a filled icon. */
    readonly filledIcon?: IconifyIconData | string | undefined;
    /** Explicit fill state override. Defaults to `useIconStyle().filled`. */
    readonly filled?: boolean | undefined;
    /** Explicit icon size in logical pixels. Defaults to `useIconStyle().size ?? 24`. */
    readonly size?: number | undefined;
    /** Explicit icon color. Defaults to `useIconStyle().color`. */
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

/** Renders an Iconify icon on React Native using `SvgXml` or a custom string renderer. */
export function IconifyIcon(props: IconifyIconProps): ReactElement | null {
    const {
        icon,
        filledIcon,
        filled,
        size,
        color,
        hFlip,
        vFlip,
        rotate,
        renderer,
        ...rest
    } = props;

    const slot = useIconStyle();
    const contextRenderer = useContext(IconifyContext);

    const isFilled = filled ?? slot.filled;
    const activeIcon = isFilled && filledIcon !== undefined ? filledIcon : icon;
    const resolvedSize = size ?? slot.size ?? 24;
    const resolvedColor = color ?? slot.color;

    if (typeof activeIcon === "string") {
        const Renderer = renderer ?? contextRenderer;
        if (!Renderer) return null;
        return createElement(Renderer, {
            ...(rest as Record<string, unknown>),
            icon: activeIcon,
            width: resolvedSize,
            height: resolvedSize,
            ...(resolvedColor !== undefined ? { color: resolvedColor } : {}),
            ...(hFlip !== undefined ? { hFlip } : {}),
            ...(vFlip !== undefined ? { vFlip } : {}),
            ...(rotate !== undefined ? { rotate } : {}),
        });
    }

    const xml = buildIconifySvg(activeIcon, {
        width: resolvedSize,
        height: resolvedSize,
        hFlip,
        vFlip,
        rotate,
    });

    return createElement(SvgXml, {
        ...rest,
        xml,
        width: resolvedSize,
        height: resolvedSize,
        ...(resolvedColor !== undefined ? { color: resolvedColor } : {}),
    });
}

/** Creates a reusable React Native icon component pre-bound to an Iconify icon data object or name. */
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
