// Web DOM connector and imperative ink attachment for `@pureform/machines/ripple`.

import { ripple as attachJsRipple } from "@pureform/js-effects";
import type { RippleOptions } from "@pureform/js-effects";
import * as ripple from "@pureform/machines/ripple";

import type { WebNormalizeProps } from "./button";

export interface RippleWebApi extends ripple.Api {
    getLayerProps(): Record<string, unknown>;
}

export interface RippleWebAttachOptions {
    readonly decorateElement?: ((element: HTMLElement) => void) | undefined;
    readonly getSurfaceEl?:
        | ((layer: HTMLElement) => HTMLElement | null)
        | undefined;
}

/** Connects a `@pureform/machines/ripple` service to web DOM props. */
export function connectRippleWeb(
    service: ripple.Service,
    normalize: WebNormalizeProps = (props) => props,
): RippleWebApi {
    const api = ripple.createApi(service);
    return {
        ...api,
        getLayerProps() {
            return normalize({
                id: api.layerId,
                "data-scope": "ripple",
                "data-part": "layer",
                "data-ripple-layer": "",
                "aria-hidden": true,
            });
        },
    };
}

/** Attaches `@pureform/js-effects`'s press ripple driver to the service's `"layer"` part. */
export function attachRippleWeb(
    serviceOrGetter: ripple.Service | (() => ripple.Service),
    options?: RippleWebAttachOptions,
): () => void {
    const getService =
        typeof serviceOrGetter === "function"
            ? serviceOrGetter
            : () => serviceOrGetter;
    const { parts } = getService();
    let detach: (() => void) | null = null;

    const bind = (layer: HTMLElement | null) => {
        detach?.();
        detach = null;
        if (!layer) return;
        const getSurface =
            options?.getSurfaceEl ?? getService().prop("getSurfaceEl");
        const surface = getSurface?.(layer) ?? layer.parentElement;
        if (!surface) return;
        const jsOptions = {
            getRippleLayer: () => parts.get<HTMLElement>("layer"),
            disabled: () => !getService().computed("active"),
            get variant() {
                return getService().prop("variant");
            },
            get centerOrigin() {
                return getService().prop("centered") ?? false;
            },
            get class() {
                return getService().prop("rippleClass") ?? "";
            },
            get decorateElement() {
                return (
                    options?.decorateElement ??
                    getService().prop("decorateElement")
                );
            },
            get allowPropagation() {
                return getService().prop("allowPropagation") ?? false;
            },
            // A binding's own setting replaces the media query.
            get respectReducedMotion() {
                return getService().prop("reducedMotion") === undefined;
            },
            get color() {
                return getService().prop("color");
            },
            get timing() {
                return getService().prop("timing");
            },
            get sparkle() {
                return getService().prop("sparkle");
            },
        } as RippleOptions;
        detach = attachJsRipple(surface, jsOptions);
    };

    const unsub = parts.subscribe("layer", (el) => {
        bind(el as HTMLElement | null);
    });
    bind(parts.get<HTMLElement>("layer"));

    return () => {
        unsub();
        detach?.();
        detach = null;
    };
}
