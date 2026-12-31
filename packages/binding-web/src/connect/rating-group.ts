// Web DOM connector for the pure @pureform/machines/rating-group state machine.

import { dataAttr, trackFormControl } from "@pureform/fsm-web";
import * as ratingGroup from "@pureform/machines/rating-group";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

export interface RatingGroupWebApi extends ratingGroup.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
    readonly getControlProps: () => Record<string, unknown>;
    readonly getHiddenInputProps: () => Record<string, unknown>;
    readonly getItemProps: (
        item: ratingGroup.ItemProps,
    ) => Record<string, unknown>;
}

interface RatingGroupDomController {
    service: ratingGroup.Service;
    hiddenInputEl: HTMLInputElement | null;
    stopFormControl: (() => void) | null;
    autoFocused: boolean;
    readonly itemRefs: Map<number, (el: HTMLElement | null) => void>;
    readonly setHiddenInputEl: (el: HTMLInputElement | null) => void;
    readonly getItemRef: (
        index: number,
        isActive: boolean,
    ) => (el: HTMLElement | null) => void;
}

const controllers = new WeakMap<object, RatingGroupDomController>();

function getController(service: ratingGroup.Service): RatingGroupDomController {
    const key = (service as { readonly refs?: object }).refs ?? service;
    let ctrl = controllers.get(key);
    if (ctrl) {
        ctrl.service = service;
        return ctrl;
    }

    const cleanupForm = () => {
        ctrl?.stopFormControl?.();
        if (ctrl) ctrl.stopFormControl = null;
    };

    const activeIndexByRef = new Map<number, boolean>();

    ctrl = {
        service,
        hiddenInputEl: null,
        stopFormControl: null,
        autoFocused: false,
        itemRefs: new Map(),
        setHiddenInputEl(el) {
            if (ctrl!.hiddenInputEl === el) return;
            cleanupForm();
            ctrl!.hiddenInputEl = el;
            if (el) {
                ctrl!.stopFormControl = trackFormControl(el, {
                    onFieldsetDisabledChange(disabled) {
                        ctrl!.service.send({
                            type: "FIELDSET.DISABLED_CHANGE",
                            disabled,
                        });
                    },
                    onFormReset() {
                        ctrl!.service.send({ type: "FORM.RESET" });
                    },
                });
            }
        },
        getItemRef(index, isActive) {
            activeIndexByRef.set(index, isActive);
            let ref = ctrl!.itemRefs.get(index);
            if (!ref) {
                ref = (el: HTMLElement | null) => {
                    if (
                        !el ||
                        ctrl!.autoFocused ||
                        !activeIndexByRef.get(index) ||
                        !ctrl!.service.prop("autoFocus") ||
                        ctrl!.service.computed("isDisabled")
                    ) {
                        return;
                    }
                    ctrl!.autoFocused = true;
                    if (el.isConnected) {
                        el.focus();
                    } else {
                        queueMicrotask(() => {
                            if (el.isConnected) el.focus();
                        });
                    }
                };
                ctrl!.itemRefs.set(index, ref);
            }
            return ref;
        },
    };

    controllers.set(key, ctrl);
    return ctrl;
}

const visuallyHiddenStyle = {
    border: 0,
    clip: "rect(0 0 0 0)",
    height: "1px",
    margin: "-1px",
    overflow: "hidden",
    padding: 0,
    position: "absolute",
    width: "1px",
    whiteSpace: "nowrap",
    wordWrap: "normal",
} as const;

