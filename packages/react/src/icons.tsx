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
import { hasCssIcon } from "@pureform/styling-web";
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

const REACT_MEMO_TYPE = Symbol.for("react.memo");
const REACT_FORWARD_REF_TYPE = Symbol.for("react.forward_ref");

const isComponentType = (
    value: unknown,
): value is ComponentType<IconRenderProps> => {
    if (typeof value === "function") return true;
    if (typeof value !== "object" || value === null) return false;
    const tag = (value as { $$typeof?: unknown }).$$typeof;
    return tag === REACT_MEMO_TYPE || tag === REACT_FORWARD_REF_TYPE;
};

function StyledResolvedIcon({
    icon,
    options,
}: {
    readonly icon: ResolvedIcon;
    readonly options: IconRenderProps;
}): ReactNode {
    const iconStyle = useIconStyle();
    const filled = options.filled ?? iconStyle.filled;
    const size = options.size ?? iconStyle.size;
    const color = options.color ?? iconStyle.color;
    const paths = filled && icon.filledPaths ? icon.filledPaths : icon.paths;
    const dim = size !== undefined ? `${size}px` : "1em";
    return (
        <svg
            viewBox={icon.viewBox}
            width={dim}
            height={dim}
            fill={color ?? "currentColor"}
            className={options.className}
            aria-hidden="true"
        >
            {paths.map((d, index) => (
                <path key={index} d={d} />
            ))}
        </svg>
    );
}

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
    if (isComponentType(override)) {
        return <StyledIconOverride Component={override} options={props} />;
    }
    if (!isValidElement(override) && isResolvedIcon(override)) {
        return <StyledResolvedIcon icon={override} options={props} />;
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
    const { registry, dir } = useComponentState();
    const override = lookupProviderIcon(
        icons,
        component,
        role as string,
        options?.semantic,
    );
    if (override !== undefined) {
        const rendered = renderOverride(override, {
            filled: options?.filled,
            size: options?.size,
            color: options?.color,
            className: options?.className,
        });
        if (options?.mirror) {
            return (
                <span
                    data-pf-mirror=""
                    style={{
                        display: "inline-flex",
                        ...(dir === "rtl"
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
    if (
        registry &&
        hasCssIcon(registry, component, role as string, options?.semantic)
    ) {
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
