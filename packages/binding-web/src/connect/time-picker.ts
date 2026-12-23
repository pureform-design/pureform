// Web DOM prop connector for @pureform/machines/time-picker.

import { MachineStatus } from "@pureform/fsm-core";
import { dataAttr } from "@pureform/fsm-web";
import * as timePicker from "@pureform/machines/time-picker";
import type {
    DialLabelState,
    Period,
    ScrollItemState,
    TimeView,
} from "@pureform/machines/time-picker";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

interface KeyEventLike {
    key: string;
    preventDefault(): void;
}

const pct = (value: number) => `${value}%`;

const pointOnDial = (
    dial: HTMLElement | null,
    clientX: number,
    clientY: number,
): { x: number; y: number } | undefined => {
    if (!dial) return undefined;
    const box = dial.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return undefined;
    return {
        x: ((clientX - box.left) / box.width) * 100,
        y: ((clientY - box.top) / box.height) * 100,
    };
};

export interface TimePickerWebApi extends timePicker.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getHeadlineProps: () => Record<string, unknown>;
    readonly getBodyProps: () => Record<string, unknown>;
    readonly getSeparatorProps: () => Record<string, unknown>;
    readonly getSelectorProps: (view: TimeView) => Record<string, unknown>;
    readonly getScrollFieldProps: (view: TimeView) => Record<string, unknown>;
    readonly getScrollItemProps: (
        view: TimeView,
        item: ScrollItemState,
    ) => Record<string, unknown>;
    readonly getPeriodSelectorProps: () => Record<string, unknown>;
    readonly getPeriodProps: (period: Period) => Record<string, unknown>;
    readonly getDialProps: () => Record<string, unknown>;
    readonly getDialTrackProps: () => Record<string, unknown>;
    readonly getDialHandleProps: () => Record<string, unknown>;
    readonly getDialCenterProps: () => Record<string, unknown>;
    readonly getDialLabelProps: (
        label: DialLabelState,
    ) => Record<string, unknown>;
    readonly getActionsProps: () => Record<string, unknown>;
    readonly getFieldProps: (view: TimeView) => Record<string, unknown>;
    readonly getInputProps: (view: TimeView) => Record<string, unknown>;
    readonly getFieldLabelProps: (view: TimeView) => Record<string, unknown>;
    readonly getHiddenInputProps: () => Record<string, unknown>;
}

const activeDragCleanups = new WeakMap<object, () => void>();

/** Attaches unmount cleanup for active dial drag listeners so document pointer listeners do not
 *  leak if the time picker unmounts mid-drag. */
export function attachTimePickerWeb(
    service: Pick<timePicker.Service, "parts">,
): () => void {
    const { parts } = service;
    return () => {
        activeDragCleanups.get(parts)?.();
        activeDragCleanups.delete(parts);
    };
}

