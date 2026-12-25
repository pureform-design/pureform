// Runtime icon context and `useIcon` hook for React Native. Resolves runtime provider overrides
// first, then pre-resolved per-theme `registry.icons` tables in O(1), rendering via
// `engine.Icon` (react-native-svg) when `engine.svg` is true or `<Glyph />` when false.

import {
    EMPTY_PROVIDER_ICONS,
    isResolvedIcon,
    lookupProviderIcon,
    warnOnce,
} from "@pureform/binding-core";
import type {
    IconComponentName,
    IconRenderProps,
    IconRoleFor,
    ProviderIcons,
} from "@pureform/binding-core";
import type { ResolvedIcon } from "@pureform/styling";
import {
    type ComponentType,
    createContext,
    isValidElement,
    type ReactNode,
    useContext,
} from "react";

import type { MotionEngine } from "./engine";
import { isDev } from "./env";
import { Glyph, useIconStyle } from "./icon-style";
import { usePureform } from "./provider";

/** A runtime icon override in React Native: a ReactNode, a component or render function receiving
 *  `IconRenderProps`, or portable `ResolvedIcon` data. */
export type NativeIconOverride =
    | ReactNode
    | ComponentType<IconRenderProps>
    | ResolvedIcon;

/** Runtime icon map accepted by `<PureformProvider icons={...}>` in React Native. */
export type NativeProviderIcons = ProviderIcons<NativeIconOverride>;

export const IconContext = createContext<NativeProviderIcons>(
    EMPTY_PROVIDER_ICONS as NativeProviderIcons,
);

/** Options for `useIcon`. */
export interface UseIconOptions extends IconRenderProps {
    /** Semantic icon name to check when it differs from `role`. */
    readonly semantic?: string | undefined;
    /** Built-in fallback rendered when no provider override or build-time icon exists. */
    readonly fallback?: ReactNode | undefined;
}

function StyledResolvedNativeIcon({
    icon,
    engine,
    options,
}: {
    readonly icon: ResolvedIcon;
    readonly engine: MotionEngine;
    readonly options: IconRenderProps;
}): ReactNode {
    const iconStyle = useIconStyle();
    const filled = options.filled ?? iconStyle.filled;
    const size = options.size ?? iconStyle.size;
    const color = options.color ?? iconStyle.color;
    const paths = filled && icon.filledPaths ? icon.filledPaths : icon.paths;
    const SvgIconComponent = engine.Icon!;
    return (
        <SvgIconComponent
            viewBox={icon.viewBox}
            paths={paths}
            size={size}
            color={color}
        />
    );
}

function StyledNativeIconOverride({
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

const renderResolvedNativeIcon = (
    icon: ResolvedIcon,
    engine: MotionEngine,
    props: IconRenderProps,
    component: string,
    role: string,
): ReactNode => {
    if (engine.svg && engine.Icon) {
        return (
            <StyledResolvedNativeIcon
                icon={icon}
                engine={engine}
                options={props}
            />
        );
    }
    if (icon.fallback !== undefined) {
        return <Glyph glyph={icon.fallback} />;
    }
    if (isDev) {
        warnOnce(
            `pureform: icon "${component}.${role}" has no text fallback for a non-SVG React Native engine. Provide a fallback string in icon(..., { fallback }) or use an SVG engine (@pureform/react-native/svg).`,
        );
    }
    return null;
};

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

const renderOverride = (
    override: NativeIconOverride,
    engine: MotionEngine,
    props: IconRenderProps,
    component: string,
    role: string,
): ReactNode => {
    if (isComponentType(override)) {
        return (
            <StyledNativeIconOverride Component={override} options={props} />
        );
    }
    if (!isValidElement(override) && isResolvedIcon(override)) {
        return renderResolvedNativeIcon(
            override,
            engine,
            props,
            component,
            role,
        );
    }
    if (typeof override === "string") {
        return <Glyph glyph={override} />;
    }
    return override as ReactNode;
};

/** Resolves a component icon role from `<PureformProvider icons={...}>`, then from the
 *  pre-resolved per-theme `registry.icons` table, falling back to `options.fallback`. */
export function useIcon<C extends IconComponentName>(
    component: C,
    role: IconRoleFor<C>,
    options?: UseIconOptions,
): ReactNode {
    const icons = useContext(IconContext);
    const state = usePureform();
    const renderProps: IconRenderProps = {
        filled: options?.filled,
        size: options?.size,
        color: options?.color,
        className: options?.className,
    };
    const roleName = role as string;
    const semantic = options?.semantic ?? roleName;
    const override = lookupProviderIcon(icons, component, roleName, semantic);
    if (override !== undefined) {
        return renderOverride(
            override,
            state.engine,
            renderProps,
            component,
            roleName,
        );
    }
    const tables = state.registry?.icons;
    if (tables) {
        const table = tables[state.theme ?? "base"] ?? tables.base;
        const resolved =
            table?.components[component]?.[roleName] ??
            table?.semantic[semantic];
        if (resolved) {
            return renderResolvedNativeIcon(
                resolved,
                state.engine,
                renderProps,
                component,
                roleName,
            );
        }
    }
    const fallback = options?.fallback ?? null;
    return typeof fallback === "string" ? <Glyph glyph={fallback} /> : fallback;
}
