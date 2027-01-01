import { trackFormControl } from "@pureform/fsm-web";
import * as dateInput from "@pureform/machines/date-input";
import type {
    EditableSegmentType,
    HiddenInputProps,
    IntlTranslations,
    SegmentGroupProps,
    SegmentProps,
} from "@pureform/machines/date-input";

import type { WebNormalizeProps } from "./button";

const dataAttr = (condition: boolean | undefined): "" | undefined =>
    condition ? "" : undefined;

const resolveSegmentLabel = (
    segmentType: EditableSegmentType,
    translations?: IntlTranslations,
): string => {
    const label = translations?.segmentLabel;
    if (typeof label === "function") return label(segmentType);
    if (label && label[segmentType]) return label[segmentType];
    return segmentType;
};

export interface DateInputWebApi extends dateInput.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getLabelProps: (
        props?: SegmentGroupProps,
    ) => Record<string, unknown>;
    readonly getControlProps: (
        props?: SegmentGroupProps,
    ) => Record<string, unknown>;
    readonly getSegmentGroupProps: (
        props?: SegmentGroupProps,
    ) => Record<string, unknown>;
    readonly getSegmentProps: (props: SegmentProps) => Record<string, unknown>;
    readonly getHiddenInputProps: (
        props?: HiddenInputProps,
    ) => Record<string, unknown>;
}

interface DateInputDomController {
    service: dateInput.Service;
    hiddenInputEl: HTMLInputElement | null;
    cleanupFieldset: (() => void) | null;
    segmentEls: Map<string, HTMLElement>;
    segmentCleanups: Map<string, () => void>;
    segmentRefs: Map<string, (node: unknown) => void>;
    setHiddenInputEl: (node: unknown) => void;
    getSegmentRef: (
        index: number,
        segmentType: EditableSegmentType,
    ) => (node: unknown) => void;
    focusFirstSegment: (
        index: number,
        orderedTypes?: readonly dateInput.EditableSegmentType[],
    ) => boolean;
}

const controllers = new WeakMap<object, DateInputDomController>();

