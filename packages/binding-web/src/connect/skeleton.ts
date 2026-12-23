// Web DOM connector for `@pureform/machines/skeleton`.

import * as skeleton from "@pureform/machines/skeleton";

import type { WebNormalizeProps } from "./button";

const dataAttr = (value: boolean | undefined): "" | undefined =>
    value ? "" : undefined;

export interface SkeletonWebApi extends skeleton.Api {
    getRootProps(): Record<string, unknown>;
    getPlaceholderProps(): Record<string, unknown>;
    getShimmerProps(): Record<string, unknown>;
    getContentProps(): Record<string, unknown>;
}

/** Connects a `@pureform/machines/skeleton` service to web DOM props. */
export function connectSkeletonWeb(
    service: skeleton.Service,
    normalize: WebNormalizeProps = (props) => props,
): SkeletonWebApi {
    const api = skeleton.createApi(service);
    const id = service.prop("id") ?? "skeleton";
    const ids = service.prop("ids");
    const dir = service.prop("dir");
    const { loading, label } = api;
    const dataAttrs = {
        "data-state": loading ? "loading" : "loaded",
        "data-loading": dataAttr(loading),
    };

    return {
        ...api,

        getRootProps() {
            return normalize({
                ...dataAttrs,
                id: ids?.root ?? `skeleton:${id}`,
                dir,
                "data-scope": "skeleton",
                "data-part": "root",
                "aria-busy": loading ? true : undefined,
                "aria-label": loading ? label : undefined,
                role: loading && label ? "status" : undefined,
            });
        },

        getPlaceholderProps() {
            return normalize({
                ...dataAttrs,
                id: ids?.placeholder ?? `skeleton:${id}:placeholder`,
                dir,
                "data-scope": "skeleton",
                "data-part": "placeholder",
                "aria-hidden": true,
                hidden: !loading,
            });
        },

        getShimmerProps() {
            return normalize({
                ...dataAttrs,
                id: ids?.shimmer ?? `skeleton:${id}:shimmer`,
                dir,
                "data-scope": "skeleton",
                "data-part": "shimmer",
                "aria-hidden": true,
            });
        },

        getContentProps() {
            return normalize({
                ...dataAttrs,
                id: ids?.content ?? `skeleton:${id}:content`,
                dir,
                "data-scope": "skeleton",
                "data-part": "content",
                "aria-hidden": loading ? true : undefined,
                inert: loading ? true : undefined,
            });
        },
    };
}