/** Connects a running rating-group FSM service to Web DOM attribute/event props. */
export function connectRatingGroupWeb(
    service: ratingGroup.Service,
    normalize: WebNormalizeProps = identityNormalize,
): RatingGroupWebApi {
    const api = ratingGroup.createApi(service);
    const ctrl = getController(service);
    const dir = service.prop("dir");
    const name = service.prop("name");
    const form = service.prop("form");

    const rootId = api.ids.root;
    const labelId = api.ids.label;
    const controlId = api.ids.control;
    const hiddenInputId = api.ids.hiddenInput;
    const itemId = (index: number) => api.ids.item(String(index));

    const isHalfPointer = (event: {
        clientX: number;
        currentTarget: EventTarget | null;
    }): boolean => {
        if (!api.allowHalf) return false;
        const target = event.currentTarget as HTMLElement | null;
        if (!target || typeof target.getBoundingClientRect !== "function") {
            return false;
        }
        const rect = target.getBoundingClientRect();
        if (rect.width <= 0) return false;
        const mid = rect.left + rect.width / 2;
        return dir === "rtl" ? event.clientX >= mid : event.clientX < mid;
    };

    const focusStar = (origin: EventTarget | null, index: number) => {
        const el = origin as HTMLElement | null;
        const doc = el?.ownerDocument;
        if (!doc) return;
        const clamped = Math.max(1, Math.min(api.count, index));
        const target = doc.getElementById(itemId(clamped));
        target?.focus();
    };

    const activeStarIndex =
        api.value > 0
            ? Math.max(1, Math.min(api.count, Math.ceil(api.value)))
            : 1;

    return {
        ...api,

        getRootProps() {
            return normalize({
                id: rootId,
                dir,
                "data-scope": "rating-group",
                "data-part": "root",
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
            });
        },

        getLabelProps() {
            return normalize({
                id: labelId,
                htmlFor: hiddenInputId,
                dir,
                "data-scope": "rating-group",
                "data-part": "label",
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
                onClick(event: MouseEvent) {
                    if (!api.interactive) return;
                    event.preventDefault();
                    focusStar(event.currentTarget, activeStarIndex);
                },
            });
        },

        getControlProps() {
            return normalize({
                id: controlId,
                role: "radiogroup",
                dir,
                "aria-orientation": "horizontal",
                "aria-labelledby": labelId,
                "aria-readonly": api.readOnly ? true : undefined,
                "aria-disabled": api.disabled ? true : undefined,
                "aria-invalid": api.invalid ? true : undefined,
                "data-scope": "rating-group",
                "data-part": "control",
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
                "data-hover": dataAttr(api.hovering),
                onPointerLeave() {
                    if (!api.interactive) return;
                    service.send({ type: "GROUP.POINTER_LEAVE" });
                },
            });
        },

        getHiddenInputProps() {
            return normalize({
                ref: ctrl.setHiddenInputEl,
                id: hiddenInputId,
                type: "text",
                hidden: true,
                name,
                form,
                disabled: api.disabled,
                readOnly: api.readOnly,
                required: api.required,
                value: api.value,
                tabIndex: -1,
                "aria-hidden": true,
                "aria-invalid": api.invalid ? true : undefined,
                style: visuallyHiddenStyle,
            });
        },

        getItemProps(item) {
            const state = api.getItemState(item);
            const isTabbable = item.index === activeStarIndex;
            const valueText = api.translations.ratingValueText(item.index);

            return normalize({
                ref: ctrl.getItemRef(item.index, isTabbable),
                id: itemId(item.index),
                role: "radio",
                dir,
                tabIndex: api.interactive ? (isTabbable ? 0 : -1) : undefined,
                "aria-checked": state.checked,
                "aria-label": valueText,
                "aria-disabled": api.disabled ? true : undefined,
                "aria-setsize": api.count,
                "aria-posinset": item.index,
                "data-scope": "rating-group",
                "data-part": "item",
                "data-index": item.index,
                "data-highlighted": dataAttr(state.highlighted),
                "data-checked": dataAttr(state.checked),
                "data-half": dataAttr(state.half),
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
                onPointerMove(event: PointerEvent) {
                    if (!api.interactive || event.pointerType === "touch") {
                        return;
                    }
                    service.send({
                        type: "ITEM.POINTER_OVER",
                        index: item.index,
                        half: isHalfPointer(event),
                    });
                },
                onClick(event: MouseEvent) {
                    if (!api.interactive) return;
                    const half =
                        event.detail === 0 ? false : isHalfPointer(event);
                    service.send({
                        type: "ITEM.CLICK",
                        index: item.index,
                        half,
                    });
                },
                onKeyDown(event: KeyboardEvent) {
                    if (!api.interactive) return;
                    const rtl = dir === "rtl";
                    const step = api.allowHalf ? 0.5 : 1;
                    const computeNextFocus = (isNext: boolean) => {
                        const target = isNext
                            ? Math.min(api.count, api.value + step)
                            : Math.max(0, api.value - step);
                        return target > 0 ? Math.ceil(target) : 1;
                    };
                    switch (event.key) {
                        case "ArrowRight":
                        case "ArrowDown": {
                            event.preventDefault();
                            const isNext = event.key === "ArrowDown" || !rtl;
                            service.send({
                                type: isNext
                                    ? "ITEM.ARROW_NEXT"
                                    : "ITEM.ARROW_PREV",
                            });
                            focusStar(
                                event.currentTarget,
                                computeNextFocus(isNext),
                            );
                            break;
                        }
                        case "ArrowLeft":
                        case "ArrowUp": {
                            event.preventDefault();
                            const isPrev = event.key === "ArrowUp" || !rtl;
                            service.send({
                                type: isPrev
                                    ? "ITEM.ARROW_PREV"
                                    : "ITEM.ARROW_NEXT",
                            });
                            focusStar(
                                event.currentTarget,
                                computeNextFocus(!isPrev),
                            );
                            break;
                        }
                        case "Home": {
                            event.preventDefault();
                            service.send({ type: "ITEM.HOME" });
                            focusStar(event.currentTarget, 1);
                            break;
                        }
                        case "End": {
                            event.preventDefault();
                            service.send({ type: "ITEM.END" });
                            focusStar(event.currentTarget, api.count);
                            break;
                        }
                        case " ": {
                            event.preventDefault();
                            service.send({
                                type: "ITEM.SPACE",
                                index: item.index,
                            });
                            break;
                        }
                    }
                },
            });
        },
    };
}
