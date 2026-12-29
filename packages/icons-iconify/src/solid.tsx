import { useIconStyle } from "@pureform/solid-web";
import { type JSX, dynamic } from "@solidjs/web";
import {
    Show,
    createContext,
    createMemo,
    createUniqueId,
    isStatic,
    merge,
    omit,
    useContext,
} from "solid-js";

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
    readonly class?: JSX.HTMLAttributes<SVGSVGElement>["class"] | undefined;
    readonly style?: JSX.HTMLAttributes<SVGSVGElement>["style"] | undefined;
    readonly [key: string]: unknown;
}

export type IconifyRenderer = (props: IconifyRendererProps) => JSX.Element;

const IconifyContext = createContext<(() => IconifyRenderer) | null>(null);

export interface IconifyProviderProps {
    /** Default renderer for string icon names. */
    readonly renderer: IconifyRenderer;
    readonly children?: JSX.Element;
}

/** Provides a default string-name `IconifyRenderer` to descendant `IconifyIcon` components. */
export function IconifyProvider(props: IconifyProviderProps): JSX.Element {
    return (
        <IconifyContext value={() => props.renderer}>
            {props.children}
        </IconifyContext>
    );
}

export interface IconifyIconProps extends Omit<
    JSX.SvgSVGAttributes<SVGSVGElement>,
    "color" | "rotate" | "children"
> {
    /** An `IconifyIconData` object (rendered inline with zero runtime deps) or a string icon name. */
    readonly icon: IconifyIconData | string;
    /** Optional replacement icon rendered when the Pureform slot requests a filled icon. */
    readonly filledIcon?: IconifyIconData | string | undefined;
    /** Explicit fill state override. Defaults to `useIconStyle()().filled`. */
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

function IconifyRendererBranch(props: {
    readonly renderer: IconifyRenderer | undefined;
    readonly rest: Record<string, unknown>;
    readonly icon: string;
    readonly size: number | string;
    readonly color: string;
    readonly hFlip: boolean | undefined;
    readonly vFlip: boolean | undefined;
    readonly rotate: number | undefined;
    readonly style: JSX.HTMLAttributes<SVGSVGElement>["style"] | undefined;
}): JSX.Element {
    const RendererTag = dynamic(() => props.renderer ?? (() => null));
    return (
        <RendererTag
            {...props.rest}
            icon={props.icon}
            width={props.size}
            height={props.size}
            color={props.color}
            hFlip={props.hFlip}
            vFlip={props.vFlip}
            rotate={props.rotate}
            style={props.style}
        />
    );
}

function IconifyInlineSvg(props: {
    readonly data: IconifyIconData;
    readonly rest: Record<string, unknown>;
    readonly size: number | string;
    readonly color: string;
    readonly hFlip: boolean | undefined;
    readonly vFlip: boolean | undefined;
    readonly rotate: number | undefined;
    readonly style: JSX.HTMLAttributes<SVGSVGElement>["style"] | undefined;
}): JSX.Element {
    const idPrefix = createUniqueId().replace(/[^a-zA-Z0-9_-]/g, "");
    const attrs = createMemo(() =>
        buildIconifySvgAttributes(props.data, {
            width: props.size,
            height: props.size,
            hFlip: props.hFlip,
            vFlip: props.vFlip,
            rotate: props.rotate,
            idPrefix,
        }),
    );
    const mergedStyle = (): JSX.CSSProperties | string => {
        const defaultColor = props.color;
        if (typeof props.style === "string") {
            const trimmed = props.style.trim();
            return trimmed
                ? `color: ${defaultColor}; ${trimmed}`
                : `color: ${defaultColor}`;
        }
        const base: JSX.CSSProperties = {
            color: defaultColor,
        };
        if (props.style && typeof props.style === "object") {
            return { ...base, ...props.style };
        }
        return base;
    };

    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox={attrs().viewBox}
            width={attrs().width}
            height={attrs().height}
            {...props.rest}
            style={mergedStyle()}
            innerHTML={attrs().body}
        />
    );
}

/** Renders an Iconify icon (`IconifyIconData` inline or string via renderer) for Pureform icon slots. */
export function IconifyIcon(props: IconifyIconProps): JSX.Element {
    const rest = omit(
        props,
        "icon",
        "filledIcon",
        "filled",
        "size",
        "color",
        "hFlip",
        "vFlip",
        "rotate",
        "renderer",
        "style",
    );

    const slot = useIconStyle();
    const contextRenderer = useContext(IconifyContext);

    const isFilled = () => props.filled ?? slot().filled;
    const activeIcon = () =>
        isFilled() && props.filledIcon !== undefined
            ? props.filledIcon
            : props.icon;
    const activeRenderer = () => props.renderer ?? contextRenderer?.();

    const staticIcons =
        isStatic(props, "icon") && isStatic(props, "filledIcon");

    if (
        staticIcons &&
        typeof props.icon !== "string" &&
        (props.filledIcon === undefined ||
            typeof props.filledIcon !== "string")
    ) {
        return (
            <IconifyInlineSvg
                data={activeIcon() as IconifyIconData}
                rest={rest}
                size={props.size ?? "1em"}
                color={props.color ?? "currentColor"}
                hFlip={props.hFlip}
                vFlip={props.vFlip}
                rotate={props.rotate}
                style={props.style}
            />
        );
    }

    if (
        staticIcons &&
        typeof props.icon === "string" &&
        (props.filledIcon === undefined ||
            typeof props.filledIcon === "string")
    ) {
        return (
            <IconifyRendererBranch
                renderer={activeRenderer()}
                rest={rest}
                icon={activeIcon() as string}
                size={props.size ?? "1em"}
                color={props.color ?? "currentColor"}
                hFlip={props.hFlip}
                vFlip={props.vFlip}
                rotate={props.rotate}
                style={props.style}
            />
        );
    }

    return (
        <Show
            when={
                typeof activeIcon() === "string"
                    ? (activeIcon() as string)
                    : undefined
            }
            fallback={
                <IconifyInlineSvg
                    data={activeIcon() as IconifyIconData}
                    rest={rest}
                    size={props.size ?? "1em"}
                    color={props.color ?? "currentColor"}
                    hFlip={props.hFlip}
                    vFlip={props.vFlip}
                    rotate={props.rotate}
                    style={props.style}
                />
            }
        >
            {(name) => (
                <IconifyRendererBranch
                    renderer={activeRenderer()}
                    rest={rest}
                    icon={name()}
                    size={props.size ?? "1em"}
                    color={props.color ?? "currentColor"}
                    hFlip={props.hFlip}
                    vFlip={props.vFlip}
                    rotate={props.rotate}
                    style={props.style}
                />
            )}
        </Show>
    );
}

/** Creates a reusable Solid icon component pre-bound to an Iconify icon data object or name. */
export function adaptIconify(
    icon: IconifyIconData | string,
    defaults?: Omit<IconifyIconProps, "icon">,
): (props: Omit<IconifyIconProps, "icon">) => JSX.Element {
    return (props: Omit<IconifyIconProps, "icon">): JSX.Element => {
        const merged = (
            defaults !== undefined
                ? merge(defaults, props, { icon })
                : merge(props, { icon })
        ) as IconifyIconProps;
        return <IconifyIcon {...merged} />;
    };
}
