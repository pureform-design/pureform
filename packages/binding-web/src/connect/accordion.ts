// Web DOM connector for the pure @pureform/machines/accordion state machine.

import { dataAttr } from "@pureform/fsm-web";
import * as accordion from "@pureform/machines/accordion";

import type { WebNormalizeProps } from "./button";
import { chainHandler, itemInteractionHandlers } from "./item-interaction";

const identityNormalize: WebNormalizeProps = (props) => props;

export interface AccordionWebApi extends accordion.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getItemProps: (
        item: accordion.ItemProps,
    ) => Record<string, unknown>;
    readonly getItemTriggerProps: (
        item: accordion.ItemProps,
    ) => Record<string, unknown>;
    readonly getItemContentProps: (
        item: accordion.ItemProps,
    ) => Record<string, unknown>;
    readonly getItemIndicatorProps: (
        item: accordion.ItemProps,
    ) => Record<string, unknown>;
}

/** Connects a running accordion FSM service to Web DOM attribute/event props. */
export function connectAccordionWeb(
    service: accordion.Service,
    normalize: WebNormalizeProps = identityNormalize,
): AccordionWebApi {
    const api = accordion.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const dir = service.prop("dir");
    const itemInteractionSource = service.prop("itemInteractionSource");

    const rootId = ids?.root ?? `accordion:${id}`;
    const itemId = (value: string) =>
        ids?.item?.(value) ?? `accordion:${id}:item:${value}`;
    const triggerId = (value: string) =>
        ids?.itemTrigger?.(value) ?? `accordion:${id}:trigger:${value}`;
    const contentId = (value: string) =>
        ids?.itemContent?.(value) ?? `accordion:${id}:content:${value}`;

    const moveFocus = (
        current: HTMLElement,
        step: "next" | "prev" | "first" | "last",
    ) => {
        const root = current.closest<HTMLElement>(
            `[data-scope="accordion"][data-part="root"]`,
        );
        if (!root) return;
        const triggers = [
            ...root.querySelectorAll<HTMLElement>(
                '[data-scope="accordion"][data-part="item-trigger"]:not([disabled]):not([data-disabled])',
            ),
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
                "data-scope": "accordion",
                "data-part": "root",
                "data-orientation": api.orientation,
                "data-disabled": dataAttr(api.disabled),
            });
        },

        getItemProps(item) {
            const state = api.getItemState(item);
            return normalize({
                id: itemId(item.value),
                dir,
                "data-scope": "accordion",
                "data-part": "item",
                "data-value": item.value,
                "data-state": state.expanded ? "open" : "closed",
                "data-disabled": dataAttr(state.disabled),
                "data-focus": dataAttr(state.focused),
                "data-orientation": api.orientation,
            });
        },

        getItemTriggerProps(item) {
            const state = api.getItemState(item);
            const interaction = itemInteractionHandlers({
                service,
                key: item.value,
                disabled: state.disabled,
                getSource: () => itemInteractionSource?.(item.value),
            });

            const onClick = chainHandler(
                interaction.onClick as ((e: MouseEvent) => void) | undefined,
                () => {
                    if (state.disabled) return;
                    service.send({ type: "TRIGGER.CLICK", value: item.value });
                },
            );

            const onFocus = chainHandler(
                interaction.onFocus as ((e: FocusEvent) => void) | undefined,
                () => {
                    if (state.disabled) return;
                    service.send({ type: "TRIGGER.FOCUS", value: item.value });
                },
            );

            const onBlur = chainHandler(
                interaction.onBlur as ((e: FocusEvent) => void) | undefined,
                () => {
                    service.send({ type: "TRIGGER.BLUR" });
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
                    const horizontal = api.orientation === "horizontal";
                    const rtl = dir === "rtl";

                    if (horizontal && event.key === "ArrowRight") {
                        event.preventDefault();
                        moveFocus(current, rtl ? "prev" : "next");
                    } else if (horizontal && event.key === "ArrowLeft") {
                        event.preventDefault();
                        moveFocus(current, rtl ? "next" : "prev");
                    } else if (!horizontal && event.key === "ArrowDown") {
                        event.preventDefault();
                        moveFocus(current, "next");
                    } else if (!horizontal && event.key === "ArrowUp") {
                        event.preventDefault();
                        moveFocus(current, "prev");
                    } else if (event.key === "Home") {
                        event.preventDefault();
                        moveFocus(current, "first");
                    } else if (event.key === "End") {
                        event.preventDefault();
                        moveFocus(current, "last");
                    }
                },
            );

            return normalize({
                ...interaction,
                id: triggerId(item.value),
                type: "button",
                dir,
                disabled: state.disabled,
                "aria-expanded": state.expanded,
                "aria-controls": contentId(item.value),
                "aria-disabled": state.disabled ? true : undefined,
                "data-scope": "accordion",
                "data-part": "item-trigger",
                "data-value": item.value,
                "data-ownedby": rootId,
                "data-state": state.expanded ? "open" : "closed",
                "data-disabled": dataAttr(state.disabled),
                "data-focus": dataAttr(state.focused),
                "data-orientation": api.orientation,
                onClick,
                onFocus,
                onBlur,
                onKeyDown,
            });
        },

        getItemContentProps(item) {
            const state = api.getItemState(item);
            return normalize({
                id: contentId(item.value),
                role: "region",
                dir,
                hidden: !state.expanded,
                "aria-labelledby": triggerId(item.value),
                "data-scope": "accordion",
                "data-part": "item-content",
                "data-value": item.value,
                "data-state": state.expanded ? "open" : "closed",
                "data-disabled": dataAttr(state.disabled),
                "data-orientation": api.orientation,
            });
        },

        getItemIndicatorProps(item) {
            const state = api.getItemState(item);
            return normalize({
                dir,
                "aria-hidden": true,
                "data-scope": "accordion",
                "data-part": "item-indicator",
                "data-state": state.expanded ? "open" : "closed",
                "data-disabled": dataAttr(state.disabled),
                "data-orientation": api.orientation,
            });
        },
    };
}
