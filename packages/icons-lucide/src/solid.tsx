import { useIconStyle } from "@pureform/solid-web";
import { type JSX, dynamic } from "@solidjs/web";
import { For, Show, createMemo, merge, omit } from "solid-js";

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
    readonly class?: JSX.HTMLAttributes<SVGSVGElement>["class"] | undefined;
    readonly style?: JSX.HTMLAttributes<SVGSVGElement>["style"] | undefined;
    readonly [key: string]: unknown;
}

export type LucideIconComponent = (props: LucideComponentProps) => JSX.Element;

export interface LucideIconProps extends Omit<
    JSX.SvgSVGAttributes<SVGSVGElement>,
    "color" | "fill" | "stroke-width"
> {
    /** A Lucide Solid component or a Lucide `IconNode` tuple array (from `lucide`). */
    readonly icon: LucideIconComponent | LucideIconNode;
    /** Optional replacement icon rendered when the Pureform slot requests a filled icon. */
    readonly filledIcon?: LucideIconComponent | LucideIconNode | undefined;
    /** How to respond when the slot requests `filled` and `filledIcon` is not provided. Defaults to `"none"`. */
    readonly filledBehavior?: LucideFilledBehavior | undefined;
    /** Explicit fill state override. Defaults to `useIconStyle()().filled`. */
    readonly filled?: boolean | undefined;
    /** Explicit icon size. Defaults to `"1em"` to inherit the Pureform icon slot size. */
    readonly size?: number | string | undefined;
    /** Explicit icon color. Defaults to `"currentColor"` to inherit the slot color. */
    readonly color?: string | undefined;
    /** Explicit SVG stroke width. */
    readonly strokeWidth?: number | string | undefined;
    /** Explicit SVG fill color. */
    readonly fill?: string | undefined;
    /** Forwarded to Lucide components when rendering a component icon. */
    readonly absoluteStrokeWidth?: boolean | undefined;
}

function LucideNodeChild(props: {
    readonly tag: string;
    readonly attrs: Readonly<Record<string, string | number>>;
}): JSX.Element {
    const Tag = dynamic(() => props.tag);
    return <Tag {...props.attrs} />;
}

/** Renders a Lucide icon component or `IconNode` sized and colored for Pureform icon slots. */
export function LucideIcon(props: LucideIconProps): JSX.Element {
    const rest = omit(
        props,
        "icon",
        "filledIcon",
        "filledBehavior",
        "filled",
        "size",
        "color",
        "strokeWidth",
        "fill",
        "absoluteStrokeWidth",
    );

    const slot = useIconStyle();
    const isFilled = createMemo(() => props.filled ?? slot().filled);
    const hasFilledIcon = createMemo(() => props.filledIcon !== undefined);
    const activeIcon = createMemo(() =>
        isFilled() && props.filledIcon !== undefined
            ? props.filledIcon
            : props.icon,
    );
    const resolved = createMemo(() =>
        resolveLucideFill({
            filled: isFilled(),
            filledBehavior: props.filledBehavior ?? "none",
            hasFilledIcon: hasFilledIcon(),
            fill: props.fill,
            strokeWidth: props.strokeWidth,
        }),
    );

    const ActiveComponent = dynamic(() => {
        const current = activeIcon();
        return isLucideIconNode(current)
            ? () => null
            : (current as LucideIconComponent);
    });

    return (
        <Show
            when={isLucideIconNode(activeIcon()) ? activeIcon() : undefined}
            fallback={
                <ActiveComponent
                    {...rest}
                    size={props.size ?? "1em"}
                    color={props.color ?? "currentColor"}
                    fill={resolved().fill}
                    strokeWidth={resolved().strokeWidth}
                    absoluteStrokeWidth={props.absoluteStrokeWidth}
                />
            }
        >
            {(node) => (
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width={props.size ?? "1em"}
                    height={props.size ?? "1em"}
                    viewBox="0 0 24 24"
                    fill={resolved().fill ?? "none"}
                    stroke={props.color ?? "currentColor"}
                    stroke-width={resolved().strokeWidth ?? 2}
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    {...rest}
                >
                    <For each={node() as LucideIconNode}>
                        {([tag, attrs]) => (
                            <LucideNodeChild tag={tag} attrs={attrs} />
                        )}
                    </For>
                </svg>
            )}
        </Show>
    );
}

/** Creates a reusable Solid icon component pre-bound to a Lucide component or `IconNode`. */
export function adaptLucide(
    icon: LucideIconComponent | LucideIconNode,
    defaults?: Omit<LucideIconProps, "icon">,
): (props: Omit<LucideIconProps, "icon">) => JSX.Element {
    return (props: Omit<LucideIconProps, "icon">): JSX.Element => {
        const merged = merge(defaults ?? {}, props, {
            icon,
        }) as LucideIconProps;
        return <LucideIcon {...merged} />;
    };
}