export function connectTimePickerWeb(
    service: timePicker.Service,
    normalize: WebNormalizeProps = identityNormalize,
): TimePickerWebApi {
    const api = timePicker.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const dir = service.prop("dir");
    const {
        time,
        view,
        hourCycle: cycle,
        translations,
        spokenValue,
        disabled,
        readOnly,
        interactive,
        dragging,
    } = api;

    if (!interactive || !dragging) {
        activeDragCleanups.get(service.parts)?.();
    }

    const rootId = ids?.root ?? `time-picker:${id}`;
    const headlineId = ids?.headline ?? `time-picker:${id}:headline`;
    const dialId = ids?.dial ?? `time-picker:${id}:dial`;
    const periodSelectorId = `time-picker:${id}:period`;
    const inputId = (of: TimeView) =>
        (of === "hour" ? ids?.hourInput : ids?.minuteInput) ??
        `time-picker:${id}:${of}-input`;

    const onKey = (of: TimeView, event: KeyEventLike) => {
        const key =
            dir === "rtl" && event.key === "ArrowLeft"
                ? "ArrowRight"
                : dir === "rtl" && event.key === "ArrowRight"
                  ? "ArrowLeft"
                  : event.key;
        const step = timePicker.timeKeyStep(key, of);
        if (step === undefined) return false;
        event.preventDefault();
        if (!interactive) return true;
        api.setTime(
            typeof step === "number"
                ? timePicker.stepTime(time, of, step, cycle)
                : timePicker.timeAtEdge(time, of, step, cycle),
        );
        return true;
    };

    const range = (of: TimeView) => {
        const { min, max } = timePicker.viewRange(of, cycle);
        return {
            "aria-valuemin": min,
            "aria-valuemax": max,
            "aria-valuenow": timePicker.viewValue(time, of, cycle),
            "aria-valuetext": spokenValue,
            "aria-disabled": disabled || undefined,
            "aria-readonly": readOnly || undefined,
        };
    };

    const following = dragging && service.context.get("dragTurn") !== null;
    const hand = timePicker.dialHand(
        time,
        view,
        cycle,
        service.context.get("handTurn"),
    );
    const handAngle = hand.turn * 2 * Math.PI;
    const handPoint = {
        x: 50 + hand.radius * Math.sin(handAngle),
        y: 50 - hand.radius * Math.cos(handAngle),
    };

    return {
        ...api,

        getRootProps() {
            return normalize({
                id: rootId,
                dir,
                role: "group",
                "aria-labelledby": headlineId,
                "data-disabled": dataAttr(disabled),
                "data-view": view,
            });
        },
        getHeadlineProps() {
            return normalize({ id: headlineId, dir });
        },
        getBodyProps() {
            return normalize({ dir });
        },
        getSeparatorProps() {
            return normalize({ dir, "aria-hidden": true });
        },
        getSelectorProps(of) {
            return normalize({
                dir,
                type: "button",
                disabled,
                "aria-label": `${translations[of]} ${timePicker.displayValue(time, of, cycle)}`,
                "aria-pressed": view === of,
                "aria-controls": dialId,
                "data-view": of,
                onClick() {
                    api.setView(of);
                },
                onKeyDown(event: KeyEventLike) {
                    if (onKey(of, event) && view !== of) api.setView(of);
                },
            });
        },
        getScrollFieldProps(of) {
            return normalize({
                dir,
                role: "spinbutton",
                tabIndex: disabled ? undefined : 0,
                "aria-label": translations[of],
                ...range(of),
                "data-view": of,
                onKeyDown(event: KeyEventLike) {
                    if (
                        event.key === "ArrowLeft" ||
                        event.key === "ArrowRight"
                    ) {
                        return;
                    }
                    onKey(of, event);
                },
                onWheel(event: { deltaY: number; preventDefault(): void }) {
                    if (!interactive || event.deltaY === 0) return;
                    event.preventDefault();
                    api.setTime(
                        timePicker.stepTime(
                            time,
                            of,
                            event.deltaY > 0 ? 1 : -1,
                            cycle,
                        ),
                    );
                },
            });
        },
        getScrollItemProps(of, item) {
            return normalize({
                dir,
                "aria-hidden": true,
                "aria-selected": item.offset === 0,
                "data-offset": item.offset,
                onClick() {
                    if (interactive && item.offset !== 0) {
                        api.setTime(
                            timePicker.stepTime(time, of, item.offset, cycle),
                        );
                    }
                },
            });
        },
        getPeriodSelectorProps() {
            return normalize({
                id: periodSelectorId,
                dir,
                role: "group",
                "aria-label": translations.period,
            });
        },
        getPeriodProps(of) {
            return normalize({
                dir,
                type: "button",
                disabled,
                "aria-pressed": api.period === of,
                "data-period": of,
                onClick() {
                    api.setPeriod(of);
                },
            });
        },
        getDialProps() {
            return normalize({
                id: dialId,
                dir,
                role: "slider",
                tabIndex: disabled ? undefined : 0,
                "aria-label": translations[view],
                ...range(view),
                "data-view": view,
                "data-dragging": dataAttr(dragging),
                style: { touchAction: "none" },
                onKeyDown(event: KeyEventLike & { key: string }) {
                    if (onKey(view, event)) return;
                    if (event.key === "Enter" && view === "hour") {
                        event.preventDefault();
                        api.setView("minute");
                    }
                },
                onPointerDown(event: {
                    button: number;
                    pointerId: number;
                    clientX: number;
                    clientY: number;
                    currentTarget: EventTarget | null;
                    preventDefault(): void;
                }) {
                    if (event.button !== 0 || !interactive) return;
                    const dial = event.currentTarget as HTMLElement | null;
                    const point = pointOnDial(
                        dial,
                        event.clientX,
                        event.clientY,
                    );
                    if (!point || !dial) return;
                    event.preventDefault();
                    dial.focus({ preventScroll: true });
                    const wasDragging = service.state.matches("dragging");
                    service.send({ type: "DIAL.POINTER_DOWN", point });
                    if (
                        wasDragging ||
                        !service.state.matches("dragging") ||
                        service.getStatus() !== MachineStatus.Started
                    ) {
                        return;
                    }

                    // Clean up any prior drag listener on this service.
                    const { parts } = service;
                    activeDragCleanups.get(parts)?.();
                    const doc = dial.ownerDocument;
                    const pointerId = event.pointerId;
                    const cleanup = () => {
                        doc.removeEventListener("pointermove", move);
                        doc.removeEventListener("pointerup", up);
                        doc.removeEventListener("pointercancel", cancel);
                        if (activeDragCleanups.get(parts) === cleanup) {
                            activeDragCleanups.delete(parts);
                        }
                        if (service.refs.get("dragCleanup") === cleanup) {
                            service.refs.set("dragCleanup", null);
                        }
                    };
                    const move = (e: PointerEvent) => {
                        if (e.pointerId !== pointerId) return;
                        const at = pointOnDial(dial, e.clientX, e.clientY);
                        if (at) {
                            service.send({
                                type: "DIAL.POINTER_MOVE",
                                point: at,
                            });
                            if (!service.state.matches("dragging")) {
                                cleanup();
                            }
                        }
                    };
                    const up = (e: PointerEvent) => {
                        if (e.pointerId !== pointerId) return;
                        cleanup();
                        service.send({
                            type: "DIAL.POINTER_UP",
                            point: pointOnDial(dial, e.clientX, e.clientY),
                        });
                    };
                    const cancel = (e: PointerEvent) => {
                        if (e.pointerId !== pointerId) return;
                        cleanup();
                        service.send({ type: "DIAL.POINTER_CANCEL" });
                    };
                    doc.addEventListener("pointermove", move);
                    doc.addEventListener("pointerup", up);
                    doc.addEventListener("pointercancel", cancel);
                    service.refs.set("dragCleanup", cleanup);
                    activeDragCleanups.set(parts, cleanup);
                },
            });
        },
        getDialTrackProps() {
            return normalize({
                dir,
                "aria-hidden": true,
                style: {
                    left: "50%",
                    bottom: "50%",
                    height: pct(hand.radius),
                    transformOrigin: "bottom",
                    transform: `rotate(${hand.turn * 360}deg)`,
                    ...(following ? { transition: "none" } : {}),
                },
            });
        },
        getDialHandleProps() {
            return normalize({
                dir,
                "aria-hidden": true,
                style: {
                    left: pct(handPoint.x),
                    top: pct(handPoint.y),
                    offsetPath: `circle(${pct(hand.radius)} at 50% 50%)`,
                    offsetDistance: pct((hand.turn - 0.25) * 100),
                    offsetRotate: "0deg",
                    offsetAnchor: "0 0",
                    ...(following ? { transition: "none" } : {}),
                },
            });
        },
        getDialCenterProps() {
            return normalize({
                dir,
                "aria-hidden": true,
                style: { left: "50%", top: "50%" },
            });
        },
        getDialLabelProps(label) {
            return normalize({
                dir,
                "aria-hidden": true,
                "aria-selected": label.selected,
                "data-inner": dataAttr(label.inner),
                style: { left: pct(label.x), top: pct(label.y) },
            });
        },
        getActionsProps() {
            return normalize({ dir });
        },
        getFieldProps(of) {
            return normalize({
                dir,
                htmlFor: inputId(of),
                "data-view": of,
            });
        },
        getInputProps(of) {
            const text = service.context.get(
                of === "hour" ? "hourText" : "minuteText",
            );
            return normalize({
                id: inputId(of),
                dir,
                type: "text",
                inputMode: "numeric",
                autoComplete: "off",
                maxLength: 2,
                disabled,
                readOnly,
                "aria-label": translations[of],
                value: text ?? timePicker.displayValue(time, of, cycle),
                "data-view": of,
                onChange(event: { currentTarget: { value: string } }) {
                    service.send({
                        type: "FIELD.TYPE",
                        view: of,
                        text: event.currentTarget.value,
                    });
                },
                onBlur() {
                    service.send({ type: "FIELD.BLUR", view: of });
                },
                onKeyDown(event: KeyEventLike) {
                    if (
                        event.key === "ArrowLeft" ||
                        event.key === "ArrowRight"
                    ) {
                        return;
                    }
                    if (event.key === "Home" || event.key === "End") return;
                    if (onKey(of, event)) {
                        service.send({ type: "FIELD.BLUR", view: of });
                    }
                },
            });
        },
        getFieldLabelProps(of) {
            return normalize({
                dir,
                "aria-hidden": true,
                "data-view": of,
            });
        },
        getHiddenInputProps() {
            return normalize({
                type: "hidden",
                name: service.prop("name"),
                form: service.prop("form"),
                disabled,
                value: timePicker.formatTime(time),
            });
        },
    };
}
