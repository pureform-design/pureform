import { trackFormControl } from "@pureform/fsm-web";
import * as numberInput from "@pureform/machines/number-input";

import type { WebNormalizeProps } from "./button";

const dataAttr = (condition: boolean | undefined): "" | undefined =>
    condition ? "" : undefined;

const ariaAttr = (condition: boolean | undefined): "true" | undefined =>
    condition ? "true" : undefined;

export interface NumberInputWebApi extends numberInput.Api {
    readonly focus: () => void;
    readonly getRootProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
    readonly getControlProps: () => Record<string, unknown>;
    readonly getValueTextProps: () => Record<string, unknown>;
    readonly getInputProps: () => Record<string, unknown>;
    readonly getIncrementTriggerProps: () => Record<string, unknown>;
    readonly getDecrementTriggerProps: () => Record<string, unknown>;
    readonly getScrubberProps: () => Record<string, unknown>;
}

interface NumberInputDomController {
    service: numberInput.Service;
    inputEl: HTMLInputElement | null;
    stopFormControl: (() => void) | null;
    stopWheel: (() => void) | null;
    stopRelease: (() => void) | null;
    stopScrub: (() => void) | null;
    pendingLockCount: number;
    lockDoc: Document | null;
    lockTarget: HTMLElement | null;
    lockAcquired: boolean;
    stopLockWatch: (() => void) | null;
    pressedByPointer: boolean;
    readonly setInputEl: (el: HTMLElement | null) => void;
    readonly cleanupRelease: () => void;
    readonly cleanupScrub: () => void;
}

const controllers = new WeakMap<object, NumberInputDomController>();

function getController(service: numberInput.Service): NumberInputDomController {
    const key = service.refs as object;
    let ctrl = controllers.get(key);
    if (ctrl) {
        ctrl.service = service;
        return ctrl;
    }

    const cleanupForm = () => {
        ctrl?.stopFormControl?.();
        if (ctrl) ctrl.stopFormControl = null;
    };

    const cleanupWheel = () => {
        ctrl?.stopWheel?.();
        if (ctrl) ctrl.stopWheel = null;
    };

    const cleanupRelease = () => {
        ctrl?.stopRelease?.();
        if (ctrl) ctrl.stopRelease = null;
    };

    const cleanupScrub = () => {
        const stop = ctrl?.stopScrub;
        if (ctrl) ctrl.stopScrub = null;
        stop?.();
        if (stop && ctrl?.service.state.get() === "scrubbing") {
            ctrl.service.send({ type: "SCRUBBER.END" });
        }
    };

    ctrl = {
        service,
        inputEl: null,
        stopFormControl: null,
        stopWheel: null,
        stopRelease: null,
        stopScrub: null,
        pendingLockCount: 0,
        lockDoc: null,
        lockTarget: null,
        lockAcquired: false,
        stopLockWatch: null,
        pressedByPointer: false,
        cleanupRelease,
        cleanupScrub,
        setInputEl(el) {
            const input = el as HTMLInputElement | null;
            if (ctrl!.inputEl === input) return;
            cleanupForm();
            cleanupWheel();
            if (!input) {
                cleanupRelease();
                cleanupScrub();
            }
            ctrl!.inputEl = input;
            if (input) {
                ctrl!.stopFormControl = trackFormControl(input, {
                    onFieldsetDisabledChange(disabled) {
                        const svc = ctrl!.service;
                        svc.send({
                            type: "FIELDSET.DISABLED_CHANGE",
                            disabled,
                        });
                        if (svc.context.get("fieldsetDisabled") !== disabled) {
                            setTimeout(() => {
                                ctrl!.service.send({
                                    type: "FIELDSET.DISABLED_CHANGE",
                                    disabled,
                                });
                            }, 0);
                        }
                    },
                    onFormReset() {
                        ctrl!.service.send({ type: "FORM.RESET" });
                    },
                });
                const handleWheel = (event: WheelEvent) => {
                    ctrl!.service.send({
                        type: "INPUT.WHEEL",
                        deltaY: event.deltaY,
                        preventDefault: () => event.preventDefault(),
                    });
                };
                input.addEventListener("wheel", handleWheel, {
                    passive: false,
                });
                ctrl!.stopWheel = () => {
                    input.removeEventListener("wheel", handleWheel);
                };
            }
        },
    };
    controllers.set(key, ctrl);
    return ctrl;
}

