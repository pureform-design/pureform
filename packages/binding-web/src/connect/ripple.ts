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

const syncByParts = new WeakMap<object, () => void>();

/** Re-resolves the ripple surface for an attached service, rebinding only when the surface
 *  element actually changes so active presses and touch timers are preserved. */
export function syncRippleWeb(service: Pick<ripple.Service, "parts">): void {
    syncByParts.get(service.parts)?.();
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
    let boundLayer: HTMLElement | null = null;
    let boundSurface: HTMLElement | null = null;
    let rafId: number | null = null;

    const cancelRetry = () => {
        if (rafId !== null && typeof cancelAnimationFrame === "function") {
            cancelAnimationFrame(rafId);
        }
        rafId = null;
    };

    const bind = (layer: HTMLElement | null, allowRetry = true) => {
        cancelRetry();
        if (!layer) {
            detach?.();
            detach = null;
            boundLayer = null;
            boundSurface = null;
            return;
        }
        const getSurface =
            options?.getSurfaceEl ?? getService().prop("getSurfaceEl");
        const surface =
            (getSurface?.(layer) as HTMLElement | null | undefined) ??
            layer.parentElement;
        if (!surface) {
            detach?.();
            detach = null;
            boundLayer = null;
            boundSurface = null;
            if (
                allowRetry &&
                !layer.isConnected &&
                typeof requestAnimationFrame === "function"
            ) {
                rafId = requestAnimationFrame(() => {
                    rafId = null;
                    bind(parts.get<HTMLElement>("layer"), false);
                });
            }
            return;
        }
        if (layer === boundLayer && surface === boundSurface && detach) {
            return;
        }
        detach?.();
        detach = null;
        boundLayer = layer;
        boundSurface = surface;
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

    const sync = () => {
        bind(parts.get<HTMLElement>("layer"));
    };
    syncByParts.set(parts, sync);

    const unsub = parts.subscribe("layer", (el) => {
        bind(el as HTMLElement | null);
    });
    sync();

    return () => {
        if (syncByParts.get(parts) === sync) {
            syncByParts.delete(parts);
        }
        cancelRetry();
        unsub();
        detach?.();
        detach = null;
        boundLayer = null;
        boundSurface = null;
    };
}
