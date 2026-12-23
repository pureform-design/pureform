// Web DOM prop connector for @pureform/machines/snackbar.

import * as snackbar from "@pureform/machines/snackbar";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

export interface SnackbarWebApi extends snackbar.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getSupportingTextProps: () => Record<string, unknown>;
    readonly getActionsProps: () => Record<string, unknown>;
    readonly getActionProps: () => Record<string, unknown>;
    readonly getCloseProps: () => Record<string, unknown>;
}

export function connectSnackbarWeb(
    service: snackbar.Service,
    normalize: WebNormalizeProps = identityNormalize,
): SnackbarWebApi {
    const api = snackbar.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const dir = service.prop("dir");
    const dataState = api.open ? "open" : "closed";

    return {
        ...api,

        getRootProps() {
            return normalize({
                "data-scope": "snackbar",
                "data-part": "root",
                id: ids?.root ?? `snackbar:${id}`,
                dir,
                role: "group",
                hidden: !api.open,
                "data-state": dataState,
                onPointerEnter(event: { pointerType?: string }) {
                    if (event.pointerType === "touch") return;
                    api.pause("pointer");
                },
                onPointerLeave(event: { pointerType?: string }) {
                    if (event.pointerType === "touch") return;
                    api.resume("pointer");
                },
                onFocus() {
                    api.pause("focus");
                },
                onBlur(event: {
                    currentTarget: EventTarget | null;
                    relatedTarget: EventTarget | null;
                }) {
                    const current = event.currentTarget as Node | null;
                    const related = event.relatedTarget as Node | null;
                    if (current && related && current.contains(related)) {
                        return;
                    }
                    api.resume("focus");
                },
                onKeyDown(event: { key: string; defaultPrevented: boolean }) {
                    if (event.defaultPrevented || event.key !== "Escape") {
                        return;
                    }
                    api.close("escape");
                },
            });
        },

        getSupportingTextProps() {
            return normalize({
                "data-scope": "snackbar",
                "data-part": "supporting-text",
                id: ids?.supportingText ?? `snackbar:${id}:supporting-text`,
                dir,
            });
        },

        getActionsProps() {
            return normalize({
                "data-scope": "snackbar",
                "data-part": "actions",
                dir,
            });
        },

        getActionProps() {
            return normalize({
                "data-scope": "snackbar",
                "data-part": "action",
                id: ids?.action ?? `snackbar:${id}:action`,
                dir,
                type: "button",
                onClick(event: { defaultPrevented: boolean }) {
                    if (event.defaultPrevented) return;
                    api.action();
                },
            });
        },

        getCloseProps() {
            return normalize({
                "data-scope": "snackbar",
                "data-part": "close",
                id: ids?.close ?? `snackbar:${id}:close`,
                dir,
                type: "button",
                onClick(event: { defaultPrevented: boolean }) {
                    if (event.defaultPrevented) return;
                    api.close("close");
                },
            });
        },
    };
}
