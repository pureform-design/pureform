// Web DOM connector for the pure @pureform/machines/slider state machine.

import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import { dataAttr } from "@pureform/fsm-web";
import * as slider from "@pureform/machines/slider";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

interface SliderSurface {
    hovered: boolean;
    hoverSource: MutableInteractionSource | undefined;
    stopDrag: ((cancel: boolean, notifyFsm?: boolean) => void) | undefined;
    disabledScheduled: boolean;
}

const surfacesByService = new WeakMap<object, SliderSurface>();

function getSurface(service: object): SliderSurface {
    const owner = (service as { readonly refs?: object }).refs ?? service;
    let surface = surfacesByService.get(owner);
    if (!surface) {
        surface = {
            hovered: false,
            hoverSource: undefined,
            stopDrag: undefined,
            disabledScheduled: false,
        };
        surfacesByService.set(owner, surface);
    }
    return surface;
}

/** Cancels any active pointer drag and clears hover state for a slider service. Call on unmount. */
export function endSliderInteractions(service: object): void {
    const owner = (service as { readonly refs?: object }).refs ?? service;
    const surface = surfacesByService.get(owner);
    if (!surface) return;
    surface.stopDrag?.(true);
    if (surface.hovered) {
        const hoverSource = surface.hoverSource;
        surface.hovered = false;
        surface.hoverSource = undefined;
        hoverSource?.emit({ type: "hoverExit" });
    }
}

export interface SliderWebApi extends slider.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
    readonly getValueTextProps: () => Record<string, unknown>;
    readonly getControlProps: () => Record<string, unknown>;
    readonly getTrackProps: () => Record<string, unknown>;
    readonly getRangeProps: () => Record<string, unknown>;
    readonly getStartTrackProps: () => Record<string, unknown>;
    readonly getActiveTrackProps: () => Record<string, unknown>;
    readonly getInsetIconProps: () => Record<string, unknown>;
    readonly getHandleProps: (index: number) => Record<string, unknown>;
    readonly getStateLayerProps: (index: number) => Record<string, unknown>;
    readonly getInputProps: (index: number) => Record<string, unknown>;
    readonly getValueIndicatorProps: (index: number) => Record<string, unknown>;
    readonly getMarkerGroupProps: () => Record<string, unknown>;
    readonly getMarkerProps: (
        props: slider.MarkerProps,
    ) => Record<string, unknown>;
}

const isOwnFocusEvent = (event: FocusEvent): boolean =>
    event.target === event.currentTarget;

/** Connects a running slider FSM service to Web DOM attribute/event props. */
let lastSliderPressId = 0;

