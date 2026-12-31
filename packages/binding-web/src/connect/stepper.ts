// Web DOM connector for the pure @pureform/machines/stepper state machine.

import { dataAttr } from "@pureform/fsm-web";
import * as stepper from "@pureform/machines/stepper";

import type { WebNormalizeProps } from "./button";
import { chainHandler, itemInteractionHandlers } from "./item-interaction";

const identityNormalize: WebNormalizeProps = (props) => props;

export interface StepperWebApi extends stepper.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getListProps: () => Record<string, unknown>;
    readonly getItemProps: (item: stepper.ItemProps) => Record<string, unknown>;
    readonly getTriggerProps: (
        item: stepper.TriggerProps,
    ) => Record<string, unknown>;
    readonly getIndicatorProps: (
        item: stepper.ItemProps,
    ) => Record<string, unknown>;
    readonly getSeparatorProps: (
        item: stepper.ItemProps,
    ) => Record<string, unknown>;
    readonly getContentProps: (
        item: stepper.ItemProps,
    ) => Record<string, unknown>;
    readonly getNextTriggerProps: () => Record<string, unknown>;
    readonly getPrevTriggerProps: () => Record<string, unknown>;
    readonly getProgressProps: () => Record<string, unknown>;
}

const TRIGGER_SELECTOR =
    '[data-part="trigger"]:not([disabled]):not([data-disabled])';

