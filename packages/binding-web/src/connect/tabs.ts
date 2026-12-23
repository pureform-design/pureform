// Web DOM connector for the pure @pureform/machines/tabs state machine.

import { dataAttr } from "@pureform/fsm-web";
import * as tabs from "@pureform/machines/tabs";

import type { WebNormalizeProps } from "./button";
import { chainHandler, itemInteractionHandlers } from "./item-interaction";

const identityNormalize: WebNormalizeProps = (props) => props;
const disabledTabsByService = new WeakMap<object, Set<string>>();
const pointerFocusByService = new WeakMap<object, string | null>();

export interface TabsWebApi extends tabs.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getListProps: () => Record<string, unknown>;
    readonly getTriggerProps: (
        item: tabs.TriggerProps,
    ) => Record<string, unknown>;
    readonly getContentProps: (
        item: tabs.ContentProps,
    ) => Record<string, unknown>;
}

const TRIGGER_SELECTOR =
    '[data-scope="tabs"][data-part="trigger"]:not([disabled]):not([data-disabled])';

/** Connects a running tabs FSM service to Web DOM attribute/event props. */
export function connectTabsWeb(
    service: tabs.Service,
    normalize: WebNormalizeProps = identityNormalize,
): TabsWebApi {
    const api = tabs.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const dir = service.prop("dir");
    const itemInteractionSource = service.prop("itemInteractionSource");

    const rootId = ids?.root ?? `tabs:${id}`;
    const listId = ids?.list ?? `tabs:${id}:list`;
    const triggerId = (value: string) =>
        ids?.trigger?.(value) ?? `tabs:${id}:trigger:${value}`;
    const contentId = (value: string) =>
        ids?.content?.(value) ?? `tabs:${id}:content:${value}`;

    const moveFocus = (
        list: HTMLElement | null,
        current: HTMLElement,
        step: "next" | "prev" | "first" | "last",
    ) => {
        if (!list) return;
        const triggers = [
            ...list.querySelectorAll<HTMLElement>(TRIGGER_SELECTOR),
        ];
        if (triggers.length === 0) return;
        let nextIndex: number;
        if (step === "first") {
            nextIndex = 0;
        } else if (step === "last") {
            nextIndex = triggers.length - 1;
        } else {
            const index = triggers.indexOf(current);
            if (index === -1) return;
            const delta = step === "next" ? 1 : -1;
            const candidate = index + delta;
            if (api.loopFocus) {
                nextIndex = (candidate + triggers.length) % triggers.length;
            } else {
                nextIndex = Math.max(
                    0,
                    Math.min(triggers.length - 1, candidate),
                );
            }
        }
        triggers[nextIndex]?.focus();
    };

    return {
        ...api,

        getRootProps() {
            return normalize({
                id: rootId,
                dir,
                "data-scope": "tabs",
                "data-part": "root",
                "data-orientation": api.orientation,
            });
        },

        getListProps() {
            return normalize({
                id: listId,
                role: "tablist",
                dir,
                "aria-orientation": api.orientation,
                "data-scope": "tabs",
                "data-part": "list",
                "data-orientation": api.orientation,
            });
        },

        getTriggerProps(item) {
            const state = api.getTriggerState(item);
            const owner = service.refs;
            let disabledValues = disabledTabsByService.get(owner);
            if (!disabledValues) {
                disabledValues = new Set();
                disabledTabsByService.set(owner, disabledValues);
            }
            if (state.disabled) {
                disabledValues.add(item.value);
            } else {
                disabledValues.delete(item.value);
            }

            const effectiveFocused =
                api.focusedValue !== null &&
                !disabledValues.has(api.focusedValue)
                    ? api.focusedValue
                    : null;
            const effectiveSelected =
                api.value !== null && !disabledValues.has(api.value)
                    ? api.value
                    : null;
            const isTabbable =
                effectiveFocused !== null
                    ? effectiveFocused === item.value
                    : effectiveSelected !== null
                      ? effectiveSelected === item.value
                      : true;

            const interaction = itemInteractionHandlers({
                service,
                key: item.value,
                disabled: state.disabled,
                getSource: () => itemInteractionSource?.(item.value),
            });

            const onPointerDown = chainHandler(
                interaction.onPointerDown as
                    | ((e: PointerEvent) => void)
                    | undefined,
                (event: PointerEvent) => {
                    if (state.disabled) return;
                    pointerFocusByService.set(owner, item.value);
                    const win =
                        (event.currentTarget as Element | null)?.ownerDocument
                            ?.defaultView ?? globalThis;
                    if (typeof win.addEventListener === "function") {
                        const clear = () => {
                            if (
                                pointerFocusByService.get(owner) === item.value
                            ) {
                                pointerFocusByService.delete(owner);
                            }
                        };
                        win.addEventListener("pointerup", clear, {
                            once: true,
                        });
                        win.addEventListener("pointercancel", clear, {
                            once: true,
                        });
                    }
                },
            );

            const onClick = chainHandler(
                interaction.onClick as ((e: MouseEvent) => void) | undefined,
                () => {
                    pointerFocusByService.delete(owner);
                    if (state.disabled) return;
                    service.send({ type: "TAB.CLICK", value: item.value });
                },
            );

            const onFocus = chainHandler(
                interaction.onFocus as ((e: FocusEvent) => void) | undefined,
                () => {
                    if (state.disabled) return;
                    if (pointerFocusByService.get(owner) === item.value) {
                        pointerFocusByService.delete(owner);
                        return;
                    }
                    service.send({ type: "TAB.FOCUS", value: item.value });
                },
            );

            const onBlur = chainHandler(
                interaction.onBlur as ((e: FocusEvent) => void) | undefined,
                () => {
                    if (pointerFocusByService.get(owner) === item.value) {
                        pointerFocusByService.delete(owner);
                    }
                    service.send({ type: "TAB.BLUR" });
                },
            );

            const onKeyDown = chainHandler(
                interaction.onKeyDown as
                    | ((e: KeyboardEvent) => void)
                    | undefined,
                (event: KeyboardEvent) => {
                    if (state.disabled) return;
                    const current = event.currentTarget as HTMLElement | null;
                    if (!current) return;
                    const list =
                        current.closest<HTMLElement>('[role="tablist"]');
                    const horizontal = api.orientation === "horizontal";
                    const rtl = dir === "rtl";

                    if (horizontal && event.key === "ArrowRight") {
                        event.preventDefault();
                        moveFocus(list, current, rtl ? "prev" : "next");
                    } else if (horizontal && event.key === "ArrowLeft") {
                        event.preventDefault();
                        moveFocus(list, current, rtl ? "next" : "prev");
                    } else if (!horizontal && event.key === "ArrowDown") {
                        event.preventDefault();
                        moveFocus(list, current, "next");
                    } else if (!horizontal && event.key === "ArrowUp") {
                        event.preventDefault();
                        moveFocus(list, current, "prev");
                    } else if (event.key === "Home") {
                        event.preventDefault();
                        moveFocus(list, current, "first");
                    } else if (event.key === "End") {
                        event.preventDefault();
                        moveFocus(list, current, "last");
                    }
                },
            );

            return normalize({
                ...interaction,
                id: triggerId(item.value),
                type: "button",
                role: "tab",
                dir,
                disabled: state.disabled,
                tabIndex: state.disabled ? undefined : isTabbable ? 0 : -1,
                "aria-selected": state.selected,
                "aria-disabled": state.disabled ? true : undefined,
                "aria-controls": contentId(item.value),
                "data-scope": "tabs",
                "data-part": "trigger",
                "data-value": item.value,
                "data-orientation": api.orientation,
                "data-selected": dataAttr(state.selected),
                "data-disabled": dataAttr(state.disabled),
                "data-focus": dataAttr(state.focused),
                onPointerDown,
                onClick,
                onFocus,
                onBlur,
                onKeyDown,
            });
        },

        getContentProps(item) {
            const selected = api.value === item.value;
            return normalize({
                id: contentId(item.value),
                role: "tabpanel",
                tabIndex: 0,
                dir,
                hidden: !selected,
                "aria-labelledby": triggerId(item.value),
                "data-scope": "tabs",
                "data-part": "content",
                "data-value": item.value,
                "data-orientation": api.orientation,
                "data-selected": dataAttr(selected),
            });
        },
    };
}
