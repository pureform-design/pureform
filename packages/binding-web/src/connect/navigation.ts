// Web DOM prop connector for @pureform/machines/navigation.

import { dataAttr, isOwnFocusEvent } from "@pureform/fsm-web";
import { InteractionEmitters } from "@pureform/machines/interaction";
import * as navigation from "@pureform/machines/navigation";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

export interface NavigationWebApi extends navigation.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getHeaderProps: () => Record<string, unknown>;
    readonly getSectionLabelProps: () => Record<string, unknown>;
    readonly getItemProps: (
        props: navigation.ItemProps,
    ) => Record<string, unknown>;
    readonly getIconProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
}

const emittersByParts = new WeakMap<
    object,
    { emitters: InteractionEmitters; service: navigation.Service }
>();

function getEmitters(service: navigation.Service): InteractionEmitters {
    let entry = emittersByParts.get(service.parts);
    if (!entry) {
        entry = {
            service,
            emitters: new InteractionEmitters((key) =>
                key === "itemInteractionSource"
                    ? entry!.service.prop("itemInteractionSource")
                    : undefined,
            ),
        };
        emittersByParts.set(service.parts, entry);
    } else {
        entry.service = service;
    }
    return entry.emitters;
}

/** Attaches unmount cleanup for navigation item interaction emitters so active presses, hovers,
 *  and window capture listeners are torn down when the navigation component unmounts. */
export function attachNavigationWeb(
    service: Pick<navigation.Service, "parts">,
): () => void {
    const { parts } = service;
    return () => {
        emittersByParts.get(parts)?.emitters.end();
    };
}

const isPressKey = (key: string, element: Element) =>
    key === "Enter" || (key === " " && !element.matches("a[href]"));

export function connectNavigationWeb(
    service: navigation.Service,
    normalize: WebNormalizeProps = identityNormalize,
): NavigationWebApi {
    const api = navigation.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const dir = service.prop("dir");
    const emitters = getEmitters(service);

    if (api.disabled) queueMicrotask(() => emitters.end());

    return {
        ...api,

        getRootProps() {
            return normalize({
                "data-scope": "navigation",
                "data-part": "root",
                id: ids?.root ?? `navigation:${id}`,
                dir,
                "data-disabled": dataAttr(api.disabled),
            });
        },

        getHeaderProps() {
            return normalize({
                "data-scope": "navigation",
                "data-part": "header",
                dir,
            });
        },

        getSectionLabelProps() {
            return normalize({
                "data-scope": "navigation",
                "data-part": "section-label",
                dir,
            });
        },

        getItemProps(item) {
            const state = api.getItemState(item);
            const emitter = emitters.item(item.value);
            if (state.disabled) emitter.disabled();

            return normalize({
                "data-scope": "navigation",
                "data-part": "item",
                id:
                    ids?.item?.(item.value) ??
                    `navigation:${id}:item:${item.value}`,
                dir,
                "data-value": item.value,
                "aria-current": state.current
                    ? (item.current ?? "page")
                    : undefined,
                "aria-disabled": state.disabled || undefined,
                "data-disabled": dataAttr(state.disabled),
                onClick(event: MouseEvent) {
                    if (event.defaultPrevented) return;
                    if (state.disabled) {
                        event.preventDefault();
                        return;
                    }
                    api.clickItem(item.value);
                    emitter.click(event, event.currentTarget as Element);
                },
                onPointerDown(event: PointerEvent) {
                    if (state.disabled) return;
                    emitter.pointerDown(event, event.currentTarget as Element);
                },
                onPointerMove(event: PointerEvent) {
                    if (state.disabled) return;
                    emitter.pointerOver(event, event.currentTarget as Element);
                },
                onPointerLeave(event: PointerEvent) {
                    emitter.hoverExit(event.currentTarget as Element);
                },
                onKeyDown(event: KeyboardEvent) {
                    const target = event.currentTarget as Element;
                    if (state.disabled || !isPressKey(event.key, target)) {
                        return;
                    }
                    emitter.keyDown(event, target);
                },
                onKeyUp(event: KeyboardEvent) {
                    const target = event.currentTarget as Element;
                    if (!isPressKey(event.key, target)) return;
                    emitter.keyUp(target);
                },
                onFocus(event: FocusEvent) {
                    if (!isOwnFocusEvent(event)) return;
                    emitter.focusIn(event.currentTarget as Element);
                },
                onBlur(event: FocusEvent) {
                    if (!isOwnFocusEvent(event)) return;
                    emitter.blur(event.currentTarget as Element);
                },
            });
        },

        getIconProps() {
            return normalize({
                "data-scope": "navigation",
                "data-part": "icon",
                dir,
                "aria-hidden": true,
            });
        },

        getLabelProps() {
            return normalize({
                "data-scope": "navigation",
                "data-part": "label",
                dir,
            });
        },
    };
}