/** Connects a running stepper FSM service to Web DOM attribute/event props. */
export function connectStepperWeb(
    service: stepper.Service,
    normalize: WebNormalizeProps = identityNormalize,
): StepperWebApi {
    const api = stepper.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const dir = service.prop("dir");
    const itemInteractionSource = service.prop("itemInteractionSource");

    const rootId = ids?.root ?? `steps:${id}`;
    const listId = ids?.list ?? `steps:${id}:list`;
    const triggerId = (index: number) =>
        ids?.triggerId?.(index) ?? `steps:${id}:trigger:${index}`;
    const contentId = (index: number) =>
        ids?.contentId?.(index) ?? `steps:${id}:content:${index}`;
    const vertical = api.orientation === "vertical";

    const moveFocus = (
        list: HTMLElement | null,
        current: HTMLElement,
        step: "next" | "prev" | "first" | "last",
    ) => {
        if (!list) return;
        const triggers = [
            ...list.querySelectorAll<HTMLElement>(TRIGGER_SELECTOR),
        ].filter((el) => el.getAttribute("data-ownedby") === rootId);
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
            nextIndex = (index + delta + triggers.length) % triggers.length;
        }
        triggers[nextIndex]?.focus();
    };

    return {
        ...api,

        getRootProps() {
            return normalize({
                id: rootId,
                dir,
                "data-scope": "steps",
                "data-part": "root",
                "data-orientation": api.orientation,
            });
        },

        getListProps() {
            return normalize({
                id: listId,
                role: vertical ? "list" : "tablist",
                dir,
                "aria-orientation": vertical ? undefined : api.orientation,
                "data-scope": "steps",
                "data-part": "list",
                "data-orientation": api.orientation,
            });
        },

        getItemProps(item) {
            const state = api.getItemState(item);
            return normalize({
                role: vertical ? "listitem" : "presentation",
                dir,
                "data-scope": "steps",
                "data-part": "item",
                "data-orientation": api.orientation,
                "data-state": state.current ? "open" : "closed",
                "data-current": dataAttr(state.current),
                "data-complete": dataAttr(state.completed),
                "data-incomplete": dataAttr(state.incomplete),
            });
        },

        getTriggerProps(item) {
            const state = api.getItemState(item);
            const disabled = Boolean(item.disabled);
            const invalid = Boolean(item.invalid);
            const stop = state.current || (api.isCompleted && state.last);
            const interaction = itemInteractionHandlers({
                service,
                key: String(item.index),
                disabled,
                getSource: () => itemInteractionSource?.(String(item.index)),
            });

            const onClick = chainHandler(
                interaction.onClick as ((e: MouseEvent) => void) | undefined,
                () => {
                    if (disabled || api.linear) return;
                    api.setStep(item.index);
                },
            );

            const onKeyDown = chainHandler(
                interaction.onKeyDown as
                    | ((e: KeyboardEvent) => void)
                    | undefined,
                (event: KeyboardEvent) => {
                    if (disabled) return;
                    const current = event.currentTarget as HTMLElement | null;
                    if (!current) return;
                    const list =
                        current.closest<HTMLElement>('[data-part="list"]');
                    const horizontal = !vertical;
                    const rtl = dir === "rtl";

                    if (horizontal && event.key === "ArrowRight") {
                        event.preventDefault();
                        moveFocus(list, current, rtl ? "prev" : "next");
                    } else if (horizontal && event.key === "ArrowLeft") {
                        event.preventDefault();
                        moveFocus(list, current, rtl ? "next" : "prev");
                    } else if (vertical && event.key === "ArrowDown") {
                        event.preventDefault();
                        moveFocus(list, current, "next");
                    } else if (vertical && event.key === "ArrowUp") {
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
                id: triggerId(item.index),
                type: "button",
                role: vertical ? undefined : "tab",
                dir,
                disabled,
                tabIndex: vertical ? undefined : stop ? 0 : -1,
                "aria-selected": vertical ? undefined : state.current,
                "aria-expanded": vertical ? state.current : undefined,
                "aria-current": vertical && state.current ? "step" : undefined,
                "aria-disabled": disabled ? true : undefined,
                "aria-invalid": invalid ? true : undefined,
                "aria-controls": contentId(item.index),
                "data-scope": "steps",
                "data-part": "trigger",
                "data-ownedby": rootId,
                "data-orientation": api.orientation,
                "data-state": state.current ? "open" : "closed",
                "data-current": dataAttr(state.current),
                "data-complete": dataAttr(state.completed),
                "data-incomplete": dataAttr(state.incomplete),
                "data-disabled": dataAttr(disabled),
                "data-invalid": dataAttr(invalid),
                onClick,
                onKeyDown,
            });
        },

        getIndicatorProps(item) {
            const state = api.getItemState(item);
            return normalize({
                dir,
                "aria-hidden": true,
                "aria-checked": state.completed || undefined,
                "data-scope": "steps",
                "data-part": "indicator",
                "data-current": dataAttr(state.current),
                "data-complete": dataAttr(state.completed),
                "data-incomplete": dataAttr(state.incomplete),
            });
        },

        getSeparatorProps(item) {
            const state = api.getItemState(item);
            return normalize({
                dir,
                "aria-hidden": true,
                "data-scope": "steps",
                "data-part": "separator",
                "data-orientation": api.orientation,
                "data-current": dataAttr(state.current),
                "data-complete": dataAttr(state.completed),
                "data-incomplete": dataAttr(state.incomplete),
            });
        },

        getContentProps(item) {
            const state = api.getItemState(item);
            return normalize({
                id: contentId(item.index),
                role: vertical ? "region" : "tabpanel",
                tabIndex: 0,
                dir,
                hidden: !state.current,
                "aria-labelledby": triggerId(item.index),
                "data-scope": "steps",
                "data-part": "content",
                "data-orientation": api.orientation,
                "data-state": state.current ? "open" : "closed",
            });
        },

        getNextTriggerProps() {
            return normalize({
                type: "button",
                dir,
                disabled: !api.hasNextStep,
                "data-scope": "steps",
                "data-part": "next-trigger",
                "data-disabled": dataAttr(!api.hasNextStep),
                onClick() {
                    api.goToNextStep();
                },
            });
        },

        getPrevTriggerProps() {
            return normalize({
                type: "button",
                dir,
                disabled: !api.hasPrevStep,
                "data-scope": "steps",
                "data-part": "prev-trigger",
                "data-disabled": dataAttr(!api.hasPrevStep),
                onClick() {
                    api.goToPrevStep();
                },
            });
        },

        getProgressProps() {
            return normalize({
                role: "progressbar",
                dir,
                "aria-valuemin": 0,
                "aria-valuemax": api.count,
                "aria-valuenow": api.value,
                "aria-valuetext": `${api.percent}%`,
                "data-scope": "steps",
                "data-part": "progress",
                "data-complete": dataAttr(api.isCompleted),
            });
        },
    };
}
