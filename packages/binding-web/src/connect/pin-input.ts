// Web DOM connector for the pure pin-input machine.
// Zero Zag imports.

import { dataAttr, getFormOf, trackFormControl } from "@pureform/fsm-web";
import { createApi } from "@pureform/machines/pin-input";
import type {
    PinInputApi,
    PinInputService,
} from "@pureform/machines/pin-input";

import type { WebNormalizeProps } from "./button";

export interface PinInputWebApi extends PinInputApi {
    getRootProps(): Record<string, unknown>;
    getLabelProps(): Record<string, unknown>;
    getControlProps(): Record<string, unknown>;
    getInputProps(props: { readonly index: number }): Record<string, unknown>;
    getHiddenInputProps(): Record<string, unknown>;
}

interface PinInputDomState {
    service: PinInputService;
    readonly inputs: Map<number, HTMLInputElement>;
    readonly inputRefs: Map<number, (el: HTMLInputElement | null) => void>;
    hiddenInput: HTMLInputElement | null;
    stopFormControl: (() => void) | null;
    readonly setHiddenInputEl: (el: HTMLInputElement | null) => void;
    lastFocusedIndex: number;
    autoFocused: boolean;
    wasComplete: boolean;
    suppressResetAutoSubmit: boolean;
}

const domByService = new WeakMap<object, PinInputDomState>();

function getDomState(service: PinInputService): PinInputDomState {
    const key = (service as { readonly refs?: object }).refs ?? service;
    let state = domByService.get(key);
    if (!state) {
        const cleanupForm = () => {
            state?.stopFormControl?.();
            if (state) state.stopFormControl = null;
        };
        state = {
            service,
            inputs: new Map(),
            inputRefs: new Map(),
            hiddenInput: null,
            stopFormControl: null,
            lastFocusedIndex: -1,
            autoFocused: false,
            wasComplete: service.computed("isValueComplete"),
            suppressResetAutoSubmit: false,
            setHiddenInputEl(el) {
                if (state!.hiddenInput === el) return;
                cleanupForm();
                state!.hiddenInput = el;
                if (el) {
                    state!.stopFormControl = trackFormControl(el, {
                        onFieldsetDisabledChange(disabled) {
                            state!.service.send({
                                type: "FIELDSET.DISABLED_CHANGE",
                                disabled,
                            });
                        },
                        onFormReset() {
                            state!.suppressResetAutoSubmit = true;
                            state!.service.send({ type: "FORM.RESET" });
                            if (state!.service.computed("isValueComplete")) {
                                state!.wasComplete = true;
                                state!.suppressResetAutoSubmit = false;
                            }
                        },
                    });
                }
            },
        };
        domByService.set(key, state);
    } else {
        state.service = service;
    }
    return state;
}

function getInputRef(
    dom: PinInputDomState,
    index: number,
): (el: HTMLInputElement | null) => void {
    let ref = dom.inputRefs.get(index);
    if (!ref) {
        ref = (el: HTMLInputElement | null) => {
            if (el) {
                dom.inputs.set(index, el);
                if (
                    index === 0 &&
                    !dom.autoFocused &&
                    dom.service.prop("autoFocus") &&
                    !dom.service.computed("isDisabled")
                ) {
                    dom.autoFocused = true;
                    if (el.isConnected) {
                        el.focus();
                    } else {
                        queueMicrotask(() => {
                            if (el.isConnected) el.focus();
                        });
                    }
                }
            } else {
                dom.inputs.delete(index);
            }
        };
        dom.inputRefs.set(index, ref);
    }
    return ref;
}

function maybeAutoSubmit(dom: PinInputDomState): void {
    const complete = dom.service.computed("isValueComplete");
    const justCompleted = complete && !dom.wasComplete;
    dom.wasComplete = complete;
    if (dom.suppressResetAutoSubmit) {
        if (complete) {
            dom.suppressResetAutoSubmit = false;
        }
        return;
    }
    if (!justCompleted || !dom.service.prop("autoSubmit")) return;
    const anchor = dom.hiddenInput ?? dom.inputs.get(0);
    const form = getFormOf(anchor);
    if (!form) return;
    // Synchronize DOM form controls before submission so constraint validation
    // and FormData observe the completed PIN even before a framework re-render.
    if (dom.hiddenInput) {
        const valueAsString = dom.service.computed("valueAsString");
        if (dom.hiddenInput.value !== valueAsString) {
            dom.hiddenInput.value = valueAsString;
        }
    }
    const normalized = dom.service.computed("normalizedValue");
    for (const [idx, input] of dom.inputs) {
        const cellValue = normalized[idx] ?? "";
        if (input.value !== cellValue) {
            input.value = cellValue;
        }
    }
    if (typeof form.requestSubmit === "function") {
        form.requestSubmit();
    } else {
        form.dispatchEvent(
            new Event("submit", { bubbles: true, cancelable: true }),
        );
    }
}

