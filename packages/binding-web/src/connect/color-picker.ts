import { MachineStatus } from "@pureform/fsm-core";
import { trackFormControl } from "@pureform/machines";
import * as colorPicker from "@pureform/machines/color-picker";
import type {
    AreaProps,
    ChannelProps,
    Color,
    ColorChannel,
    SwatchProps,
    SwatchTriggerProps,
    TransparencyGridProps,
} from "@pureform/machines/color-picker";

import type { WebNormalizeProps } from "./button";

export interface ColorPickerWebApi extends colorPicker.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
    readonly getControlProps: () => Record<string, unknown>;
    readonly getContentProps: () => Record<string, unknown>;
    readonly getHiddenInputProps: () => Record<string, unknown>;
    readonly getAreaProps: (props?: AreaProps) => Record<string, unknown>;
    readonly getAreaBackgroundProps: (
        props?: AreaProps,
    ) => Record<string, unknown>;
    readonly getAreaThumbProps: (props?: AreaProps) => Record<string, unknown>;
    readonly getChannelSliderProps: (
        props: ChannelProps,
    ) => Record<string, unknown>;
    readonly getChannelSliderTrackProps: (
        props: ChannelProps,
    ) => Record<string, unknown>;
    readonly getChannelSliderThumbProps: (
        props: ChannelProps,
    ) => Record<string, unknown>;
    readonly getTransparencyGridProps: (
        props?: TransparencyGridProps,
    ) => Record<string, unknown>;
    readonly getSwatchGroupProps: () => Record<string, unknown>;
    readonly getSwatchTriggerProps: (
        props: SwatchTriggerProps,
    ) => Record<string, unknown>;
    readonly getSwatchProps: (props: SwatchProps) => Record<string, unknown>;
    readonly getEyeDropperTriggerProps: () => Record<string, unknown>;
}

interface ColorPickerDomController {
    service: colorPicker.Service;
    hiddenInputEl: HTMLInputElement | null;
    cleanupFieldset: (() => void) | null;
    cleanupDrag: (() => void) | null;
    setHiddenInputEl: (node: unknown) => void;
}

const controllers = new WeakMap<object, ColorPickerDomController>();

function getController(service: colorPicker.Service): ColorPickerDomController {
    const key = service.refs as object;
    let ctrl = controllers.get(key);
    if (ctrl) {
        ctrl.service = service;
        return ctrl;
    }
    const dispose = () => {
        ctrl!.cleanupDrag?.();
        ctrl!.cleanupDrag = null;
        ctrl!.cleanupFieldset?.();
        ctrl!.cleanupFieldset = null;
        ctrl!.hiddenInputEl = null;
    };
    ctrl = {
        service,
        hiddenInputEl: null,
        cleanupFieldset: null,
        cleanupDrag: null,
        setHiddenInputEl(node: unknown) {
            const el =
                typeof HTMLInputElement !== "undefined" &&
                node instanceof HTMLInputElement
                    ? node
                    : null;
            if (ctrl!.hiddenInputEl === el) return;
            ctrl!.cleanupFieldset?.();
            ctrl!.cleanupFieldset = null;
            if (!el) {
                ctrl!.cleanupDrag?.();
                ctrl!.cleanupDrag = null;
            }
            ctrl!.hiddenInputEl = el;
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
                });
            }
        },
    };
    service.refs.set("onDispose", dispose);
    controllers.set(key, ctrl);
    return ctrl;
}

const dataAttr = (condition: boolean | undefined): "" | undefined =>
    condition ? "" : undefined;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

const toColor = (value: string | Color): Color =>
    typeof value === "string" ? colorPicker.parse(value) : value;

interface EyeDropperLike {
    open(): Promise<{ sRGBHex: string }>;
}