export function connectSliderWeb(
    service: slider.Service,
    normalize: WebNormalizeProps = identityNormalize,
): SliderWebApi {
    const api = slider.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const dir = service.prop("dir");
    const orientation = service.prop("orientation");
    const horizontal = orientation !== "vertical";
    const rtl = dir === "rtl";
    const disabled = api.disabled;
    const interactive = api.interactive;
    const readOnly = service.prop("readOnly");
    const invalid = service.prop("invalid");
    const largeStep = service.prop("largeStep");
    const source = service.prop("interactionSource");
    const surface = getSurface(service);

    if (
        disabled &&
        !surface.disabledScheduled &&
        (surface.hovered || surface.stopDrag !== undefined)
    ) {
        surface.disabledScheduled = true;
        queueMicrotask(() => {
            surface.disabledScheduled = false;
            surface.stopDrag?.(true);
            if (surface.hovered) {
                const hoverSource = surface.hoverSource;
                surface.hovered = false;
                surface.hoverSource = undefined;
                hoverSource?.emit({ type: "hoverExit" });
            }
        });
    }

    const rootId = ids?.root ?? `slider:${id}`;
    const labelId = ids?.label ?? `slider:${id}:label`;
    const valueTextId = ids?.valueText ?? `slider:${id}:value-text`;
    const controlId = ids?.control ?? `slider:${id}:control`;
    const trackId = ids?.track ?? `slider:${id}:track`;
    const rangeId = ids?.range ?? `slider:${id}:range`;
    const markerGroupId = ids?.markerGroup ?? `slider:${id}:marker-group`;
    const thumbId = (index: number) =>
        ids?.thumb?.(index) ?? `slider:${id}:thumb:${index}`;
    const inputId = (index: number) =>
        ids?.hiddenInput?.(index) ?? `slider:${id}:input:${index}`;
    const markerId = (value: number) =>
        ids?.marker?.(value) ?? `slider:${id}:marker:${value}`;
    const indicatorId = (index: number) =>
        ids?.draggingIndicator?.(index) ?? `slider:${id}:indicator:${index}`;
    const ariaLabels = service.prop("aria-label");
    const ariaLabelledBys = service.prop("aria-labelledby");
    const thumbAlignment = service.prop("thumbAlignment");
    const thumbSize = service.prop("thumbSize");

    const commonState = {
        "data-disabled": dataAttr(disabled),
        "data-readonly": dataAttr(readOnly),
        "data-invalid": dataAttr(invalid),
        "data-orientation": orientation,
        "data-focus": dataAttr(api.focused),
        "data-dragging": dataAttr(api.dragging),
    };

    const valueFromPointer = (
        event: PointerEvent,
        rootEl: Element | null,
    ): number | undefined => {
        if (!rootEl) return undefined;
        const rect = rootEl.getBoundingClientRect();
        const rawLength = horizontal ? rect.width : rect.height;
        if (!(rawLength > 0)) return undefined;
        const thumbInset =
            thumbAlignment === "contain" && thumbSize
                ? (horizontal ? thumbSize.width : thumbSize.height) / 2
                : 0;
        const effectiveLength = rawLength - thumbInset * 2;
        const length = effectiveLength > 0 ? effectiveLength : rawLength;
        const offset = effectiveLength > 0 ? thumbInset : 0;
        const rawFraction = horizontal
            ? rtl
                ? (rect.right - offset - event.clientX) / length
                : (event.clientX - (rect.left + offset)) / length
            : (rect.bottom - offset - event.clientY) / length;
        const clamped = Math.min(1, Math.max(0, rawFraction));
        return api.getPercentValue(clamped * 100);
    };

    const startPointerDrag = (
        event: PointerEvent,
        target: Element,
        thumbIndex?: number,
    ) => {
        if (!interactive || event.button !== 0) return;
        event.preventDefault();
        surface.stopDrag?.(true, true);
        const doc = target.ownerDocument;
        const win = doc.defaultView;
        const rootEl =
            doc.getElementById(rootId) ?? target.closest('[data-part="root"]');
        const pointerValue = valueFromPointer(event, rootEl);
        api.startDrag(pointerValue, thumbIndex);

        const activeIndex = service.context.get("focusedIndex");
        if (activeIndex >= 0) {
            doc.getElementById(thumbId(activeIndex))?.focus({
                preventScroll: true,
            });
        }

        const pressId = ++lastSliderPressId;
        const pointer =
            event.pointerType === "mouse" ||
            event.pointerType === "pen" ||
            event.pointerType === "touch"
                ? event.pointerType
                : "virtual";
        source?.emit({
            type: "press",
            id: pressId,
            origin: "center",
            pointer,
        });
        source?.emit({ type: "dragStart" });

        const onMove = (moveEvent: PointerEvent) => {
            const nextValue = valueFromPointer(moveEvent, rootEl);
            if (nextValue !== undefined) {
                api.moveDrag(nextValue);
            }
        };
        const finish = (cancel: boolean, notifyFsm = false) => {
            win?.removeEventListener("pointermove", onMove, true);
            win?.removeEventListener("pointerup", onStop, true);
            win?.removeEventListener("pointercancel", onStop, true);
            if (surface.stopDrag === finish) surface.stopDrag = undefined;
            if (notifyFsm) {
                if (cancel) {
                    service.send({ type: "POINTER.CANCEL" });
                } else {
                    api.endDrag();
                }
            }
            source?.emit({ type: "dragStop" });
            source?.emit(
                cancel
                    ? { type: "cancel", id: pressId }
                    : { type: "release", id: pressId },
            );
        };
        const onStop = (stopEvent: PointerEvent) => {
            finish(stopEvent.type === "pointercancel", true);
        };
        surface.stopDrag = finish;
        win?.addEventListener("pointermove", onMove, true);
        win?.addEventListener("pointerup", onStop, true);
        win?.addEventListener("pointercancel", onStop, true);
    };

    return {
        ...api,

        getRootProps() {
            return normalize({
                id: rootId,
                dir,
                ...slider.parts.root.attrs,
                ...commonState,
                style: {
                    touchAction: "none",
                    userSelect: "none",
                    WebkitUserSelect: "none",
                },
                onPointerDown(event: PointerEvent) {
                    if (
                        (event.target as Element | null)?.closest(
                            '[data-part="handle"]',
                        )
                    ) {
                        return;
                    }
                    startPointerDrag(event, event.currentTarget as Element);
                },
                onPointerMove(event: PointerEvent) {
                    if (disabled || event.pointerType !== "mouse") return;
                    if (surface.hovered) return;
                    surface.hovered = true;
                    surface.hoverSource = source;
                    source?.emit({ type: "hoverEnter" });
                },
                onPointerLeave() {
                    if (!surface.hovered) return;
                    const hoverSource = surface.hoverSource;
                    surface.hovered = false;
                    surface.hoverSource = undefined;
                    hoverSource?.emit({ type: "hoverExit" });
                },
            });
        },

        getLabelProps() {
            return normalize({
                id: labelId,
                dir,
                ...slider.parts.label.attrs,
                ...commonState,
                onClick(event: MouseEvent) {
                    if (disabled) return;
                    const doc = (event.currentTarget as Element | null)
                        ?.ownerDocument;
                    doc?.getElementById(thumbId(0))?.focus({
                        preventScroll: true,
                    });
                },
            });
        },

        getValueTextProps() {
            return normalize({
                id: valueTextId,
                dir,
                "aria-live": "polite",
                ...slider.parts.valueText.attrs,
                ...commonState,
            });
        },

        getControlProps() {
            return normalize({
                id: controlId,
                dir,
                ...slider.parts.control.attrs,
                ...commonState,
                style: {
                    touchAction: "none",
                    userSelect: "none",
                    WebkitUserSelect: "none",
                },
                onPointerDown(event: PointerEvent) {
                    if (
                        (event.target as Element | null)?.closest(
                            '[data-part="handle"], [data-part="thumb"]',
                        )
                    ) {
                        return;
                    }
                    startPointerDrag(event, event.currentTarget as Element);
                },
            });
        },

        getTrackProps() {
            return normalize({
                id: trackId,
                dir,
                ...slider.parts.track.attrs,
                ...commonState,
            });
        },

        getRangeProps() {
            return normalize({
                id: rangeId,
                dir,
                ...slider.parts.range.attrs,
                ...commonState,
            });
        },

        getStartTrackProps() {
            return normalize({
                ...slider.parts.startTrack.attrs,
                "data-disabled": dataAttr(disabled),
                "data-orientation": orientation,
            });
        },

        getActiveTrackProps() {
            return normalize({
                dir,
                ...slider.parts.activeTrack.attrs,
                ...commonState,
            });
        },

        getInsetIconProps() {
            return normalize({
                ...slider.parts.insetIcon.attrs,
                "data-disabled": dataAttr(disabled),
                "aria-hidden": "true",
                "data-orientation": orientation,
            });
        },

        getHandleProps(index: number) {
            const val = api.getThumbValue(index);
            const valueText = service.prop("getAriaValueText")?.({
                value: val,
                index,
            });
            return normalize({
                id: thumbId(index),
                role: "slider",
                tabIndex: disabled ? undefined : 0,
                ...slider.parts.handle.attrs,
                "data-index": index,
                "data-orientation": orientation,
                "data-disabled": dataAttr(disabled),
                "data-focus": dataAttr(
                    api.focused && api.focusedIndex === index,
                ),
                "data-dragging": dataAttr(
                    api.dragging && api.focusedIndex === index,
                ),
                "aria-valuemin": api.getThumbMin(index),
                "aria-valuemax": api.getThumbMax(index),
                "aria-valuenow": val,
                "aria-valuetext": valueText,
                "aria-label": ariaLabels?.[index],
                "aria-labelledby": ariaLabelledBys?.[index],
                "aria-orientation": orientation,
                "aria-disabled": disabled || undefined,
                "aria-readonly": readOnly || undefined,
                "aria-invalid": invalid ? "true" : undefined,
                onPointerDown(event: PointerEvent) {
                    event.stopPropagation();
                    startPointerDrag(
                        event,
                        event.currentTarget as Element,
                        index,
                    );
                },
                onFocus(event: FocusEvent) {
                    if (!isOwnFocusEvent(event) || disabled) return;
                    api.focus(index);
                    let visible = false;
                    try {
                        visible =
                            (event.currentTarget as Element | null)?.matches(
                                ":focus-visible",
                            ) ?? false;
                    } catch {
                        visible = false;
                    }
                    source?.emit({ type: "focus", visible });
                },
                onBlur(event: FocusEvent) {
                    if (!isOwnFocusEvent(event)) return;
                    if (service.context.get("focusedIndex") !== index) return;
                    api.blur();
                    source?.emit({ type: "blur" });
                },
                onKeyDown(event: KeyboardEvent) {
                    if (!interactive) return;
                    const step = event.shiftKey ? largeStep : undefined;
                    const forward =
                        rtl && horizontal ? "decrement" : "increment";
                    const backward =
                        rtl && horizontal ? "increment" : "decrement";
                    switch (event.key) {
                        case "ArrowRight":
                            event.preventDefault();
                            api[forward](index, step);
                            break;
                        case "ArrowLeft":
                            event.preventDefault();
                            api[backward](index, step);
                            break;
                        case "ArrowUp":
                            event.preventDefault();
                            api.increment(index, step);
                            break;
                        case "ArrowDown":
                            event.preventDefault();
                            api.decrement(index, step);
                            break;
                        case "PageUp":
                            event.preventDefault();
                            api.increment(index, largeStep);
                            break;
                        case "PageDown":
                            event.preventDefault();
                            api.decrement(index, largeStep);
                            break;
                        case "Home":
                            event.preventDefault();
                            service.send({ type: "HOME", index });
                            break;
                        case "End":
                            event.preventDefault();
                            service.send({ type: "END", index });
                            break;
                    }
                },
            });
        },

        getStateLayerProps(index: number) {
            return normalize({
                ...slider.parts.stateLayer.attrs,
                "data-disabled": dataAttr(disabled),
                "data-index": index,
                "data-orientation": orientation,
            });
        },

        getInputProps(index: number) {
            const name = service.prop("name");
            const inputName = name && api.value.length > 1 ? `${name}[]` : name;
            return normalize({
                id: inputId(index),
                type: "hidden",
                name: inputName,
                form: service.prop("form"),
                value: String(api.getThumbValue(index)),
                disabled,
                ...slider.parts.input.attrs,
            });
        },

        getValueIndicatorProps(index: number) {
            const open =
                !disabled &&
                index === api.focusedIndex &&
                (api.dragging || service.state.matches("focus"));
            return normalize({
                id: indicatorId(index),
                ...slider.parts.valueIndicator.attrs,
                "data-index": index,
                "data-orientation": orientation,
                "data-state": open ? "open" : "closed",
                hidden: !open,
            });
        },

        getMarkerGroupProps() {
            return normalize({
                id: markerGroupId,
                role: "presentation",
                "aria-hidden": true,
                ...slider.parts.markerGroup.attrs,
                "data-orientation": orientation,
                "data-disabled": dataAttr(disabled),
            });
        },

        getMarkerProps({ value }: slider.MarkerProps) {
            const first = api.value[0] ?? 0;
            const last = api.value.at(-1) ?? first;
            const state =
                api.value.length > 1
                    ? value < first
                        ? "under-value"
                        : value > last
                          ? "over-value"
                          : "at-value"
                    : value < first
                      ? "under-value"
                      : value > first
                        ? "over-value"
                        : "at-value";
            return normalize({
                id: markerId(value),
                ...slider.parts.marker.attrs,
                "data-value": value,
                "data-state": state,
                "data-disabled": dataAttr(disabled),
            });
        },
    };
}
