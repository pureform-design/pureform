// Web DOM connector for the pure @pureform/machines/button-group state machine.

import { dataAttr } from "@pureform/fsm-web";
import * as buttonGroup from "@pureform/machines/button-group";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;
const disabledItemsByService = new WeakMap<buttonGroup.Service, Set<string>>();

export interface ButtonGroupWebApi extends buttonGroup.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getItemProps: (
        item: buttonGroup.ItemProps,
    ) => Record<string, unknown>;
}

const ITEM_SELECTOR =
    '[data-scope="toggle-group"][data-part="item"]:not([disabled]):not([data-disabled])';

/** Connects a running button-group FSM service to Web DOM attribute/event props. */
export function connectButtonGroupWeb(
    service: buttonGroup.Service,
    normalize: WebNormalizeProps = identityNormalize,
): ButtonGroupWebApi {
    const api = buttonGroup.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const dir = service.prop("dir");
    const rootId = ids?.root ?? `toggle-group:${id}`;

    const moveFocus = (
        root: HTMLElement | null,
        current: HTMLElement,
        step: "next" | "prev" | "first" | "last",
    ) => {
        if (!root) return;
        const items = [...root.querySelectorAll<HTMLElement>(ITEM_SELECTOR)];
        if (items.length === 0) return;
        let nextIndex: number;
        if (step === "first") {
            nextIndex = 0;
        } else if (step === "last") {
            nextIndex = items.length - 1;
        } else {
            const index = items.indexOf(current);
            if (index === -1) return;
            const delta = step === "next" ? 1 : -1;
            const candidate = index + delta;
            if (api.loopFocus) {
                nextIndex = (candidate + items.length) % items.length;
            } else {
                nextIndex = Math.max(0, Math.min(items.length - 1, candidate));
            }
        }
        items[nextIndex]?.focus();
    };

    return {
        ...api,

        getRootProps() {
            return normalize({
                id: rootId,
                role: "group",
                dir,
                "data-scope": "toggle-group",
                "data-part": "root",
                "data-orientation": api.orientation,
                "data-disabled": dataAttr(api.disabled),
                "data-toolbar": dataAttr(api.isWithinToolbar),
            });
        },

        getItemProps(item) {
            const state = api.getItemState(item);
            const itemDisabled = Boolean(item.disabled);
            let disabledValues = disabledItemsByService.get(service);
            if (!disabledValues) {
                disabledValues = new Set();
                disabledItemsByService.set(service, disabledValues);
            }
            if (itemDisabled) {
                disabledValues.add(item.value);
            } else {
                disabledValues.delete(item.value);
            }

            const persistedDisabled = service.context.get("disabledValues");
            const isPersisted = persistedDisabled.includes(item.value);
            if (itemDisabled !== isPersisted) {
                queueMicrotask(() => {
                    service.send({
                        type: "ITEM.DISABLED",
                        value: item.value,
                        disabled: itemDisabled,
                    });
                });
            }

            const isItemDisabled = (v: string): boolean =>
                disabledValues.has(v) || persistedDisabled.includes(v);

            const effectiveFocused =
                api.focusedValue !== null && !isItemDisabled(api.focusedValue)
                    ? api.focusedValue
                    : null;
            const preferredSelected = api.value.find((v) => !isItemDisabled(v));
            const isTabbable =
                !api.rovingFocus ||
                effectiveFocused === item.value ||
                (effectiveFocused === null &&
                    (preferredSelected === undefined ||
                        preferredSelected === item.value));

            return normalize({
                id: state.id,
                type: "button",
                disabled: state.disabled,
                tabIndex:
                    state.disabled || api.isWithinToolbar
                        ? undefined
                        : isTabbable
                          ? 0
                          : -1,
                "aria-pressed": state.pressed,
                "data-scope": "toggle-group",
                "data-part": "item",
                "data-value": item.value,
                "data-state": state.pressed ? "on" : "off",
                "data-pressed": dataAttr(state.pressed),
                "data-focus": dataAttr(state.focused),
                "data-disabled": dataAttr(state.disabled),
                "data-orientation": api.orientation,
                onClick(event: MouseEvent) {
                    if (event.defaultPrevented || state.disabled) return;
                    api.toggleValue(item.value, item.disabled);
                },
                onFocus() {
                    if (state.disabled) return;
                    api.focusItem(item.value);
                },
                onBlur() {
                    api.blurItem(item.value);
                },
                onKeyDown(event: KeyboardEvent) {
                    if (
                        !api.rovingFocus ||
                        api.isWithinToolbar ||
                        state.disabled ||
                        event.defaultPrevented
                    ) {
                        return;
                    }
                    const current = event.currentTarget as HTMLElement | null;
                    if (!current) return;
                    const root = current.closest<HTMLElement>(
                        `[id="${CSS.escape(rootId)}"]`,
                    );
                    const isRtl = dir === "rtl";
                    const isHorizontal = api.orientation === "horizontal";
                    let step: "next" | "prev" | "first" | "last" | undefined;
                    if (event.key === "Home") {
                        step = "first";
                    } else if (event.key === "End") {
                        step = "last";
                    } else if (isHorizontal && event.key === "ArrowRight") {
                        step = isRtl ? "prev" : "next";
                    } else if (isHorizontal && event.key === "ArrowLeft") {
                        step = isRtl ? "next" : "prev";
                    } else if (!isHorizontal && event.key === "ArrowDown") {
                        step = "next";
                    } else if (!isHorizontal && event.key === "ArrowUp") {
                        step = "prev";
                    }
                    if (!step) return;
                    event.preventDefault();
                    moveFocus(root, current, step);
                },
            });
        },
    };
}