export function connectColorPickerWeb(
    service: colorPicker.Service,
    normalize: WebNormalizeProps,
): ColorPickerWebApi {
    const api = colorPicker.connect(service);
    const ctrl = getController(service);
    const { parts } = colorPicker;
    const isRtl = api.dir === "rtl";
    const interactive = !api.disabled && !api.readOnly;
    const hsba = api.value.toFormat("hsba");
    const hue = hsba.getChannelValue("hue");
    const opaqueCss = hsba.withChannelValue("alpha", 1).toString("css");

    const startPointerDrag = (
        doc: Document,
        onMove: (e: PointerEvent) => void,
        onEnd: () => void,
    ) => {
        ctrl.cleanupDrag?.();
        if (service.getStatus() !== MachineStatus.Started) return;
        const handleMove = (e: PointerEvent) => {
            onMove(e);
        };
        const handleUp = () => {
            cleanup();
            onEnd();
        };
        const cleanup = () => {
            doc.removeEventListener("pointermove", handleMove);
            doc.removeEventListener("pointerup", handleUp);
            doc.removeEventListener("pointercancel", handleUp);
            ctrl.cleanupDrag = null;
        };
        doc.addEventListener("pointermove", handleMove);
        doc.addEventListener("pointerup", handleUp);
        doc.addEventListener("pointercancel", handleUp);
        ctrl.cleanupDrag = cleanup;
    };

    const formatChannelLabel = (channel: ColorChannel): string =>
        channel.charAt(0).toUpperCase() + channel.slice(1);

    return {
        ...api,

        getRootProps() {
            return normalize({
                ...parts.root.attrs,
                id: api.rootId,
                dir: api.dir,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(api.invalid),
                style: {
                    "--value": api.valueAsString,
                },
            });
        },

        getLabelProps() {
            return normalize({
                ...parts.label.attrs,
                id: api.labelId,
                dir: api.dir,
                htmlFor: api.hiddenInputId,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(api.invalid),
                "data-required": dataAttr(api.required),
            });
        },

        getControlProps() {
            return normalize({
                ...parts.control.attrs,
                id: api.controlId,
                dir: api.dir,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(api.invalid),
            });
        },

        getContentProps() {
            return normalize({
                ...parts.content.attrs,
                id: api.contentId,
                dir: api.dir,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-state": "open",
            });
        },

        getHiddenInputProps() {
            return normalize({
                id: api.hiddenInputId,
                ref: ctrl.setHiddenInputEl,
                type: "text",
                name: service.prop("name"),
                form: service.prop("form"),
                disabled: api.disabled,
                readOnly: api.readOnly,
                required: api.required,
                value: api.valueAsString,
                tabIndex: -1,
                "aria-hidden": true,
                style: {
                    border: "0",
                    clip: "rect(0 0 0 0)",
                    height: "1px",
                    margin: "-1px",
                    overflow: "hidden",
                    padding: "0",
                    position: "absolute",
                    width: "1px",
                    whiteSpace: "nowrap",
                    wordWrap: "normal",
                },
            });
        },

        getAreaProps(props: AreaProps = {}) {
            const xChannel = props.xChannel ?? "saturation";
            const yChannel = props.yChannel ?? "brightness";
            return normalize({
                ...parts.area.attrs,
                id: api.areaId,
                dir: api.dir,
                role: "group",
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                style: {
                    position: "relative",
                    touchAction: "none",
                    forcedColorAdjust: "none",
                },
                onPointerDown(event: PointerEvent) {
                    if (!interactive) return;
                    if (event.button !== 0) return;
                    const el = event.currentTarget as HTMLElement | null;
                    if (!el) return;
                    event.preventDefault();
                    const sendFromPoint = (
                        clientX: number,
                        clientY: number,
                    ) => {
                        const rect = el.getBoundingClientRect();
                        if (rect.width <= 0 || rect.height <= 0) return;
                        const rawX = clamp01(
                            (clientX - rect.left) / rect.width,
                        );
                        const x = isRtl ? 1 - rawX : rawX;
                        const y =
                            1 - clamp01((clientY - rect.top) / rect.height);
                        service.send({
                            type: "AREA.SET",
                            xChannel,
                            yChannel,
                            x,
                            y,
                            dragging: true,
                        });
                    };
                    sendFromPoint(event.clientX, event.clientY);
                    const thumb = el.ownerDocument.getElementById(
                        api.areaThumbId,
                    );
                    thumb?.focus({ preventScroll: true });
                    startPointerDrag(
                        el.ownerDocument,
                        (moveEvent) =>
                            sendFromPoint(moveEvent.clientX, moveEvent.clientY),
                        () => service.send({ type: "AREA.DRAG_END" }),
                    );
                },
            });
        },

        getAreaBackgroundProps() {
            const dir = isRtl ? "left" : "right";
            return normalize({
                ...parts.areaBackground.attrs,
                dir: api.dir,
                style: {
                    position: "relative",
                    touchAction: "none",
                    backgroundColor: `hsl(${hue}, 100%, 50%)`,
                    backgroundImage: `linear-gradient(to top, rgb(0, 0, 0), transparent), linear-gradient(to ${dir}, rgb(255, 255, 255), transparent)`,
                    forcedColorAdjust: "none",
                },
            });
        },

        getAreaThumbProps(props: AreaProps = {}) {
            const xChannel = props.xChannel ?? "saturation";
            const yChannel = props.yChannel ?? "brightness";
            const xRange = hsba.getChannelRange(xChannel);
            const yRange = hsba.getChannelRange(yChannel);
            const xVal = hsba.getChannelValue(xChannel);
            const yVal = hsba.getChannelValue(yChannel);
            const xFrac =
                (xVal - xRange.minValue) / (xRange.maxValue - xRange.minValue);
            const yFrac =
                (yVal - yRange.minValue) / (yRange.maxValue - yRange.minValue);
            const leftPct = (isRtl ? 1 - xFrac : xFrac) * 100;
            const topPct = (1 - yFrac) * 100;

            return normalize({
                ...parts.areaThumb.attrs,
                id: api.areaThumbId,
                dir: api.dir,
                role: "slider",
                tabIndex: api.disabled ? undefined : 0,
                "aria-label": `${formatChannelLabel(xChannel)} and ${formatChannelLabel(yChannel)}`,
                "aria-roledescription": "2d slider",
                "aria-valuetext": `${Math.round(xVal)}% ${xChannel}, ${Math.round(yVal)}% ${yChannel}`,
                "aria-disabled": api.disabled || undefined,
                "aria-readonly": api.readOnly || undefined,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                style: {
                    position: "absolute",
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    transform: "translate(-50%, -50%)",
                    backgroundColor: opaqueCss,
                    touchAction: "none",
                    forcedColorAdjust: "none",
                },
                onKeyDown(event: KeyboardEvent) {
                    if (!interactive) return;
                    const stepX = event.shiftKey
                        ? xRange.pageSize
                        : xRange.step;
                    const stepY = event.shiftKey
                        ? yRange.pageSize
                        : yRange.step;
                    let nextX = xVal;
                    let nextY = yVal;
                    const sign = isRtl ? -1 : 1;
                    switch (event.key) {
                        case "ArrowRight":
                            nextX =
                                Math.round(nextX / stepX) * stepX +
                                stepX * sign;
                            break;
                        case "ArrowLeft":
                            nextX =
                                Math.round(nextX / stepX) * stepX -
                                stepX * sign;
                            break;
                        case "ArrowUp":
                            nextY = Math.round(nextY / stepY) * stepY + stepY;
                            break;
                        case "ArrowDown":
                            nextY = Math.round(nextY / stepY) * stepY - stepY;
                            break;
                        default:
                            return;
                    }
                    event.preventDefault();
                    const clampedX = Math.min(
                        xRange.maxValue,
                        Math.max(xRange.minValue, nextX),
                    );
                    const clampedY = Math.min(
                        yRange.maxValue,
                        Math.max(yRange.minValue, nextY),
                    );
                    service.send({
                        type: "AREA.SET",
                        xChannel,
                        yChannel,
                        x:
                            (clampedX - xRange.minValue) /
                            (xRange.maxValue - xRange.minValue),
                        y:
                            (clampedY - yRange.minValue) /
                            (yRange.maxValue - yRange.minValue),
                    });
                },
            });
        },

        getChannelSliderProps(props: ChannelProps) {
            const { channel, orientation = "horizontal" } = props;
            const range = hsba.getChannelRange(channel);
            const thumbId = `color-picker:${service.prop("id")}:slider-thumb:${channel}`;
            return normalize({
                ...parts.channelSlider.attrs,
                dir: api.dir,
                role: "presentation",
                "data-channel": channel,
                "data-orientation": orientation,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                style: {
                    position: "relative",
                    touchAction: "none",
                    forcedColorAdjust: "none",
                },
                onPointerDown(event: PointerEvent) {
                    if (!interactive) return;
                    if (event.button !== 0) return;
                    const el = event.currentTarget as HTMLElement | null;
                    if (!el) return;
                    event.preventDefault();
                    const sendFromPoint = (
                        clientX: number,
                        clientY: number,
                    ) => {
                        const rect = el.getBoundingClientRect();
                        let frac: number;
                        if (orientation === "vertical") {
                            if (rect.height <= 0) return;
                            frac =
                                1 - clamp01((clientY - rect.top) / rect.height);
                        } else {
                            if (rect.width <= 0) return;
                            const raw = clamp01(
                                (clientX - rect.left) / rect.width,
                            );
                            frac = isRtl ? 1 - raw : raw;
                        }
                        const val =
                            range.minValue +
                            frac * (range.maxValue - range.minValue);
                        service.send({
                            type: "CHANNEL.SET",
                            channel,
                            value: val,
                            dragging: true,
                        });
                    };
                    sendFromPoint(event.clientX, event.clientY);
                    el.ownerDocument
                        .getElementById(thumbId)
                        ?.focus({ preventScroll: true });
                    startPointerDrag(
                        el.ownerDocument,
                        (moveEvent) =>
                            sendFromPoint(moveEvent.clientX, moveEvent.clientY),
                        () => service.send({ type: "CHANNEL.DRAG_END" }),
                    );
                },
            });
        },

        getChannelSliderTrackProps(props: ChannelProps) {
            const { channel, orientation = "horizontal" } = props;
            const direction =
                orientation === "vertical"
                    ? "to top"
                    : isRtl
                      ? "to left"
                      : "to right";
            let backgroundImage: string | undefined;
            if (channel === "hue") {
                backgroundImage = `linear-gradient(${direction}, rgb(255, 0, 0) 0%, rgb(255, 255, 0) 17%, rgb(0, 255, 0) 33%, rgb(0, 255, 255) 50%, rgb(0, 0, 255) 67%, rgb(255, 0, 255) 83%, rgb(255, 0, 0) 100%)`;
            } else if (channel === "alpha") {
                backgroundImage = `linear-gradient(${direction}, rgba(0, 0, 0, 0), ${opaqueCss})`;
            }
            return normalize({
                ...parts.channelSliderTrack.attrs,
                dir: api.dir,
                "data-channel": channel,
                "data-orientation": orientation,
                style: {
                    position: "relative",
                    backgroundImage,
                    forcedColorAdjust: "none",
                },
            });
        },

        getChannelSliderThumbProps(props: ChannelProps) {
            const { channel, orientation = "horizontal" } = props;
            const range = hsba.getChannelRange(channel);
            const current = hsba.getChannelValue(channel);
            const frac =
                (current - range.minValue) / (range.maxValue - range.minValue);
            const pct =
                (orientation === "vertical"
                    ? 1 - frac
                    : isRtl
                      ? 1 - frac
                      : frac) * 100;
            const thumbId = `color-picker:${service.prop("id")}:slider-thumb:${channel}`;
            const thumbBg =
                channel === "hue"
                    ? `hsl(${hue}, 100%, 50%)`
                    : api.value.toString("css");

            return normalize({
                ...parts.channelSliderThumb.attrs,
                id: thumbId,
                dir: api.dir,
                role: "slider",
                tabIndex: api.disabled ? undefined : 0,
                "aria-label": channel,
                "aria-valuemin": range.minValue,
                "aria-valuemax": range.maxValue,
                "aria-valuenow": current,
                "aria-valuetext":
                    channel === "hue"
                        ? `${Math.round(current)}°`
                        : channel === "alpha"
                          ? `${Math.round(current * 100)}%`
                          : `${Math.round(current)}`,
                "aria-orientation": orientation,
                "aria-disabled": api.disabled || undefined,
                "aria-readonly": api.readOnly || undefined,
                "data-channel": channel,
                "data-orientation": orientation,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                style: {
                    position: "absolute",
                    ...(orientation === "vertical"
                        ? { top: `${pct}%`, left: "50%" }
                        : { left: `${pct}%`, top: "50%" }),
                    transform: "translate(-50%, -50%)",
                    backgroundColor: thumbBg,
                    touchAction: "none",
                    forcedColorAdjust: "none",
                },
                onKeyDown(event: KeyboardEvent) {
                    if (!interactive) return;
                    const step = event.shiftKey ? range.pageSize : range.step;
                    const sign = orientation === "horizontal" && isRtl ? -1 : 1;
                    let next = current;
                    switch (event.key) {
                        case "ArrowRight":
                            next += step * sign;
                            break;
                        case "ArrowLeft":
                            next -= step * sign;
                            break;
                        case "ArrowUp":
                            next += step;
                            break;
                        case "ArrowDown":
                            next -= step;
                            break;
                        case "PageUp":
                            next += range.pageSize;
                            break;
                        case "PageDown":
                            next -= range.pageSize;
                            break;
                        case "Home":
                            next = range.minValue;
                            break;
                        case "End":
                            next = range.maxValue;
                            break;
                        default:
                            return;
                    }
                    event.preventDefault();
                    service.send({
                        type: "CHANNEL.SET",
                        channel,
                        value: Math.min(
                            range.maxValue,
                            Math.max(range.minValue, next),
                        ),
                    });
                },
            });
        },

        getTransparencyGridProps(props: TransparencyGridProps = {}) {
            const size = props.size ?? "12px";
            return normalize({
                ...parts.transparencyGrid.attrs,
                style: {
                    "--size": size,
                    width: "100%",
                    height: "100%",
                    position: "absolute",
                    backgroundColor: "#fff",
                    backgroundImage:
                        "conic-gradient(#eeeff1 0 25%, transparent 0 50%, #eeeff1 0 75%, transparent 0)",
                    backgroundSize: `${size} ${size}`,
                    pointerEvents: "none",
                },
            });
        },

        getSwatchGroupProps() {
            return normalize({
                ...parts.swatchGroup.attrs,
                dir: api.dir,
                role: "group",
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
            });
        },

        getSwatchTriggerProps(props: SwatchTriggerProps) {
            const state = api.getSwatchTriggerState(props);
            return normalize({
                ...parts.swatchTrigger.attrs,
                type: "button",
                dir: api.dir,
                disabled: state.disabled,
                "data-disabled": dataAttr(state.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-value": state.valueAsString,
                "data-state": state.checked ? "checked" : "unchecked",
                "aria-label": `select ${state.valueAsString} as the color`,
                onClick() {
                    if (state.disabled) return;
                    service.send({
                        type: "VALUE.SET",
                        value: state.value,
                        settle: true,
                    });
                },
            });
        },

        getSwatchProps(props: SwatchProps) {
            const swatchColor = toColor(props.value);
            const respectAlpha = props.respectAlpha ?? true;
            const bg = respectAlpha
                ? swatchColor.toString("css")
                : swatchColor.withChannelValue("alpha", 1).toString("css");
            return normalize({
                ...parts.swatch.attrs,
                dir: api.dir,
                "data-state": api.value.isEqual(swatchColor)
                    ? "checked"
                    : "unchecked",
                "data-value": swatchColor.toString("css"),
                style: {
                    position: "relative",
                    backgroundColor: bg,
                    forcedColorAdjust: "none",
                },
            });
        },

        getEyeDropperTriggerProps() {
            const disabled = !interactive;
            return normalize({
                ...parts.eyeDropperTrigger.attrs,
                type: "button",
                dir: api.dir,
                disabled,
                "data-disabled": dataAttr(disabled),
                "aria-label": "Pick a color from the screen",
                onClick() {
                    if (disabled) return;
                    const win = globalThis as unknown as {
                        EyeDropper?: new () => EyeDropperLike;
                    };
                    if (typeof win.EyeDropper !== "function") return;
                    const picker = new win.EyeDropper();
                    picker
                        .open()
                        .then(({ sRGBHex }) => {
                            service.send({
                                type: "VALUE.SET",
                                value: sRGBHex,
                                settle: true,
                            });
                        })
                        .catch(() => {
                            // User cancelled eye dropper selection.
                        });
                },
            });
        },
    };
}
