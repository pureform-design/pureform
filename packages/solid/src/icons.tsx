// Runtime icon context and `useIcon` hook for Solid. Kept in a dedicated context separate from
// `PureformContext` so switching themes never re-runs components using icons.

import {
    EMPTY_PROVIDER_ICONS,
    isResolvedIcon,
    lookupProviderIcon,
} from "@pureform/binding-core";
import type {
    IconComponentName,
    IconRenderProps,
    IconRoleFor,
    ProviderIcons,
} from "@pureform/binding-core";
import { cssIconStyle } from "@pureform/binding-web";
import type { ResolvedIcon } from "@pureform/styling";
import type { JSX } from "@solidjs/web";
import { type Accessor, createContext, For, useContext } from "solid-js";

import { useIconStyle } from "./icon-style";
import { usePureform } from "./provider";

/** A runtime icon override in Solid: an element/node, a component or render function receiving
 *  `IconRenderProps`, or portable `ResolvedIcon` data. */
export type SolidIconOverride =
    | JSX.Element
    | ((props: IconRenderProps) => JSX.Element)
    | ResolvedIcon;

/** Runtime icon map accepted by `<PureformProvider icons={...}>` in Solid. */
export type SolidProviderIcons = ProviderIcons<SolidIconOverride>;

export const IconContext = createContext<Accessor<SolidProviderIcons>>(
    () => EMPTY_PROVIDER_ICONS as SolidProviderIcons,
);

/** Options for `useIcon`. */
export interface UseIconOptions extends IconRenderProps {
    /** Semantic icon name to check in provider overrides when it differs from `role`. */
    readonly semantic?: string | undefined;
    /** Whether the icon mirrors horizontally under `dir="rtl"`. */
    readonly mirror?: boolean | undefined;
    /** Built-in fallback rendered when no provider override exists and the registry has no
     *  build-time CSS icons (`registry.cssIcons === false`). */
    readonly fallback?: (() => JSX.Element) | undefined;
}

const renderResolvedIcon = (
    icon: ResolvedIcon,
    props?: IconRenderProps,
): JSX.Element => {
    const paths =
        props?.filled && icon.filledPaths ? icon.filledPaths : icon.paths;
    const size = props?.size !== undefined ? `${props.size}px` : "1em";
    return (
        <svg
            viewBox={icon.viewBox}
            width={size}
            height={size}
            fill={props?.color ?? "currentColor"}
            class={props?.className}
            aria-hidden="true"
        >
            <For each={paths}>{(d) => <path d={d} />}</For>
        </svg>
    );
};

const isDomNode = (value: unknown): boolean =>
    typeof Node !== "undefined" && value instanceof Node;

function StyledIconOverride(props: {
    readonly render: (p: IconRenderProps) => JSX.Element;
    readonly options: IconRenderProps;
}): JSX.Element {
    const iconStyle = useIconStyle();
    return (
        <>
            {props.render({
                filled: props.options.filled ?? iconStyle().filled,
                size: props.options.size ?? iconStyle().size,
                color: props.options.color ?? iconStyle().color,
                className: props.options.className,
            })}
        </>
    );
}

const renderOverride = (
    override: SolidIconOverride,
    props: IconRenderProps,
): JSX.Element => {
    if (typeof override === "function") {
        return (
            <StyledIconOverride
                render={override as (p: IconRenderProps) => JSX.Element}
                options={props}
            />
        );
    }
    if (!isDomNode(override) && isResolvedIcon(override)) {
        return renderResolvedIcon(override, props);
    }
    return override as JSX.Element;
};

/** Resolves a component icon role from the nearest `<PureformProvider icons={...}>`, falling
 *  back to build-time CSS mask icons (`registry.cssIcons`) and then `options.fallback`. Returns a
 *  reactive accessor for use in JSX (`{icon()}`). */
export function useIcon<C extends IconComponentName>(
    component: C,
    role: IconRoleFor<C> | Accessor<IconRoleFor<C>>,
    options?: UseIconOptions | Accessor<UseIconOptions>,
): Accessor<JSX.Element> {
    const icons = useContext(IconContext);
    const state = usePureform();
    return () => {
        const resolvedRole = (
            typeof role === "function" ? role() : role
        ) as string;
        const resolvedOptions =
            typeof options === "function" ? options() : options;
        const override = lookupProviderIcon(
            icons(),
            component,
            resolvedRole,
            resolvedOptions?.semantic,
        );
        if (override !== undefined) {
            return renderOverride(override, {
                filled: resolvedOptions?.filled,
                size: resolvedOptions?.size,
                color: resolvedOptions?.color,
                className: resolvedOptions?.className,
            });
        }
        const registry = state().registry;
        if (registry?.cssIcons) {
            const style: JSX.CSSProperties = {
                ...(cssIconStyle(
                    component,
                    resolvedRole,
                    resolvedOptions,
                    registry.vars.tokenPrefix,
                ) as JSX.CSSProperties),
                ...(resolvedOptions?.size !== undefined
                    ? { "font-size": `${resolvedOptions.size}px` }
                    : undefined),
            };
            return (
                <span
                    data-pf-icon=""
                    data-pf-filled={resolvedOptions?.filled ? "" : undefined}
                    data-pf-mirror={resolvedOptions?.mirror ? "" : undefined}
                    class={resolvedOptions?.className}
                    aria-hidden="true"
                    style={style}
                />
            );
        }
        return resolvedOptions?.fallback ? resolvedOptions.fallback() : null;
    };
}
