import type { Service } from "@zag-js/core";
import { dataAttr } from "@zag-js/dom-query";
import type { NormalizeProps, PropTypes } from "@zag-js/types";

import { parts } from "./skeleton.anatomy";
import * as dom from "./skeleton.dom";
import type { SkeletonApi, SkeletonSchema } from "./skeleton.types";

export function connect<T extends PropTypes>(
    service: Service<SkeletonSchema>,
    normalize: NormalizeProps<T>,
): SkeletonApi<T> {
    const { send, context, prop, scope } = service;

    const loading = context.get("loading");
    const label = prop("label");
    const dataAttrs = {
        "data-state": loading ? "loading" : "loaded",
        "data-loading": dataAttr(loading),
    };

    return {
        loading,

        setLoading(next) {
            send({ type: "LOADING.SET", loading: next });
        },

        toggleLoading() {
            send({ type: "LOADING.TOGGLE" });
        },

        getRootProps() {
            return normalize.element({
                ...parts.root.attrs,
                ...dataAttrs,
                id: dom.getRootId(scope),
                dir: prop("dir"),
                "aria-busy": loading ? true : undefined,
                "aria-label": loading ? label : undefined,
                role: loading && label ? "status" : undefined,
            });
        },

        getPlaceholderProps() {
            return normalize.element({
                ...parts.placeholder.attrs,
                ...dataAttrs,
                id: dom.getPlaceholderId(scope),
                dir: prop("dir"),
                "aria-hidden": true,
                hidden: !loading,
            });
        },

        getShimmerProps() {
            return normalize.element({
                ...parts.shimmer.attrs,
                ...dataAttrs,
                id: dom.getShimmerId(scope),
                dir: prop("dir"),
                "aria-hidden": true,
            });
        },

        getContentProps() {
            return normalize.element({
                ...parts.content.attrs,
                ...dataAttrs,
                id: dom.getContentId(scope),
                dir: prop("dir"),
                "aria-hidden": loading ? true : undefined,
                inert: loading ? true : undefined,
            });
        },
    };
}
