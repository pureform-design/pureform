// Web DOM prop connector for @pureform/machines/button.

import {
    dataAttr,
    isFocusVisible,
    isOwnFocusEvent,
    pointerKind,
    tryClaimEvent,
} from "@pureform/fsm-web";
import * as button from "@pureform/machines/button";

export type WebNormalizeProps = (
    props: Record<string, unknown>,
) => Record<string, unknown>;

const identityNormalize: WebNormalizeProps = (props) => props;

export interface ButtonWebApi extends button.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
    readonly getIconProps: () => Record<string, unknown>;
    readonly getSecondaryIconProps: () => Record<string, unknown>;
}

const isPressKey = (key: string) => key === "Enter" || key === " ";

export function connectButtonWeb(
    service: button.Service,
    normalize: WebNormalizeProps = identityNormalize,
): ButtonWebApi {
    const api = button.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const dir = service.prop("dir");

    const dataAttrs = {
        "data-focus": dataAttr(api.focused),
        "data-disabled": dataAttr(api.disabled),
        "data-state": api.toggle ? (api.selected ? "on" : "off") : undefined,
    };

    return {
        ...api,

        getRootProps() {
            return normalize({
                "data-scope": "button",
                "data-part": "root",
                ...dataAttrs,
                id: ids?.root ?? `button:${id}`,
                dir,
                type: service.prop("type"),
                name: service.prop("name"),
                value: service.prop("value"),
                form: service.prop("form"),
                disabled: api.disabled,
                "aria-pressed": api.toggle ? api.selected : undefined,
                onPointerDown(event: PointerEvent) {
                    if (
                        api.disabled ||
                        event.button !== 0 ||
                        !tryClaimEvent(event)
                    ) {
                        return;
                    }
                    api.pressStart(
                        "pointer",
                        { x: event.clientX, y: event.clientY },
                        pointerKind(event.pointerType),
                        event.currentTarget,
                    );
                },
                onPointerMove(event: PointerEvent) {
                    if (api.disabled || event.pointerType === "touch") return;
                    api.hoverEnter(event.currentTarget);
                },
                onPointerLeave(event: PointerEvent) {
                    api.hoverExit(event.currentTarget);
                },
                onKeyDown(event: KeyboardEvent) {
                    if (
                        api.disabled ||
                        event.repeat ||
                        !isPressKey(event.key) ||
                        !tryClaimEvent(event)
                    ) {
                        return;
                    }
                    api.pressStart(
                        "keyboard",
                        "center",
                        "keyboard",
                        event.currentTarget,
                    );
                },
                onKeyUp(event: KeyboardEvent) {
                    if (!isPressKey(event.key)) return;
                    api.pressEnd(event.currentTarget);
                },
                onFocus(event: FocusEvent) {
                    if (!isOwnFocusEvent(event)) return;
                    const el = event.currentTarget as Element | null;
                    api.focusIn(isFocusVisible(el), el);
                },
                onBlur(event: FocusEvent) {
                    if (!isOwnFocusEvent(event)) return;
                    api.blur(event.currentTarget);
                },
                onClick(event: MouseEvent) {
                    if (api.disabled) return;
                    if (!tryClaimEvent(event)) return;
                    api.click(event.detail, event.currentTarget);
                },
            });
        },

        getLabelProps() {
            return normalize({
                "data-scope": "button",
                "data-part": "label",
                ...dataAttrs,
                id: ids?.label ?? `button:${id}:label`,
                dir,
            });
        },

        getIconProps() {
            return normalize({
                "data-scope": "button",
                "data-part": "icon",
                ...dataAttrs,
                dir,
                "aria-hidden": true,
            });
        },

        getSecondaryIconProps() {
            return normalize({
                "data-scope": "button",
                "data-part": "secondaryIcon",
                ...dataAttrs,
                dir,
                "aria-hidden": true,
            });
        },
    };
}