function syncFocus(
    dom: PinInputDomState,
    focusedIndex: number,
    selectOnFocus: boolean,
): void {
    if (dom.lastFocusedIndex === focusedIndex) return;
    const prev = dom.lastFocusedIndex;
    dom.lastFocusedIndex = focusedIndex;

    if (focusedIndex >= 0) {
        const target = dom.inputs.get(focusedIndex);
        if (target && target.ownerDocument.activeElement !== target) {
            target.focus();
            if (selectOnFocus) {
                target.select();
            }
        }
    } else if (prev >= 0) {
        const prevEl = dom.inputs.get(prev);
        if (prevEl && prevEl.ownerDocument.activeElement === prevEl) {
            prevEl.blur();
        }
    }
}

export function connectPinInputWeb(
    service: PinInputService,
    normalize: WebNormalizeProps = (props) => props,
): PinInputWebApi {
    const api = createApi(service);
    const dom = getDomState(service);

    syncFocus(dom, api.focusedIndex, api.selectOnFocus);
    maybeAutoSubmit(dom);

    const commonData = {
        "data-disabled": dataAttr(api.disabled),
        "data-invalid": dataAttr(api.invalid),
        "data-readonly": dataAttr(api.readOnly),
        "data-complete": dataAttr(api.complete),
    };

    const firstEmpty = (() => {
        const idx = api.value.findIndex((v) => v === "");
        return idx === -1 ? Math.max(0, api.count - 1) : idx;
    })();

    return {
        ...api,

        getRootProps() {
            return normalize({
                id: api.ids.root,
                dir: api.dir,
                "data-scope": "pin-input",
                "data-part": "root",
                ...commonData,
            });
        },

        getLabelProps() {
            return normalize({
                id: api.ids.label,
                htmlFor: api.ids.input(firstEmpty),
                dir: api.dir,
                "data-scope": "pin-input",
                "data-part": "label",
                ...commonData,
                onClick(event: MouseEvent) {
                    event.preventDefault();
                    if (api.disabled) return;
                    service.send({ type: "FOCUS" });
                    syncFocus(
                        dom,
                        service.context.get("focusedIndex"),
                        api.selectOnFocus,
                    );
                },
            });
        },

        getControlProps() {
            return normalize({
                id: api.ids.control,
                dir: api.dir,
                "data-scope": "pin-input",
                "data-part": "control",
                ...commonData,
            });
        },

        getInputProps({ index }: { readonly index: number }) {
            const cellValue = api.value[index] ?? "";
            const isFocused = api.focusedIndex === index;
            const firstEmpty = api.value.findIndex((v) => !v);
            const tabbableIndex =
                api.focusedIndex >= 0
                    ? api.focusedIndex
                    : firstEmpty >= 0
                      ? firstEmpty
                      : Math.max(0, api.count - 1);
            const inputType = api.mask
                ? "password"
                : api.type === "numeric"
                  ? "tel"
                  : "text";

            return normalize({
                ref: getInputRef(dom, index),
                id: api.ids.input(index),
                type: inputType,
                inputMode: api.type === "numeric" ? "numeric" : "text",
                pattern: api.pattern,
                autoComplete: api.otp ? "one-time-code" : "off",
                autoCapitalize: "none",
                dir: api.dir,
                tabIndex: api.disabled
                    ? undefined
                    : index === tabbableIndex
                      ? 0
                      : -1,
                value: cellValue,
                placeholder: isFocused ? "" : api.placeholder,
                disabled: api.disabled,
                readOnly: api.readOnly,
                required: api.required,
                "aria-label": api.getInputLabel(index),
                "aria-invalid": api.invalid ? "true" : undefined,
                "data-scope": "pin-input",
                "data-part": "input",
                "data-index": index,
                "data-ownedby": api.ids.root,
                ...commonData,
                onFocus(event: FocusEvent) {
                    dom.lastFocusedIndex = index;
                    service.send({ type: "INPUT.FOCUS", index });
                    if (api.selectOnFocus) {
                        (event.currentTarget as HTMLInputElement).select();
                    }
                },
                onBlur(event: FocusEvent) {
                    const related = event.relatedTarget as Node | null;
                    for (const input of dom.inputs.values()) {
                        if (input === related) return;
                    }
                    dom.lastFocusedIndex = -1;
                    service.send({ type: "INPUT.BLUR" });
                },
                onChange(event: { currentTarget: HTMLInputElement }) {
                    dom.suppressResetAutoSubmit = false;
                    const input = event.currentTarget;
                    const raw = input.value;
                    const current =
                        service.computed("normalizedValue")[index] ?? "";
                    let next = raw;
                    if (raw.length === 2 && current.length === 1) {
                        next = raw[0] === current ? raw[1]! : raw[0]!;
                    }
                    service.send({ type: "INPUT.CHANGE", index, value: next });
                    // Ensure DOM input stays synced even if the character was rejected.
                    const after =
                        service.computed("normalizedValue")[index] ?? "";
                    if (input.value !== after) {
                        input.value = after;
                    }
                    syncFocus(
                        dom,
                        service.context.get("focusedIndex"),
                        api.selectOnFocus,
                    );
                    maybeAutoSubmit(dom);
                },
                onPaste(event: ClipboardEvent) {
                    event.preventDefault();
                    dom.suppressResetAutoSubmit = false;
                    const text =
                        event.clipboardData?.getData("text/plain") ?? "";
                    service.send({ type: "INPUT.PASTE", index, value: text });
                    syncFocus(
                        dom,
                        service.context.get("focusedIndex"),
                        api.selectOnFocus,
                    );
                    maybeAutoSubmit(dom);
                },
                onKeyDown(event: KeyboardEvent) {
                    if (api.disabled) return;
                    if (event.key === "Backspace") {
                        event.preventDefault();
                        service.send({ type: "INPUT.BACKSPACE", index });
                        syncFocus(
                            dom,
                            service.context.get("focusedIndex"),
                            api.selectOnFocus,
                        );
                        return;
                    }
                    if (event.key === "Delete") {
                        event.preventDefault();
                        service.send({ type: "INPUT.DELETE", index });
                        return;
                    }
                    if (event.key === "ArrowLeft") {
                        event.preventDefault();
                        service.send({ type: "INPUT.ARROW_LEFT", index });
                        syncFocus(
                            dom,
                            service.context.get("focusedIndex"),
                            api.selectOnFocus,
                        );
                        return;
                    }
                    if (event.key === "ArrowRight") {
                        event.preventDefault();
                        service.send({ type: "INPUT.ARROW_RIGHT", index });
                        syncFocus(
                            dom,
                            service.context.get("focusedIndex"),
                            api.selectOnFocus,
                        );
                        return;
                    }
                    if (event.key === "Home") {
                        event.preventDefault();
                        service.send({ type: "INPUT.HOME" });
                        syncFocus(
                            dom,
                            service.context.get("focusedIndex"),
                            api.selectOnFocus,
                        );
                        return;
                    }
                    if (event.key === "End") {
                        event.preventDefault();
                        service.send({ type: "INPUT.END" });
                        syncFocus(
                            dom,
                            service.context.get("focusedIndex"),
                            api.selectOnFocus,
                        );
                    }
                },
            });
        },

        getHiddenInputProps() {
            return normalize({
                ref: dom.setHiddenInputEl,
                id: api.ids.hiddenInput,
                type: "text",
                tabIndex: -1,
                "aria-hidden": "true",
                name: api.name,
                form: api.form,
                value: api.valueAsString,
                minLength: api.count,
                maxLength: api.count,
                pattern: api.count > 0 ? `.{${api.count}}` : undefined,
                disabled: api.disabled,
                readOnly: api.readOnly,
                required: api.required,
                onChange() {},
                onInvalid(event: Event) {
                    const hidden = event.currentTarget as HTMLInputElement;
                    const idx = service
                        .computed("normalizedValue")
                        .findIndex((v) => v === "");
                    const target = dom.inputs.get(idx === -1 ? 0 : idx);
                    if (!target) return;
                    event.preventDefault();
                    target.setCustomValidity(hidden.validationMessage);
                    target.reportValidity();
                    target.setCustomValidity("");
                },
                style: {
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
                },
            });
        },
    };
}
