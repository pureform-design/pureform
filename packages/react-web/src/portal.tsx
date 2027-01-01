"use client";

// A portal: renders its children into `container` (default `document.body`) so floating and modal
// overlays escape ancestor clipping (`overflow: hidden`) and stacking contexts (`transform`,
// `z-index`). When portalling, it re-applies the nearest `PureformProvider`'s attributes (`dir`,
// `data-pf-motion`, theme scope) and token overrides on a `display: contents` wrapper so CSS
// inheritance matches inline rendering. On the server (`isServer`) and during initial hydration it
// renders `null` (unless `disabled` is true), then mounts synchronously before paint via
// `useLayoutEffect`.

import {
    overrideVars,
    providerAttributes,
    refreshModalIsolation,
} from "@pureform/binding-web";
import {
    createContext,
    type CSSProperties,
    type ReactNode,
    useContext,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";

import { isServer } from "./env";
import { usePortalOverrides, usePureform } from "./provider";

export const PortalTokenStyleContext = createContext<
    Readonly<Record<string, string>> | undefined
>(undefined);

const useIsomorphicLayoutEffect = isServer ? () => {} : useLayoutEffect;
const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

const findPortalHost = (anchor: HTMLElement | null): HTMLElement | null => {
    let current: HTMLElement | null = anchor?.parentElement ?? null;
    while (current) {
        const host = current.closest<HTMLElement>("[data-pf-portal-host]");
        if (!host) return null;
        if (getComputedStyle(host).position === "fixed") return host;
        current = host.parentElement;
    }
    return null;
};

const NESTED_HOST_STYLE: CSSProperties = {
    position: "absolute",
    top: 0,
    left: 0,
    width: 0,
    height: 0,
    zIndex: 1000,
};

export interface PortalProps {
    /** When `true`, renders `children` in place instead of portalling. @default false */
    readonly disabled?: boolean | undefined;
    /** Target element to mount into. Defaults to the nearest fixed modal host, or `document.body`. */
    readonly container?: HTMLElement | null | undefined;
    readonly children?: ReactNode;
}

/** Renders `children` into `container` (defaulting to the nearest fixed modal host, or
 *  `document.body`), preserving the nearest `PureformProvider`'s theme scope, direction, motion
 *  setting, and token overrides. Pass `disabled` to render inline without duplicating JSX. */
export function Portal({
    disabled = false,
    container,
    children,
}: PortalProps): ReactNode {
    const state = usePureform();
    const portalOverrides = usePortalOverrides();
    const tokenStyle = useContext(PortalTokenStyleContext);
    const mounted = useSyncExternalStore(
        emptySubscribe,
        getClientSnapshot,
        getServerSnapshot,
    );
    const anchorRef = useRef<HTMLSpanElement | null>(null);
    // `undefined` means the automatic host has not yet been resolved for this mount.
    const [resolvedHost, setResolvedHost] = useState<
        HTMLElement | null | undefined
    >(undefined);
    useIsomorphicLayoutEffect(() => {
        if (disabled || container != null) {
            if (resolvedHost !== undefined) setResolvedHost(undefined);
            return;
        }
        const next = findPortalHost(anchorRef.current);
        if (next !== resolvedHost) setResolvedHost(next);
    }, [disabled, container, resolvedHost]);

    const target =
        disabled || !mounted
            ? null
            : container != null
              ? container
              : resolvedHost === undefined
                ? null
                : (resolvedHost ?? document.body);

    useIsomorphicLayoutEffect(() => {
        if (!target) return;
        refreshModalIsolation(target.ownerDocument);
    }, [target]);

    const attributes = useMemo(
        () =>
            providerAttributes(
                { motion: state.motion, theme: state.theme },
                state,
            ),
        [state],
    );
    const vars = useMemo(
        () => overrideVars(portalOverrides, state.registry),
        [portalOverrides, state.registry],
    );

    if (disabled) return children;
    const anchor =
        container == null ? (
            <span ref={anchorRef} data-pf-portal-anchor="" hidden />
        ) : null;
    if (!target) return anchor;
    const baseStyle: CSSProperties =
        container == null && resolvedHost != null
            ? NESTED_HOST_STYLE
            : { display: "contents" };
    return (
        <>
            {anchor}
            {createPortal(
                <div
                    data-pf-portal=""
                    {...attributes}
                    style={{
                        ...baseStyle,
                        ...(vars as CSSProperties | undefined),
                        ...(tokenStyle as CSSProperties | undefined),
                    }}
                >
                    {children}
                </div>,
                target,
            )}
        </>
    );
}
