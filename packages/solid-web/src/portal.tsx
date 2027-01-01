// A portal: renders its children into `container` (default `document.body`) so floating and modal
// overlays escape ancestor clipping (`overflow: hidden`) and stacking contexts (`transform`,
// `z-index`). When portalling, it re-applies the nearest `PureformProvider`'s attributes (`dir`,
// `data-pf-motion`, theme scope) and token overrides on a `display: contents` wrapper so CSS
// inheritance matches inline rendering. On the server (`isServer`), Solid's `Portal` renders
// nothing unless `disabled` is true.

import {
    overrideVars,
    providerAttributes,
    refreshModalIsolation,
} from "@pureform/binding-web";
import { Portal as SolidPortal } from "@solidjs/web";
import type { JSX } from "@solidjs/web";
import {
    type Accessor,
    createContext,
    createEffect,
    createMemo,
    createSignal,
    Show,
    useContext,
} from "solid-js";

import { mergeStyles } from "./props";
import { usePortalOverrides, usePureform } from "./provider";

export const PortalTokenStyleContext = createContext<
    Accessor<Readonly<Record<string, string>> | undefined>
>(() => undefined);

const findPortalHost = (
    anchor: HTMLElement | undefined,
): HTMLElement | null => {
    let current: HTMLElement | null = anchor?.parentElement ?? null;
    while (current) {
        const host = current.closest<HTMLElement>("[data-pf-portal-host]");
        if (!host) return null;
        if (getComputedStyle(host).position === "fixed") return host;
        current = host.parentElement;
    }
    return null;
};

const NESTED_HOST_STYLE = {
    position: "absolute",
    top: "0",
    left: "0",
    width: "0",
    height: "0",
    "z-index": "1000",
} as const;

export interface PortalProps {
    /** When `true`, renders `children` in place instead of portalling. @default false */
    readonly disabled?: boolean | undefined;
    /** Target element to mount into. Defaults to the nearest fixed modal host, or `document.body`. */
    readonly container?: HTMLElement | null | undefined;
    readonly children?: JSX.Element;
}

/** Renders `children` into `container` (defaulting to the nearest fixed modal host, or
 *  `document.body`), preserving the nearest `PureformProvider`'s theme scope, direction, motion
 *  setting, and token overrides. Pass `disabled` to render inline without duplicating JSX. */
export function Portal(props: PortalProps): JSX.Element {
    const state = usePureform();
    const portalOverrides = usePortalOverrides();
    const tokenStyle = useContext(PortalTokenStyleContext);
    const [anchor, setAnchor] = createSignal<HTMLSpanElement | undefined>(
        undefined,
    );
    const [hostContainer, setHostContainer] = createSignal<HTMLElement | null>(
        null,
    );
    createEffect(
        () => [props.disabled, props.container, anchor()] as const,
        ([disabled, container, anchorEl]) => {
            if (disabled || container != null || !anchorEl) {
                setHostContainer(null);
                return;
            }
            setHostContainer(findPortalHost(anchorEl));
        },
    );

    const mountTarget = createMemo(() => props.container ?? hostContainer());
    createEffect(
        () => [props.disabled, mountTarget()] as const,
        ([disabled, target]) => {
            if (disabled || typeof document === "undefined") return;
            refreshModalIsolation(target?.ownerDocument ?? document);
        },
    );

    const attributes = createMemo(() => {
        const current = state();
        return providerAttributes(
            { motion: current.motion, theme: current.theme },
            current,
        );
    });
    const style = createMemo(() => {
        const current = state();
        return mergeStyles([
            props.container == null && hostContainer() != null
                ? NESTED_HOST_STYLE
                : { display: "contents" },
            overrideVars(portalOverrides(), current.registry),
            tokenStyle(),
        ]);
    });

    const mountProps = createMemo(() => {
        const target = mountTarget();
        return target != null ? { mount: target } : {};
    });

    return (
        <Show when={!props.disabled} fallback={props.children}>
            <Show when={props.container == null}>
                <span ref={setAnchor} data-pf-portal-anchor="" hidden />
            </Show>
            <SolidPortal {...mountProps()}>
                <div data-pf-portal="" {...attributes()} style={style()}>
                    {props.children}
                </div>
            </SolidPortal>
        </Show>
    );
}