export function connectNumberInputWeb(
    service: numberInput.Service,
    normalize: WebNormalizeProps,
): NumberInputWebApi {
    const api = numberInput.connect(service);
    const ctrl = getController(service);
    const translations = service.prop("translations");

    const bindTrigger = (
        hint: "increment" | "decrement",
        triggerId: string,
        canStep: boolean,
        defaultLabel: string,
    ): Record<string, unknown> => {
        const triggerDisabled = !canStep;
        return normalize({
            id: triggerId,
            type: "button",
            tabIndex: -1,
            "aria-label":
                hint === "increment"
                    ? (translations?.incrementLabel ?? defaultLabel)
                    : (translations?.decrementLabel ?? defaultLabel),
            "aria-controls": api.inputId,
            "aria-disabled": ariaAttr(triggerDisabled),
            "data-scope": "number-input",
            "data-part":
                hint === "increment"
                    ? "increment-trigger"
                    : "decrement-trigger",
            "data-disabled": dataAttr(triggerDisabled),
            onPointerDown(event: PointerEvent) {
                if (triggerDisabled || event.button !== 0) return;
                event.preventDefault();
                if (service.prop("focusInputOnChange") !== false) {
                    ctrl.inputEl?.focus();
                }
                ctrl.pressedByPointer = true;
                ctrl.cleanupRelease();
                service.send({
                    type: "TRIGGER.PRESS_DOWN",
                    hint,
                    pointerType: event.pointerType,
                });
                const doc = (event.currentTarget as Element | null)
                    ?.ownerDocument;
                if (!doc) return;
                const release = () => {
                    ctrl.cleanupRelease();
                    service.send({
                        type: "TRIGGER.PRESS_UP",
                        hint,
                        pointerType: event.pointerType,
                    });
                };
                doc.addEventListener("pointerup", release, true);
                doc.addEventListener("pointercancel", release, true);
                ctrl.stopRelease = () => {
                    doc.removeEventListener("pointerup", release, true);
                    doc.removeEventListener("pointercancel", release, true);
                };
            },
            onPointerLeave(event: PointerEvent) {
                if (event.pointerType !== "mouse") return;
                if (ctrl.stopRelease) {
                    ctrl.cleanupRelease();
                    service.send({
                        type: "TRIGGER.PRESS_UP",
                        hint,
                        pointerType: event.pointerType,
                    });
                }
            },
            onClick() {
                if (ctrl.pressedByPointer) {
                    ctrl.pressedByPointer = false;
                    return;
                }
                if (triggerDisabled) return;
                if (hint === "increment") api.increment();
                else api.decrement();
            },
        });
    };

    const hasFiniteMin = api.min > Number.MIN_SAFE_INTEGER;
    const hasFiniteMax = api.max < Number.MAX_SAFE_INTEGER;

    return {
        ...api,
        focus() {
            if (ctrl.inputEl) {
                ctrl.inputEl.focus();
            } else {
                api.focus();
            }
        },
        getRootProps() {
            return normalize({
                id: api.rootId,
                dir: api.dir,
                "data-scope": "number-input",
                "data-part": "root",
                "data-disabled": dataAttr(api.disabled),
                "data-focus": dataAttr(api.focused),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
            });
        },
        getLabelProps() {
            return normalize({
                id: api.labelId,
                htmlFor: api.inputId,
                "data-scope": "number-input",
                "data-part": "label",
                "data-disabled": dataAttr(api.disabled),
                "data-focus": dataAttr(api.focused),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
                "data-required": dataAttr(api.required),
            });
        },
        getControlProps() {
            return normalize({
                id: api.controlId,
                role: "group",
                "aria-disabled": ariaAttr(api.disabled),
                "data-scope": "number-input",
                "data-part": "control",
                "data-disabled": dataAttr(api.disabled),
                "data-focus": dataAttr(api.focused),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
            });
        },
        getValueTextProps() {
            return normalize({
                id: api.valueTextId,
                dir: api.dir,
                "data-scope": "number-input",
                "data-part": "value-text",
                "data-disabled": dataAttr(api.disabled),
                "data-focus": dataAttr(api.focused),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
            });
        },
        getInputProps() {
            return normalize({
                id: api.inputId,
                role: "spinbutton",
                type: "text",
                inputMode: service.prop("inputMode") ?? "decimal",
                autoComplete: "off",
                autoCorrect: "off",
                spellCheck: false,
                name: service.prop("name"),
                form: service.prop("form"),
                pattern: service.prop("pattern"),
                disabled: api.disabled,
                readOnly: api.readOnly,
                required: api.required,
                value: api.value,
                "aria-valuemin": hasFiniteMin ? api.min : undefined,
                "aria-valuemax": hasFiniteMax ? api.max : undefined,
                "aria-valuenow": Number.isNaN(api.valueAsNumber)
                    ? undefined
                    : api.valueAsNumber,
                "aria-valuetext": api.valueText,
                "aria-roledescription": "numberfield",
                "aria-invalid": ariaAttr(api.invalid),
                "aria-required": ariaAttr(api.required),
                "data-scope": "number-input",
                "data-part": "input",
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
                ref: ctrl.setInputEl,
                onInput(event: InputEvent) {
                    const target = event.currentTarget as HTMLInputElement;
                    service.send({
                        type: "INPUT.CHANGE",
                        value: target.value,
                    });
                },
                onChange(event: Event) {
                    const target = event.currentTarget as HTMLInputElement;
                    if (target.value !== api.value) {
                        service.send({
                            type: "INPUT.CHANGE",
                            value: target.value,
                        });
                    }
                },
                onFocus() {
                    service.send({ type: "INPUT.FOCUS" });
                },
                onBlur() {
                    service.send({ type: "INPUT.BLUR" });
                },
                onKeyDown(event: KeyboardEvent) {
                    if (
                        api.disabled ||
                        api.readOnly ||
                        event.defaultPrevented ||
                        event.isComposing
                    ) {
                        return;
                    }
                    const step = event.shiftKey
                        ? api.largeStep
                        : event.altKey
                          ? api.smallStep
                          : api.step;
                    switch (event.key) {
                        case "Enter":
                            service.send({ type: "INPUT.COMMIT" });
                            break;
                        case "ArrowUp":
                            event.preventDefault();
                            api.increment(step);
                            break;
                        case "ArrowDown":
                            event.preventDefault();
                            api.decrement(step);
                            break;
                        case "PageUp":
                            event.preventDefault();
                            api.increment(api.largeStep);
                            break;
                        case "PageDown":
                            event.preventDefault();
                            api.decrement(api.largeStep);
                            break;
                        case "Home":
                            if (hasFiniteMin) {
                                event.preventDefault();
                                api.setToMin();
                            }
                            break;
                        case "End":
                            if (hasFiniteMax) {
                                event.preventDefault();
                                api.setToMax();
                            }
                            break;
                    }
                },
            });
        },
        getIncrementTriggerProps() {
            return bindTrigger(
                "increment",
                api.incrementTriggerId,
                api.canIncrement,
                "increment value",
            );
        },
        getDecrementTriggerProps() {
            return bindTrigger(
                "decrement",
                api.decrementTriggerId,
                api.canDecrement,
                "decrease value",
            );
        },
        getScrubberProps() {
            const interactive = !api.disabled && !api.readOnly;
            return normalize({
                id: api.scrubberId,
                dir: api.dir,
                role: "presentation",
                "data-scope": "number-input",
                "data-part": "scrubber",
                "data-disabled": dataAttr(api.disabled),
                "data-scrubbing": dataAttr(api.scrubbing),
                style: {
                    cursor: interactive ? "ew-resize" : undefined,
                    userSelect: "none",
                    touchAction: "none",
                },
                onPointerDown(event: PointerEvent) {
                    if (!interactive || event.button !== 0) return;
                    if (ctrl.stopScrub) return;
                    event.preventDefault();
                    const activePointerId = event.pointerId;
                    const target = event.currentTarget as HTMLElement | null;
                    const doc =
                        target?.ownerDocument ??
                        (typeof document !== "undefined" ? document : null);
                    const win =
                        doc?.defaultView ??
                        (typeof window !== "undefined" ? window : null);
                    service.send({ type: "SCRUBBER.START" });

                    const exitLockIfUnowned = () => {
                        if (
                            doc &&
                            target !== null &&
                            doc.pointerLockElement === target &&
                            !ctrl.stopScrub &&
                            typeof doc.exitPointerLock === "function"
                        ) {
                            try {
                                doc.exitPointerLock();
                            } catch {
                                // Ignore exitPointerLock errors in restricted environments.
                            }
                        }
                    };

                    const maybeStopLockWatch = () => {
                        if (ctrl.pendingLockCount <= 0 && !ctrl.stopScrub) {
                            ctrl.stopLockWatch?.();
                            ctrl.stopLockWatch = null;
                            ctrl.lockDoc = null;
                            ctrl.lockTarget = null;
                            ctrl.lockAcquired = false;
                        }
                    };

                    const ensureLockWatch = (
                        watchDoc: Document,
                        watchTarget: HTMLElement,
                    ) => {
                        if (
                            ctrl.stopLockWatch &&
                            ctrl.lockDoc === watchDoc &&
                            ctrl.lockTarget === watchTarget
                        ) {
                            return;
                        }
                        ctrl.stopLockWatch?.();
                        const onPointerLockChange = () => {
                            if (watchDoc.pointerLockElement === watchTarget) {
                                if (ctrl.pendingLockCount > 0) {
                                    ctrl.pendingLockCount -= 1;
                                }
                                if (!ctrl.stopScrub) {
                                    if (
                                        typeof watchDoc.exitPointerLock ===
                                        "function"
                                    ) {
                                        try {
                                            watchDoc.exitPointerLock();
                                        } catch {
                                            // Ignore exitPointerLock errors.
                                        }
                                    }
                                    maybeStopLockWatch();
                                } else {
                                    ctrl.lockAcquired = true;
                                }
                            } else if (ctrl.lockAcquired && ctrl.stopScrub) {
                                ctrl.lockAcquired = false;
                                ctrl.cleanupScrub();
                            }
                        };
                        const onPointerLockError = () => {
                            if (ctrl.pendingLockCount > 0) {
                                ctrl.pendingLockCount -= 1;
                            }
                            maybeStopLockWatch();
                        };
                        watchDoc.addEventListener(
                            "pointerlockchange",
                            onPointerLockChange,
                        );
                        watchDoc.addEventListener(
                            "pointerlockerror",
                            onPointerLockError,
                        );
                        ctrl.lockDoc = watchDoc;
                        ctrl.lockTarget = watchTarget;
                        ctrl.stopLockWatch = () => {
                            watchDoc.removeEventListener(
                                "pointerlockchange",
                                onPointerLockChange,
                            );
                            watchDoc.removeEventListener(
                                "pointerlockerror",
                                onPointerLockError,
                            );
                        };
                    };

                    if (
                        target &&
                        doc &&
                        typeof target.requestPointerLock === "function"
                    ) {
                        ensureLockWatch(doc, target);
                        ctrl.pendingLockCount += 1;
                        let promiseSettled = false;
                        try {
                            const result = target.requestPointerLock() as
                                | Promise<void>
                                | undefined;
                            if (result && typeof result.then === "function") {
                                void result.then(
                                    () => {
                                        if (promiseSettled) return;
                                        promiseSettled = true;
                                        if (ctrl.pendingLockCount > 0) {
                                            ctrl.pendingLockCount -= 1;
                                        }
                                        if (!ctrl.stopScrub) {
                                            exitLockIfUnowned();
                                        } else if (
                                            doc.pointerLockElement === target
                                        ) {
                                            ctrl.lockAcquired = true;
                                        }
                                        maybeStopLockWatch();
                                    },
                                    () => {
                                        if (promiseSettled) return;
                                        promiseSettled = true;
                                        if (ctrl.pendingLockCount > 0) {
                                            ctrl.pendingLockCount -= 1;
                                        }
                                        maybeStopLockWatch();
                                    },
                                );
                            }
                        } catch {
                            if (ctrl.pendingLockCount > 0) {
                                ctrl.pendingLockCount -= 1;
                            }
                            maybeStopLockWatch();
                        }
                    }

                    if (!doc) return;
                    let lastX = event.clientX;
                    const onPointerMove = (moveEvent: PointerEvent) => {
                        if (
                            activePointerId !== undefined &&
                            moveEvent.pointerId !== undefined &&
                            moveEvent.pointerId !== activePointerId
                        ) {
                            return;
                        }
                        const locked =
                            target !== null &&
                            doc.pointerLockElement === target;
                        const rawDelta =
                            locked && typeof moveEvent.movementX === "number"
                                ? moveEvent.movementX
                                : moveEvent.clientX - lastX;
                        lastX = moveEvent.clientX;
                        const delta = api.dir === "rtl" ? -rawDelta : rawDelta;
                        if (delta === 0) return;
                        const step = moveEvent.shiftKey
                            ? api.largeStep
                            : moveEvent.altKey
                              ? api.smallStep
                              : undefined;
                        service.send({
                            type: "SCRUBBER.MOVE",
                            delta,
                            step,
                        });
                    };
                    const onPointerEnd = (endEvent: PointerEvent) => {
                        if (
                            activePointerId !== undefined &&
                            endEvent.pointerId !== undefined &&
                            endEvent.pointerId !== activePointerId
                        ) {
                            return;
                        }
                        ctrl.cleanupScrub();
                    };
                    const onWindowBlur = () => {
                        ctrl.cleanupScrub();
                    };
                    doc.addEventListener("pointermove", onPointerMove, true);
                    doc.addEventListener("pointerup", onPointerEnd, true);
                    doc.addEventListener("pointercancel", onPointerEnd, true);
                    win?.addEventListener("blur", onWindowBlur);
                    ctrl.stopScrub = () => {
                        doc.removeEventListener(
                            "pointermove",
                            onPointerMove,
                            true,
                        );
                        doc.removeEventListener(
                            "pointerup",
                            onPointerEnd,
                            true,
                        );
                        doc.removeEventListener(
                            "pointercancel",
                            onPointerEnd,
                            true,
                        );
                        win?.removeEventListener("blur", onWindowBlur);
                        exitLockIfUnowned();
                        maybeStopLockWatch();
                    };
                },
            });
        },
    };
}
