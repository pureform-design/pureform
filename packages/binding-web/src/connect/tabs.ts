// Web DOM connector for the pure @pureform/machines/tabs state machine.

import { dataAttr } from "@pureform/fsm-web";
import * as tabs from "@pureform/machines/tabs";

import type { WebNormalizeProps } from "./button";
import { chainHandler, itemInteractionHandlers } from "./item-interaction";

const identityNormalize: WebNormalizeProps = (props) => props;
const disabledTabsByService = new WeakMap<object, Set<string>>();
const pointerFocusByService = new WeakMap<object, string | null>();
const indicatorStateByService = new WeakMap<
    object,
    { lastValue: string | null; hasMeasured: boolean }
>();

export interface TabsWebApi extends tabs.Api {
    readonly indicatorRect: tabs.IndicatorRect | null;
    readonly getRootProps: () => Record<string, unknown>;
    readonly getListProps: () => Record<string, unknown>;
    readonly getTriggerProps: (
        item: tabs.TriggerProps,
    ) => Record<string, unknown>;
    readonly getContentProps: (
        item: tabs.ContentProps,
    ) => Record<string, unknown>;
    readonly getIndicatorProps: () => Record<string, unknown>;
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
    const translations = service.prop("translations");
    const navigate = service.prop("navigate");
    const itemInteractionSource = service.prop("itemInteractionSource");

    const rootId = ids?.root ?? `tabs:${id}`;
    const listId = ids?.list ?? `tabs:${id}:list`;
    const indicatorId = ids?.indicator ?? `tabs:${id}:indicator`;
    const triggerId = (value: string) =>
        ids?.trigger?.(value) ?? `tabs:${id}:trigger:${value}`;
    const contentId = (value: string) =>
        ids?.content?.(value) ?? `tabs:${id}:content:${value}`;

    const getEnabledTriggers = (list: HTMLElement | null): HTMLElement[] => {
        if (!list) return [];
        return [...list.querySelectorAll<HTMLElement>(TRIGGER_SELECTOR)];
    };

    const getListEl = (): HTMLElement | null =>
        typeof document !== "undefined"
            ? document.getElementById(listId)
            : null;

    const measureIndicatorRect = (): {
        rect: tabs.IndicatorRect | null;
        animate: boolean;
    } => {
        const owner = service.refs;
        let state = indicatorStateByService.get(owner);
        if (!state) {
            state = { lastValue: null, hasMeasured: false };
            indicatorStateByService.set(owner, state);
        }
        if (api.value === null || typeof document === "undefined") {
            return { rect: null, animate: false };
        }
        const triggerEl = document.getElementById(triggerId(api.value));
        if (!triggerEl) {
            return { rect: null, animate: false };
        }
        const rect: tabs.IndicatorRect = {
            left: triggerEl.offsetLeft,
            top: triggerEl.offsetTop,
            width: triggerEl.offsetWidth,
            height: triggerEl.offsetHeight,
        };
        const animate = state.hasMeasured && state.lastValue !== api.value;
        state.hasMeasured = true;
        state.lastValue = api.value;
        return { rect, animate };
    };

    const selectAdjacent = (delta: 1 | -1, fromValue?: string) => {
        const triggers = getEnabledTriggers(getListEl());
        if (triggers.length === 0) return;
        const baseValue = fromValue ?? api.value;
        const currentIndex =
            baseValue === null
                ? -1
                : triggers.findIndex(
                      (el) => el.getAttribute("data-value") === baseValue,
                  );
        let nextIndex: number;
        if (currentIndex === -1) {
            nextIndex = delta === 1 ? 0 : triggers.length - 1;
        } else {
            const candidate = currentIndex + delta;
            if (api.loopFocus) {
                nextIndex = (candidate + triggers.length) % triggers.length;
            } else {
                nextIndex = Math.max(
                    0,
                    Math.min(triggers.length - 1, candidate),
                );
            }
        }
        const nextEl = triggers[nextIndex];
        const nextValue = nextEl?.getAttribute("data-value");
        if (nextValue != null) {
            api.setValue(nextValue);
        }
    };

    const moveFocus = (
        list: HTMLElement | null,
        current: HTMLElement,
        step: "next" | "prev" | "first" | "last",
    ) => {
        if (!list) return;
        const triggers = getEnabledTriggers(list);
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

    const { rect: indicatorRect, animate: animateIndicator } =
        measureIndicatorRect();

    return {
        ...api,
        indicatorRect,

        focus() {
            if (typeof document === "undefined") {
                api.focus();
                return;
            }
            const targetValue = api.focusedValue ?? api.value;
            const targetEl =
                targetValue !== null
                    ? document.getElementById(triggerId(targetValue))
                    : null;
            if (
                targetEl &&
                !targetEl.hasAttribute("disabled") &&
                !targetEl.hasAttribute("data-disabled")
            ) {
                targetEl.focus();
                return;
            }
            const first = getEnabledTriggers(getListEl())[0];
            first?.focus();
        },

        selectNext(fromValue?: string) {
            selectAdjacent(1, fromValue);
        },

        selectPrev(fromValue?: string) {
            selectAdjacent(-1, fromValue);
        },

        syncTabIndex() {
            const triggers = getEnabledTriggers(getListEl());
            if (triggers.length === 0) return;
            if (!api.composite) {
                for (const el of triggers) {
                    el.removeAttribute("tabindex");
                }
                return;
            }
            const activeValue = api.focusedValue ?? api.value;
            const hasActive =
                activeValue !== null &&
                triggers.some(
                    (el) => el.getAttribute("data-value") === activeValue,
                );
            triggers.forEach((el, index) => {
                const val = el.getAttribute("data-value");
                const tabbable = hasActive ? val === activeValue : index === 0;
                el.tabIndex = tabbable ? 0 : -1;
            });
        },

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
                "aria-label": translations?.listLabel,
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
                (event: MouseEvent) => {
                    pointerFocusByService.delete(owner);
                    if (state.disabled) return;
                    const current = event.currentTarget as HTMLElement | null;
                    const href = current?.getAttribute("href");
                    if (href && navigate && current) {
                        event.preventDefault();
                        navigate({ value: item.value, node: current, href });
                    }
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
                    if (state.disabled || !api.composite) return;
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
                tabIndex:
                    state.disabled || !api.composite
                        ? undefined
                        : isTabbable
                          ? 0
                          : -1,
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

        getIndicatorProps() {
            const hasRect = indicatorRect !== null;
            return normalize({
                id: indicatorId,
                dir,
                "aria-hidden": true,
                "data-scope": "tabs",
                "data-part": "indicator",
                "data-orientation": api.orientation,
                hidden: !hasRect,
                style: hasRect
                    ? {
                          "--left": `${indicatorRect.left}px`,
                          "--top": `${indicatorRect.top}px`,
                          "--width": `${indicatorRect.width}px`,
                          "--height": `${indicatorRect.height}px`,
                          left: `${indicatorRect.left}px`,
                          top: `${indicatorRect.top}px`,
                          width: `${indicatorRect.width}px`,
                          height: `${indicatorRect.height}px`,
                          transitionProperty: animateIndicator
                              ? "left, top, width, height"
                              : "none",
                      }
                    : undefined,
            });
        },
    };
}