function getController(service: dateInput.Service): DateInputDomController {
    const key = service.refs as object;
    let ctrl = controllers.get(key);
    if (ctrl) {
        ctrl.service = service;
        return ctrl;
    }
    ctrl = {
        service,
        hiddenInputEl: null,
        cleanupFieldset: null,
        segmentEls: new Map(),
        segmentCleanups: new Map(),
        segmentRefs: new Map(),
        focusFirstSegment(
            index: number,
            orderedTypes?: readonly dateInput.EditableSegmentType[],
        ) {
            if (orderedTypes) {
                for (const type of orderedTypes) {
                    const el = ctrl!.segmentEls.get(`${index}:${type}`);
                    if (el) {
                        el.focus();
                        return true;
                    }
                }
            }
            const prefix = `${index}:`;
            for (const [segKey, el] of ctrl!.segmentEls.entries()) {
                if (segKey.startsWith(prefix)) {
                    el.focus();
                    return true;
                }
            }
            return false;
        },
        setHiddenInputEl(node: unknown) {
            const el =
                typeof HTMLInputElement !== "undefined" &&
                node instanceof HTMLInputElement
                    ? node
                    : null;
            if (ctrl!.hiddenInputEl === el) return;
            ctrl!.cleanupFieldset?.();
            ctrl!.cleanupFieldset = null;
            ctrl!.hiddenInputEl = el;
            if (!el) {
                for (const stop of ctrl!.segmentCleanups.values()) stop();
                ctrl!.segmentCleanups.clear();
                ctrl!.segmentEls.clear();
            }
            if (el) {
                ctrl!.cleanupFieldset = trackFormControl(el, {
                    onFieldsetDisabledChange(disabled) {
                        ctrl!.service.send({
                            type: "FIELDSET.DISABLED_CHANGE",
                            disabled,
                        });
                        if (
                            ctrl!.service.context.get("fieldsetDisabled") !==
                            disabled
                        ) {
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
            }
        },
        getSegmentRef(index, segmentType) {
            const segKey = `${index}:${segmentType}`;
            let refFn = ctrl!.segmentRefs.get(segKey);
            if (refFn) return refFn;
            refFn = (node: unknown) => {
                const el =
                    typeof HTMLElement !== "undefined" &&
                    node instanceof HTMLElement
                        ? node
                        : null;
                if (ctrl!.segmentEls.get(segKey) === el) return;
                ctrl!.segmentCleanups.get(segKey)?.();
                ctrl!.segmentCleanups.delete(segKey);
                if (!el) {
                    ctrl!.segmentEls.delete(segKey);
                    return;
                }
                ctrl!.segmentEls.set(segKey, el);
                const handleBeforeInput = (event: InputEvent) => {
                    event.preventDefault();
                    const svc = ctrl!.service;
                    const interactive =
                        !Boolean(svc.prop("disabled")) &&
                        !svc.context.get("fieldsetDisabled") &&
                        !Boolean(svc.prop("readOnly"));
                    if (!interactive) return;
                    if (
                        event.inputType === "deleteContentBackward" ||
                        event.inputType === "deleteContentForward"
                    ) {
                        svc.send({
                            type: "SEGMENT.CLEAR",
                            index,
                            segmentType,
                        });
                        return;
                    }
                    if (!event.data) return;
                    if (segmentType === "dayPeriod") {
                        const lower = event.data.trim().toLowerCase();
                        if (lower.startsWith("a")) {
                            svc.send({
                                type: "SEGMENT.SET_DAY_PERIOD",
                                index,
                                dayPeriod: "AM",
                            });
                        } else if (lower.startsWith("p")) {
                            svc.send({
                                type: "SEGMENT.SET_DAY_PERIOD",
                                index,
                                dayPeriod: "PM",
                            });
                        }
                        return;
                    }
                    const hourCycle = dateInput.resolveHourCycle(
                        svc.prop("locale") ?? "en-US",
                        svc.prop("hourCycle"),
                    );
                    for (const ch of event.data) {
                        if (/^[0-9]$/.test(ch)) {
                            svc.send({
                                type: "SEGMENT.TYPE_DIGIT",
                                index,
                                segmentType,
                                digit: ch,
                            });
                            const buf = svc.context.get("digitBuffer");
                            const fields =
                                svc.context.get("partials")[index] ?? {};
                            if (
                                dateInput.shouldAutoAdvance(
                                    segmentType,
                                    buf,
                                    fields,
                                    hourCycle,
                                )
                            ) {
                                moveSegmentFocus(el, 1);
                                break;
                            }
                        }
                    }
                };
                el.addEventListener("beforeinput", handleBeforeInput);
                ctrl!.segmentCleanups.set(segKey, () => {
                    el.removeEventListener("beforeinput", handleBeforeInput);
                });
            };
            ctrl!.segmentRefs.set(segKey, refFn);
            return refFn;
        },
    };
    controllers.set(key, ctrl);
    return ctrl;
}

const moveSegmentFocus = (el: HTMLElement, delta: -1 | 1): void => {
    const group = el.closest('[data-part="segment-group"]');
    if (!group) return;
    const spinbuttons = [
        ...group.querySelectorAll<HTMLElement>('[role="spinbutton"]'),
    ];
    const idx = spinbuttons.indexOf(el);
    if (idx === -1) return;
    const next = spinbuttons[idx + delta];
    next?.focus();
};

export function connectDateInputWeb(
    service: dateInput.Service,
    normalize: WebNormalizeProps,
): DateInputWebApi {
    const api = dateInput.connect(service);
    const ctrl = getController(service);
    const { parts } = dateInput;
    const isRtl = api.dir === "rtl";
    const interactive = !api.disabled && !api.readOnly;
    const ids = service.prop("ids");
    const translations = service.prop("translations");
    const emptyValueText = translations?.emptyValueText ?? "Empty";

    return {
        ...api,

        focus(index = 0) {
            const orderedTypes = api
                .getSegments({ index })
                .filter((s) => s.isEditable)
                .map((s) => s.type as EditableSegmentType);
            if (!ctrl.focusFirstSegment(index, orderedTypes)) {
                api.focus(index);
            }
        },

        getRootProps() {
            return normalize({
                ...parts.root.attrs,
                id: api.rootId,
                dir: api.dir,
                "data-focus": dataAttr(api.focused),
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(api.invalid),
            });
        },

        getLabelProps(props?: SegmentGroupProps) {
            const index = props?.index;
            return normalize({
                ...parts.label.attrs,
                id: index ? `${api.labelId}-${index}` : api.labelId,
                dir: api.dir,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(api.invalid),
                "data-required": dataAttr(api.required),
            });
        },

        getControlProps(props?: SegmentGroupProps) {
            const index = props?.index;
            const active = service.context.get("activeSegment");
            const controlFocused =
                index === undefined
                    ? api.focused
                    : api.focused &&
                      (active ? active.startsWith(`${index}:`) : index === 0);
            return normalize({
                ...parts.control.attrs,
                id: index ? `${api.controlId}-${index}` : api.controlId,
                dir: api.dir,
                "data-focus": dataAttr(controlFocused),
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(api.invalid),
            });
        },

        getSegmentGroupProps(props: SegmentGroupProps = {}) {
            const index = props.index ?? 0;
            const groupId =
                typeof ids?.segmentGroup === "function"
                    ? ids.segmentGroup(index)
                    : (ids?.segmentGroup ??
                      `date-input:${service.prop("id")}:segment-group:${index}`);
            return normalize({
                ...parts.segmentGroup.attrs,
                id: groupId,
                dir: api.dir,
                role: "group",
                "aria-labelledby": index
                    ? `${api.labelId}-${index}`
                    : api.labelId,
                "data-index": index,
                "data-focus": dataAttr(api.focused),
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(api.invalid),
            });
        },

        getSegmentProps(props: SegmentProps) {
            const { segment, index = 0 } = props;

            if (!segment.isEditable) {
                return normalize({
                    ...parts.segment.attrs,
                    dir: api.dir,
                    "aria-hidden": true,
                    "data-type": segment.type,
                    "data-readonly": dataAttr(api.readOnly),
                    "data-disabled": dataAttr(api.disabled),
                    "data-invalid": dataAttr(api.invalid),
                    style: { whiteSpace: "pre" },
                });
            }

            const segId =
                typeof ids?.segment === "function"
                    ? ids.segment(segment.type, index)
                    : typeof ids?.segment === "string"
                      ? `${ids.segment}-${index}-${segment.type}`
                      : undefined;

            const segmentType = segment.type as EditableSegmentType;
            const segState = api.getSegmentState(props);
            const handleDigit = (el: HTMLElement, digit: string): boolean => {
                service.send({
                    type: "SEGMENT.TYPE_DIGIT",
                    index,
                    segmentType,
                    digit,
                });
                const buf = service.context.get("digitBuffer");
                const fields = service.context.get("partials")[index] ?? {};
                if (
                    dateInput.shouldAutoAdvance(
                        segmentType,
                        buf,
                        fields,
                        api.hourCycle,
                    )
                ) {
                    moveSegmentFocus(el, 1);
                    return true;
                }
                return false;
            };
            return normalize({
                ...parts.segment.attrs,
                id: segId,
                dir: api.dir,
                role: "spinbutton",
                tabIndex: api.disabled ? undefined : 0,
                contentEditable: interactive || undefined,
                suppressContentEditableWarning: true,
                inputMode: segmentType === "dayPeriod" ? "text" : "numeric",
                spellCheck: false,
                autoCorrect: "off",
                "aria-label": resolveSegmentLabel(segmentType, translations),
                "aria-valuemin": segment.minValue,
                "aria-valuemax": segment.maxValue,
                "aria-valuenow": segment.value,
                "aria-valuetext": segment.isPlaceholder
                    ? emptyValueText
                    : segment.text,
                "aria-disabled": api.disabled || undefined,
                "aria-readonly": api.readOnly || undefined,
                "aria-required": api.required || undefined,
                "aria-invalid": api.invalid || undefined,
                "data-type": segmentType,
                "data-focus": dataAttr(segState.focused),
                "data-placeholder-shown": dataAttr(segment.isPlaceholder),
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(api.invalid),
                ref: ctrl.getSegmentRef(index, segmentType),
                onFocus() {
                    service.send({
                        type: "SEGMENT.FOCUS",
                        index,
                        segmentType,
                    });
                },
                onBlur() {
                    service.send({ type: "SEGMENT.BLUR" });
                },
                onKeyDown(event: KeyboardEvent) {
                    if (event.metaKey || event.ctrlKey || event.altKey) return;
                    const el = event.currentTarget as HTMLElement | null;
                    if (!el) return;

                    if (event.key === "ArrowLeft") {
                        event.preventDefault();
                        moveSegmentFocus(el, isRtl ? 1 : -1);
                        return;
                    }
                    if (event.key === "ArrowRight") {
                        event.preventDefault();
                        moveSegmentFocus(el, isRtl ? -1 : 1);
                        return;
                    }

                    if (!interactive) return;

                    if (event.key === "ArrowUp") {
                        event.preventDefault();
                        service.send({
                            type: "SEGMENT.STEP",
                            index,
                            segmentType,
                            delta: 1,
                        });
                        return;
                    }
                    if (event.key === "ArrowDown") {
                        event.preventDefault();
                        service.send({
                            type: "SEGMENT.STEP",
                            index,
                            segmentType,
                            delta: -1,
                        });
                        return;
                    }
                    if (event.key === "Home") {
                        event.preventDefault();
                        service.send({
                            type: "SEGMENT.SET_BOUND",
                            index,
                            segmentType,
                            bound: "min",
                        });
                        return;
                    }
                    if (event.key === "End") {
                        event.preventDefault();
                        service.send({
                            type: "SEGMENT.SET_BOUND",
                            index,
                            segmentType,
                            bound: "max",
                        });
                        return;
                    }
                    if (event.key === "Backspace" || event.key === "Delete") {
                        event.preventDefault();
                        service.send({
                            type: "SEGMENT.CLEAR",
                            index,
                            segmentType,
                        });
                        return;
                    }
                    if (segmentType === "dayPeriod") {
                        const lower = event.key.toLowerCase();
                        if (lower === "a") {
                            event.preventDefault();
                            service.send({
                                type: "SEGMENT.SET_DAY_PERIOD",
                                index,
                                dayPeriod: "AM",
                            });
                            return;
                        }
                        if (lower === "p") {
                            event.preventDefault();
                            service.send({
                                type: "SEGMENT.SET_DAY_PERIOD",
                                index,
                                dayPeriod: "PM",
                            });
                            return;
                        }
                        return;
                    }
                    if (/^[0-9]$/.test(event.key)) {
                        event.preventDefault();
                        handleDigit(el, event.key);
                    }
                },
            });
        },

        getHiddenInputProps(props: HiddenInputProps = {}) {
            const index = props.index ?? 0;
            const hiddenId =
                typeof ids?.hiddenInput === "function"
                    ? ids.hiddenInput(index)
                    : ids?.hiddenInput;
            return normalize({
                ...parts.hiddenInput.attrs,
                id: hiddenId,
                ref: index === 0 ? ctrl.setHiddenInputEl : undefined,
                type: "hidden",
                name: props.name ?? service.prop("name"),
                form: service.prop("form"),
                disabled: api.disabled,
                value: api.valueAsString[index] ?? "",
            });
        },
    };
}
