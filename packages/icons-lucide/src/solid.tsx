import { useIconStyle } from "@pureform/solid-web";
import { type JSX, dynamic, isServer } from "@solidjs/web";
import { Show, isHydrating, isStatic, merge, omit } from "solid-js";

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

const SVG_NS = "http://www.w3.org/2000/svg";
// `null` marks nodes with getter-backed (reactive) attributes that must use the JSX path.
const iconNodeTemplateCache = new WeakMap<
    LucideIconNode,
    readonly SVGElement[] | null
>();

function cloneIconNodeChildren(node: LucideIconNode): SVGElement[] | null {
    let template = iconNodeTemplateCache.get(node);
    if (template === undefined) {
        const created: SVGElement[] = [];
        for (let i = 0; i < node.length; i++) {
            const [tag, attrs] = node[i]!;
            const el = document.createElementNS(SVG_NS, tag);
            for (const key in attrs) {
                if (!Object.hasOwn(attrs, key)) continue;
                const desc = Object.getOwnPropertyDescriptor(attrs, key);
                if (desc && typeof desc.get === "function") {
                    iconNodeTemplateCache.set(node, null);
                    return null;
                }
                const value = attrs[key];
                if (value !== undefined) {
                    el.setAttribute(key, String(value));
                }
            }
            created.push(el);
        }
        template = created;
        iconNodeTemplateCache.set(node, template);
    }
    if (template === null) {
        return null;
    }
    const result = new Array<SVGElement>(template.length);
    for (let i = 0; i < template.length; i++) {
        result[i] = template[i]!.cloneNode(false) as SVGElement;
    }
    return result;
}

function renderJsxNodeChild(
    tag: string,
    attrs: Readonly<Record<string, string | number>>,
): JSX.Element {
    switch (tag) {
        case "path":
            return <path {...attrs} />;
        case "circle":
            return <circle {...attrs} />;
        case "rect":
            return <rect {...attrs} />;
        case "line":
            return <line {...attrs} />;
        case "polyline":
            return <polyline {...attrs} />;
        case "polygon":
            return <polygon {...attrs} />;
        case "ellipse":
            return <ellipse {...attrs} />;
        default: {
            const Tag = dynamic(() => tag, { static: true });
            return <Tag {...attrs} />;
        }
    }
}

function renderIconNodeChildren(node: LucideIconNode): JSX.Element {
    if (!isServer && !isHydrating()) {
        const cloned = cloneIconNodeChildren(node);
        if (cloned !== null) {
            return cloned;
        }
    }
    return node.map(([tag, attrs]) => renderJsxNodeChild(tag, attrs));
}

function LucideComponentBranch(props: {
    readonly component: LucideIconComponent;
    readonly rest: Record<string, unknown>;
    readonly size: number | string;
    readonly color: string;
    readonly fill: string | undefined;
    readonly strokeWidth: number | string | undefined;
    readonly absoluteStrokeWidth: boolean | undefined;
}): JSX.Element {
    const ActiveComponent = dynamic(() => props.component);
    return (
        <ActiveComponent
            {...props.rest}
            size={props.size}
            color={props.color}
            fill={props.fill}
            strokeWidth={props.strokeWidth}
            absoluteStrokeWidth={props.absoluteStrokeWidth}
        />
    );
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
    const isFilled = () => props.filled ?? slot().filled;
    const activeIcon = () =>
        isFilled() && props.filledIcon !== undefined
            ? props.filledIcon
            : props.icon;
    const resolved = () =>
        resolveLucideFill({
            filled: isFilled(),
            filledBehavior: props.filledBehavior ?? "none",
            hasFilledIcon: props.filledIcon !== undefined,
            fill: props.fill,
            strokeWidth: props.strokeWidth,
        });

    const renderSvg = (children: JSX.Element | (() => JSX.Element)) => (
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
            {children as JSX.Element}
        </svg>
    );

    const staticIconNode =
        isStatic(props, "icon") &&
        isStatic(props, "filledIcon") &&
        isLucideIconNode(props.icon) &&
        (props.filledIcon === undefined || isLucideIconNode(props.filledIcon));

    if (staticIconNode) {
        if (props.filledIcon === undefined) {
            return renderSvg(
                renderIconNodeChildren(props.icon as LucideIconNode),
            );
        }
        return renderSvg(() =>
            renderIconNodeChildren(activeIcon() as LucideIconNode),
        );
    }

    return (
        <Show
            when={
                isLucideIconNode(activeIcon())
                    ? (activeIcon() as LucideIconNode)
                    : undefined
            }
            fallback={
                <LucideComponentBranch
                    component={activeIcon() as LucideIconComponent}
                    rest={rest}
                    size={props.size ?? "1em"}
                    color={props.color ?? "currentColor"}
                    fill={resolved().fill}
                    strokeWidth={resolved().strokeWidth}
                    absoluteStrokeWidth={props.absoluteStrokeWidth}
                />
            }
        >
            {(node) => renderSvg(() => renderIconNodeChildren(node()))}
        </Show>
    );
}

/** Creates a reusable Solid icon component pre-bound to a Lucide component or `IconNode`. */
export function adaptLucide(
    icon: LucideIconComponent | LucideIconNode,
    defaults?: Omit<LucideIconProps, "icon">,
): (props: Omit<LucideIconProps, "icon">) => JSX.Element {
    return (props: Omit<LucideIconProps, "icon">): JSX.Element => {
        const merged = (
            defaults !== undefined
                ? merge(defaults, props, { icon })
                : merge(props, { icon })
        ) as LucideIconProps;
        return <LucideIcon {...merged} />;
    };
}
