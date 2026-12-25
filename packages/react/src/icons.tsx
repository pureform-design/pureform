// Runtime icon context and `useIcon` hook for React. Kept in a dedicated context separate from
// `PureformContext` so switching themes never re-renders components using icons.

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
import {
    type ComponentType,
    createContext,
    type CSSProperties,
    isValidElement,
    type ReactNode,
    useContext,
} from "react";

import { useIconStyle } from "./icon-style";
import { useComponentState } from "./provider";

/** A runtime icon override in React: an element/node, a component or render function receiving
 *  `IconRenderProps`, or portable `ResolvedIcon` data. */
export type ReactIconOverride =
    | ReactNode
    | ComponentType<IconRenderProps>
    | ResolvedIcon;

/** Runtime icon map accepted by `<PureformProvider icons={...}>` in React. */
export type ReactProviderIcons = ProviderIcons<ReactIconOverride>;

export const IconContext = createContext<ReactProviderIcons>(
    EMPTY_PROVIDER_ICONS as ReactProviderIcons,
);

/** Options for `useIcon`. */
export interface UseIconOptions extends IconRenderProps {
    /** Semantic icon name to check in provider overrides when it differs from `role`. */
    readonly semantic?: string | undefined;
    /** Whether the icon mirrors horizontally under `dir="rtl"`. */
    readonly mirror?: boolean | undefined;
    /** Built-in fallback rendered when no provider override exists and the registry has no
     *  build-time CSS icons (`registry.cssIcons === false`). */
    readonly fallback?: ReactNode | undefined;
}

const renderResolvedIcon = (
    icon: ResolvedIcon,
    props?: IconRenderProps,
): ReactNode => {
    const paths =
        props?.filled && icon.filledPaths ? icon.filledPaths : icon.paths;
    const size = props?.size !== undefined ? `${props.size}px` : "1em";
    return (
        <svg
            viewBox={icon.viewBox}
            width={size}
            height={size}
            fill={props?.color ?? "currentColor"}
            className={props?.className}
            aria-hidden="true"
        >
            {paths.map((d, index) => (
                <path key={index} d={d} />
            ))}
        </svg>
    );
};

function StyledIconOverride({
    Component,
    options,
}: {
    readonly Component: ComponentType<IconRenderProps>;
    readonly options: IconRenderProps;
}): ReactNode {
    const iconStyle = useIconStyle();
    return (
        <Component
            filled={options.filled ?? iconStyle.filled}
            size={options.size ?? iconStyle.size}
            color={options.color ?? iconStyle.color}
            className={options.className}
        />
    );
}

const renderOverride = (
    override: ReactIconOverride,
    props: IconRenderProps,
): ReactNode => {
    if (typeof override === "function") {
        return (
            <StyledIconOverride
                Component={override as ComponentType<IconRenderProps>}
                options={props}
            />
        );
    }
    if (!isValidElement(override) && isResolvedIcon(override)) {
        return renderResolvedIcon(override, props);
    }
    return override as ReactNode;
};

/** Resolves a component icon role from the nearest `<PureformProvider icons={...}>`, falling
 *  back to build-time CSS mask icons (`registry.cssIcons`) and then `options.fallback`. */
export function useIcon<C extends IconComponentName>(
    component: C,
    role: IconRoleFor<C>,
    options?: UseIconOptions,
): ReactNode {
    const icons = useContext(IconContext);
    const { registry } = useComponentState();
    const override = lookupProviderIcon(
        icons,
        component,
        role as string,
        options?.semantic,
    );
    if (override !== undefined) {
        return renderOverride(override, {
            filled: options?.filled,
            size: options?.size,
            color: options?.color,
            className: options?.className,
        });
    }
    if (registry?.cssIcons) {
        const style: CSSProperties = {
            ...(cssIconStyle(
                component,
                role as string,
                options,
                registry.vars.tokenPrefix,
            ) as CSSProperties),
            ...(options?.size !== undefined
                ? { fontSize: `${options.size}px` }
                : undefined),
        };
        return (
            <span
                data-pf-icon=""
                data-pf-filled={options?.filled ? "" : undefined}
                data-pf-mirror={options?.mirror ? "" : undefined}
                className={options?.className}
                aria-hidden="true"
                style={style}
            />
        );
    }
    return options?.fallback ?? null;
}
