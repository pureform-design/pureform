// Web DOM connector for the pure @pureform/machines/avatar state machine.

import * as avatar from "@pureform/machines/avatar";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

export interface AvatarWebApi extends avatar.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getImageProps: () => Record<string, unknown>;
    readonly getFallbackProps: () => Record<string, unknown>;
}

/** Synchronizes an `<img>` element's current load state with the avatar service, handling cached
 *  images (that never fire `load`/`error`) and `src` changes back to `"loading"`. */
export function syncAvatarImageWeb(
    img: HTMLImageElement | null,
    service: avatar.Service,
): void {
    const status = service.state.get();
    if (!img) {
        if (status !== "loading") service.send({ type: "SRC.CHANGE" });
        return;
    }
    const hasSrc = Boolean(img.currentSrc || img.getAttribute("src"));
    if (!hasSrc || !img.complete) {
        if (status !== "loading") service.send({ type: "SRC.CHANGE" });
        return;
    }
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        if (status !== "loaded") service.send({ type: "IMG.LOADED" });
    } else if (status !== "error") {
        service.send({ type: "IMG.ERROR" });
    }
}

/** Connects a running avatar FSM service to Web DOM attribute/event props. */
export function connectAvatarWeb(
    service: avatar.Service,
    normalize: WebNormalizeProps = identityNormalize,
): AvatarWebApi {
    const api = avatar.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const dir = service.prop("dir");

    const rootId = ids?.root ?? `avatar:${id}`;
    const imageId = ids?.image ?? `avatar:${id}:image`;
    const fallbackId = ids?.fallback ?? `avatar:${id}:fallback`;

    return {
        ...api,

        setSrc(src: string | undefined) {
            api.setSrc(src);
            if (typeof document !== "undefined") {
                const img = document.getElementById(
                    imageId,
                ) as HTMLImageElement | null;
                if (img) {
                    if (src === undefined) {
                        img.removeAttribute("src");
                    } else {
                        img.src = src;
                    }
                }
            }
        },

        getRootProps() {
            return normalize({
                id: rootId,
                dir,
                "data-scope": "avatar",
                "data-part": "root",
            });
        },

        getImageProps() {
            return normalize({
                id: imageId,
                dir,
                "data-scope": "avatar",
                "data-part": "image",
                "data-state": api.loaded ? "visible" : "hidden",
                hidden: !api.loaded,
                onLoad() {
                    api.setLoaded();
                },
                onError() {
                    api.setError();
                },
            });
        },

        getFallbackProps() {
            return normalize({
                id: fallbackId,
                dir,
                "data-scope": "avatar",
                "data-part": "fallback",
                "data-state": api.loaded ? "hidden" : "visible",
                hidden: api.loaded,
            });
        },
    };
}
