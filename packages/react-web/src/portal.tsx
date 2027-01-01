"use client";

// A portal: renders its children into `container` (default `document.body`) so floating and modal
// overlays escape ancestor clipping (`overflow: hidden`) and stacking contexts (`transform`,
// `z-index`). When portalling, it re-applies the nearest `PureformProvider`'s attributes (`dir`,
// `data-pf-motion`, theme scope) and token overrides on a `display: contents` wrapper so CSS
// inheritance matches inline rendering. On the server (`isServer`) and during initial hydration it
// renders `null` (unless `disabled` is true), then mounts synchronously before paint via
// `useLayoutEffect`.

import { overrideVars, providerAttributes } from "@pureform/binding-web";
import { providerIndicationOverrides } from "@pureform/binding-web/indication";
import {
    type CSSProperties,
    type ReactNode,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";

import { isServer } from "./env";
import { usePureform } from "./provider";

const useIsomorphicLayoutEffect = isServer ? () => {} : useLayoutEffect;
const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

const findPortalHost = (anchor: HTMLElement | null): HTMLElement | null => {
    const host = anchor?.closest<HTMLElement>("[data-pf-portal-host]") ?? null;
    if (!host) return null;
    return getComputedStyle(host).position === "fixed" ? host : null;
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
    const mounted = useSyncExternalStore(
        emptySubscribe,
        getClientSnapshot,
        getServerSnapshot,
    );
    const anchorRef = useRef<HTMLSpanElement | null>(null);
    const [hostContainer, setHostContainer] = useState<HTMLElement | null>(
        null,
    );
    useIsomorphicLayoutEffect(() => {
        if (disabled || container != null) return;
        const next = findPortalHost(anchorRef.current);
        if (next !== hostContainer) setHostContainer(next);
    }, [disabled, container, hostContainer]);

    const attributes = useMemo(
        () =>
            providerAttributes(
                { motion: state.motion, theme: state.theme },
                state,
            ),
        [state],
    );
    const vars = useMemo(() => {
        const indicationTokens = providerIndicationOverrides(state.indication);
        const overrides = indicationTokens
            ? { ...indicationTokens, ...state.overrides }
            : state.overrides;
        return overrideVars(overrides, state.registry);
    }, [state.indication, state.overrides, state.registry]);

    if (disabled) return children;
    const anchor =
        container == null ? (
            <span ref={anchorRef} data-pf-portal-anchor="" hidden />
        ) : null;
    if (!mounted) return anchor;
    const target = container ?? hostContainer ?? document.body;
    const baseStyle: CSSProperties =
        container == null && hostContainer != null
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
                    }}
                >
                    {children}
                </div>,
                target,
            )}
        </>
    );
}
