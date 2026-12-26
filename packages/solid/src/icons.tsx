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
import { hasCssIcon } from "@pureform/styling-web";
import type { JSX } from "@solidjs/web";
import { type Accessor, createContext, For, useContext } from "solid-js";

import { useIconStyle } from "./icon-style";
import { usePureform } from "./provider";

/** A runtime icon override in Solid: a component or render function receiving `IconRenderProps`,
 *  or portable `ResolvedIcon` data. Solid JSX elements are single-instance DOM nodes, so provider
 *  overrides use functions (`() => <MyIcon />`) to give each consumer its own reactive instance. */
export type SolidIconOverride =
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

function StyledResolvedIcon(props: {
    readonly icon: ResolvedIcon;
    readonly options: IconRenderProps;
}): JSX.Element {
    const iconStyle = useIconStyle();
    const filled = () => props.options.filled ?? iconStyle().filled;
    const size = () => {
        const s = props.options.size ?? iconStyle().size;
        return s !== undefined ? `${s}px` : "1em";
    };
    const color = () =>
        props.options.color ?? iconStyle().color ?? "currentColor";
    const paths = () =>
        filled() && props.icon.filledPaths
            ? props.icon.filledPaths
            : props.icon.paths;
    return (
        <svg
            viewBox={props.icon.viewBox}
            width={size()}
            height={size()}
            fill={color()}
            class={props.options.className}
            aria-hidden="true"
        >
            <For each={paths()}>{(d) => <path d={d} />}</For>
        </svg>
    );
}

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
        return <StyledIconOverride render={override} options={props} />;
    }
    if (isResolvedIcon(override)) {
        return <StyledResolvedIcon icon={override} options={props} />;
    }
    return null;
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
            const rendered = renderOverride(override, {
                filled: resolvedOptions?.filled,
                size: resolvedOptions?.size,
                color: resolvedOptions?.color,
                className: resolvedOptions?.className,
            });
            if (resolvedOptions?.mirror) {
                return (
                    <span
                        data-pf-mirror=""
                        style={{
                            display: "inline-flex",
                            ...(state().dir === "rtl"
                                ? { transform: "scaleX(-1)" }
                                : undefined),
                        }}
                    >
                        {rendered}
                    </span>
                );
            }
            return rendered;
        }
        const registry = state().registry;
        if (
            registry &&
            hasCssIcon(
                registry,
                component,
                resolvedRole,
                resolvedOptions?.semantic,
            )
        ) {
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
