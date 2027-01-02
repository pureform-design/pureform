import { MachineStatus } from "@pureform/fsm-core";
import { trackFormControl } from "@pureform/fsm-web";
import * as colorPicker from "@pureform/machines/color-picker";
import type {
    AreaProps,
    ChannelInputProps,
    ChannelProps,
    Color,
    ColorChannel,
    ColorFormat,
    ExtendedColorChannel,
    PositioningOptions,
    SwatchProps,
    SwatchTriggerProps,
    TransparencyGridProps,
} from "@pureform/machines/color-picker";

import type { WebNormalizeProps } from "./button";
import type { OverlayPlacement } from "./overlay-dom";
import {
    manageOverlayFocus,
    registerOverlayLayer,
    trackFloatingPosition,
} from "./overlay-dom";

const COLOR_FORMATS: readonly ColorFormat[] = ["rgba", "hsla", "hsba"];

export interface ColorPickerWebApi extends colorPicker.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
    readonly getControlProps: () => Record<string, unknown>;
    readonly getTriggerProps: () => Record<string, unknown>;
    readonly getPositionerProps: () => Record<string, unknown>;
    readonly getContentProps: () => Record<string, unknown>;
    readonly getValueTextProps: () => Record<string, unknown>;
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
    readonly getChannelSliderLabelProps: (
        props: ChannelProps,
    ) => Record<string, unknown>;
    readonly getChannelSliderValueTextProps: (
        props: ChannelProps,
    ) => Record<string, unknown>;
    readonly getChannelInputProps: (
        props: ChannelInputProps,
    ) => Record<string, unknown>;
    readonly getFormatSelectProps: () => Record<string, unknown>;
    readonly getFormatTriggerProps: () => Record<string, unknown>;
    readonly getTransparencyGridProps: (
        props?: TransparencyGridProps,
    ) => Record<string, unknown>;
    readonly getSwatchGroupProps: () => Record<string, unknown>;
    readonly getSwatchTriggerProps: (
        props: SwatchTriggerProps,
    ) => Record<string, unknown>;
    readonly getSwatchIndicatorProps: (
        props: SwatchProps,
    ) => Record<string, unknown>;
    readonly getSwatchProps: (props: SwatchProps) => Record<string, unknown>;
    readonly getEyeDropperTriggerProps: () => Record<string, unknown>;
}

interface ColorPickerDomController {
    service: colorPicker.Service;
    hiddenInputEl: HTMLInputElement | null;
    triggerEl: HTMLElement | null;
    positionerEl: HTMLElement | null;
    contentEl: HTMLElement | null;
    cleanupFieldset: (() => void) | null;
    cleanupDrag: (() => void) | null;
    activeCleanup: (() => void) | null;
    positionCleanup: (() => void) | null;
    connectRetryScheduled: boolean;
    channelInputs: Map<ExtendedColorChannel, HTMLInputElement>;
    dirtyChannels: Set<ExtendedColorChannel>;
    setHiddenInputEl: (node: unknown) => void;
    setTriggerEl: (node: unknown) => void;
    setPositionerEl: (node: unknown) => void;
    setContentEl: (node: unknown) => void;
    sync: () => void;
    reposition: (overrides?: Partial<PositioningOptions>) => void;
}

const controllers = new WeakMap<object, ColorPickerDomController>();

function asHtmlElement(node: unknown): HTMLElement | null {
    return typeof HTMLElement !== "undefined" && node instanceof HTMLElement
        ? node
        : null;
}

function getController(service: colorPicker.Service): ColorPickerDomController {
    const key = service.refs as object;
    let ctrl = controllers.get(key);
    if (ctrl) {
        ctrl.service = service;
        return ctrl;
    }

    const positioningKeyFor = (
        svc: colorPicker.Service,
        overrides?: Partial<PositioningOptions>,
    ): string => {
        const pos = {
            ...svc.prop("positioning"),
            ...overrides,
        };
        return JSON.stringify([
            pos.placement ?? "bottom-start",
            svc.prop("dir") ?? "ltr",
            pos.strategy,
            pos.gutter,
            pos.offset,
            pos.flip,
            pos.shift,
            pos.sameWidth,
            pos.fitViewport,
            pos.overflowPadding,
        ]);
    };

    let lastPositioningKey: string | null = null;
    let positioningOverrides: Partial<PositioningOptions> | undefined;
    let closingByFocusOutside = false;

    const startPositioning = (overrides?: Partial<PositioningOptions>) => {
        const svc = ctrl!.service;
        ctrl!.positionCleanup?.();
        ctrl!.positionCleanup = null;
        lastPositioningKey = null;
        if (svc.prop("inline") || !svc.state.hasTag("open")) return;
        const effective = overrides ?? positioningOverrides;
        const pos = {
            ...svc.prop("positioning"),
            ...effective,
        };
        lastPositioningKey = positioningKeyFor(svc, effective);
        ctrl!.positionCleanup = trackFloatingPosition(
            {
                getAnchor: () => ctrl!.triggerEl,
                getPositioner: () => ctrl!.positionerEl,
                getContent: () => ctrl!.contentEl,
                onPlacementChange(placement: OverlayPlacement) {
                    ctrl!.service.send({
                        type: "POSITIONING.SET",
                        placement,
                    });
                },
            },
            {
                placement: pos.placement ?? "bottom-start",
                dir: svc.prop("dir") ?? "ltr",
                strategy: pos.strategy,
                gutter: pos.gutter,
                offset: pos.offset,
                flip: pos.flip,
                shift: pos.shift,
                sameWidth: pos.sameWidth,
                fitViewport: pos.fitViewport,
                overflowPadding: pos.overflowPadding,
            },
        );
    };

    const dispose = () => {
        ctrl!.cleanupDrag?.();
        ctrl!.cleanupDrag = null;
        ctrl!.cleanupFieldset?.();
        ctrl!.cleanupFieldset = null;
        ctrl!.positionCleanup?.();
        ctrl!.positionCleanup = null;
        ctrl!.activeCleanup?.();
        ctrl!.activeCleanup = null;
        ctrl!.hiddenInputEl = null;
        ctrl!.triggerEl = null;
        ctrl!.positionerEl = null;
        ctrl!.contentEl = null;
        ctrl!.channelInputs.clear();
        ctrl!.dirtyChannels.clear();
    };

    ctrl = {
        service,
        hiddenInputEl: null,
        triggerEl: null,
        positionerEl: null,
        contentEl: null,
        cleanupFieldset: null,
        cleanupDrag: null,
        activeCleanup: null,
        positionCleanup: null,
        connectRetryScheduled: false,
        channelInputs: new Map(),
        dirtyChannels: new Set(),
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
        setTriggerEl(node: unknown) {
            const el = asHtmlElement(node);
            if (ctrl!.triggerEl === el) return;
            ctrl!.triggerEl = el;
            ctrl!.sync();
        },
        setPositionerEl(node: unknown) {
            const el = asHtmlElement(node);
            if (ctrl!.positionerEl === el) return;
            ctrl!.positionerEl = el;
            ctrl!.sync();
        },
        setContentEl(node: unknown) {
            const el = asHtmlElement(node);
            if (ctrl!.contentEl === el) return;
            ctrl!.contentEl = el;
            ctrl!.sync();
        },
        reposition(overrides) {
            positioningOverrides = overrides;
            startPositioning(overrides);
        },
        sync() {
            const svc = ctrl!.service;
            const inline = Boolean(svc.prop("inline"));
            const isOpen = svc.state.hasTag("open");
            const content = ctrl!.contentEl;

            if (inline || !isOpen || !content) {
                if (!inline && !isOpen) {
                    ctrl!.cleanupDrag?.();
                    ctrl!.cleanupDrag = null;
                    positioningOverrides = undefined;
                }
                ctrl!.positionCleanup?.();
                ctrl!.positionCleanup = null;
                ctrl!.activeCleanup?.();
                ctrl!.activeCleanup = null;
                return;
            }

            if (!content.isConnected) {
                ctrl!.positionCleanup?.();
                ctrl!.positionCleanup = null;
                ctrl!.activeCleanup?.();
                ctrl!.activeCleanup = null;
                if (!ctrl!.connectRetryScheduled) {
                    ctrl!.connectRetryScheduled = true;
                    queueMicrotask(() => {
                        ctrl!.connectRetryScheduled = false;
                        if (ctrl!.contentEl?.isConnected) {
                            ctrl!.sync();
                        }
                    });
                }
                return;
            }

            if (ctrl!.positionerEl) {
                const nextKey = positioningKeyFor(svc, positioningOverrides);
                if (!ctrl!.positionCleanup || nextKey !== lastPositioningKey) {
                    startPositioning(positioningOverrides);
                }
            }

            if (ctrl!.activeCleanup) return;

            const doc = content.ownerDocument;
            const cleanups: (() => void)[] = [];

            cleanups.push(
                registerOverlayLayer(doc, {
                    getContent: () => ctrl!.contentEl,
                    getExcludeElements: () => [ctrl!.triggerEl],
                    getPersistentElements: () =>
                        ctrl!.service.prop("persistentElements"),
                    closeOnEscape: () =>
                        ctrl!.service.prop("closeOnEscape") ?? true,
                    closeOnInteractOutside: () =>
                        ctrl!.service.prop("closeOnInteractOutside") ?? true,
                    get onEscapeKeyDown() {
                        return ctrl!.service.prop("onEscapeKeyDown");
                    },
                    onPointerDownOutside: (event) =>
                        ctrl!.service.prop("onPointerDownOutside")?.(event),
                    onFocusOutside: (event) =>
                        ctrl!.service.prop("onFocusOutside")?.(event),
                    onInteractOutside: (event) =>
                        ctrl!.service.prop("onInteractOutside")?.(event),
                    onRequestDismiss: (event) =>
                        ctrl!.service.prop("onRequestDismiss")?.(event),
                    onDismiss: (reason) => {
                        closingByFocusOutside = reason === "focus-outside";
                        ctrl!.service.send({ type: "CLOSE" });
                        ctrl!.sync();
                        closingByFocusOutside = false;
                    },
                }),
            );

            cleanups.push(
                manageOverlayFocus(content, {
                    trap: false,
                    autoFocus: svc.prop("openAutoFocus") ?? true,
                    initialFocusEl: svc.prop("initialFocusEl"),
                    shouldRestoreFocus: () => !closingByFocusOutside,
                    fallbackRestoreEl: () => ctrl!.triggerEl,
                }),
            );

            ctrl!.activeCleanup = () => {
                for (let i = cleanups.length - 1; i >= 0; i--) {
                    cleanups[i]!();
                }
            };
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

function formatChannelInputValue(
    api: colorPicker.Api,
    channel: ExtendedColorChannel,
): string {
    if (channel === "hex") {
        return api.value.toString("hex");
    }
    if (channel === "css") {
        return api.value.toString("css");
    }
    const raw = api.getChannelValue(channel);
    if (channel === "alpha") {
        return String(Math.round(raw * 100) / 100);
    }
    return String(Math.round(raw));
}

const STRICT_HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const STRICT_NUM_TOKEN = String.raw`[+-]?(?:\d+(?:\.\d+)?|\.\d+)`;
const STRICT_FUNC_COMMA_COLOR_RE = new RegExp(
    `^(?:rgba?|hsla?|hsba?)\\(\\s*${STRICT_NUM_TOKEN}(?:deg|rad|grad|turn|%)?(?:\\s*,\\s*${STRICT_NUM_TOKEN}%?){2}(?:\\s*,\\s*${STRICT_NUM_TOKEN}%?)?\\s*\\)$`,
    "i",
);
const STRICT_FUNC_SPACE_COLOR_RE = new RegExp(
    `^(?:rgba?|hsla?|hsba?)\\(\\s*${STRICT_NUM_TOKEN}(?:deg|rad|grad|turn|%)?\\s+${STRICT_NUM_TOKEN}%?\\s+${STRICT_NUM_TOKEN}%?(?:\\s*/\\s*${STRICT_NUM_TOKEN}%?)?\\s*\\)$`,
    "i",
);
const STRICT_CHANNEL_NUM_RE = new RegExp(`^${STRICT_NUM_TOKEN}[°%]?$`);

const STRICT_NAMED_COLOR_RE = /^[a-z]+$/i;

function isStrictCssColorSyntax(raw: string): boolean {
    return (
        STRICT_HEX_RE.test(raw) ||
        STRICT_NAMED_COLOR_RE.test(raw) ||
        STRICT_FUNC_COMMA_COLOR_RE.test(raw) ||
        STRICT_FUNC_SPACE_COLOR_RE.test(raw)
    );
}

function parseChannelNumericInput(
    channel: ColorChannel,
    raw: string,
): number | null {
    const trimmed = raw.trim();
    if (!trimmed || !STRICT_CHANNEL_NUM_RE.test(trimmed)) return null;
    if (channel === "alpha" && trimmed.endsWith("%")) {
        const pct = Number.parseFloat(trimmed.slice(0, -1));
        return Number.isFinite(pct) ? pct / 100 : null;
    }
    const cleaned = trimmed.replace(/[°%]$/, "");
    const parsed = Number.parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
}

export function connectColorPickerWeb(
    service: colorPicker.Service,
    normalize: WebNormalizeProps = (props) => props,
): ColorPickerWebApi {
    const api = colorPicker.connect(service);
    const ctrl = getController(service);
    ctrl.sync();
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

    const commitChannelInput = (
        channel: ExtendedColorChannel,
        raw: string,
        settle: boolean,
    ): boolean => {
        if (!interactive) return false;
        const trimmed = raw.trim();
        if (!trimmed) return false;
        if (channel === "hex") {
            const normalized = trimmed.startsWith("#")
                ? trimmed
                : `#${trimmed}`;
            if (!STRICT_HEX_RE.test(normalized)) return false;
            try {
                const parsed = colorPicker.parse(normalized);
                service.send({
                    type: "VALUE.SET",
                    value: parsed,
                    settle,
                });
                return true;
            } catch {
                return false;
            }
        }
        if (channel === "css") {
            if (!isStrictCssColorSyntax(trimmed)) return false;
            try {
                const parsed = colorPicker.parse(trimmed);
                const rgba = parsed.toFormat("rgba");
                if (
                    !Number.isFinite(rgba.getChannelValue("red")) ||
                    !Number.isFinite(rgba.getChannelValue("green")) ||
                    !Number.isFinite(rgba.getChannelValue("blue")) ||
                    !Number.isFinite(rgba.getChannelValue("alpha"))
                ) {
                    return false;
                }
                service.send({
                    type: "VALUE.SET",
                    value: parsed,
                    settle,
                });
                return true;
            } catch {
                return false;
            }
        }
        const parsed = parseChannelNumericInput(channel, trimmed);
        if (parsed === null) return false;
        service.send({
            type: "CHANNEL.SET",
            channel,
            value: parsed,
            settle,
        });
        return true;
    };

    return {
        ...api,

        setOpen(nextOpen: boolean) {
            api.setOpen(nextOpen);
            ctrl.sync();
        },

        reposition(options?: Partial<PositioningOptions>) {
            ctrl.reposition(options);
        },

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

        getTriggerProps() {
            return normalize({
                ...parts.trigger.attrs,
                id: api.triggerId,
                type: "button",
                dir: api.dir,
                disabled: api.disabled,
                "aria-haspopup": "dialog",
                "aria-expanded": api.open ? "true" : "false",
                "aria-controls": api.contentId,
                "aria-disabled": api.disabled || undefined,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(api.invalid),
                "data-state": api.open ? "open" : "closed",
                "data-placement": api.currentPlacement,
                ref: ctrl.setTriggerEl,
                onClick() {
                    if (api.disabled) return;
                    service.send({ type: "TOGGLE" });
                    ctrl.sync();
                },
            });
        },

        getPositionerProps() {
            const strategy =
                service.prop("positioning")?.strategy ?? "absolute";
            return normalize({
                ...parts.positioner.attrs,
                id: api.positionerId,
                dir: api.dir,
                hidden: !api.inline && !api.open,
                "data-state": api.open ? "open" : "closed",
                "data-placement": api.currentPlacement,
                style: api.inline
                    ? undefined
                    : {
                          position: strategy,
                      },
                ref: ctrl.setPositionerEl,
            });
        },

        getContentProps() {
            return normalize({
                ...parts.content.attrs,
                id: api.contentId,
                dir: api.dir,
                role: api.inline ? undefined : "dialog",
                tabIndex: api.inline ? undefined : -1,
                hidden: !api.inline && !api.open,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-state": api.open ? "open" : "closed",
                "data-placement": api.inline ? undefined : api.currentPlacement,
                ref: ctrl.setContentEl,
            });
        },

        getValueTextProps() {
            return normalize({
                ...parts.valueText.attrs,
                id: api.valueTextId,
                dir: api.dir,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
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
            const thumbId = api.getChannelSliderThumbId(channel);
            return normalize({
                ...parts.channelSlider.attrs,
                id: api.getChannelSliderId(channel),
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
                id: api.getChannelSliderTrackId(channel),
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
            const range = api.value
                .toFormat(api.format)
                .getChannelRange(channel);
            const current = api.getChannelValue(channel);
            const frac =
                (current - range.minValue) / (range.maxValue - range.minValue);
            const pct =
                (orientation === "vertical"
                    ? 1 - frac
                    : isRtl
                      ? 1 - frac
                      : frac) * 100;
            const thumbId = api.getChannelSliderThumbId(channel);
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
                "aria-valuetext": api.getChannelValueText(channel),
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

        getChannelSliderLabelProps(props: ChannelProps) {
            const { channel } = props;
            return normalize({
                ...parts.channelSliderLabel.attrs,
                id: api.getChannelSliderLabelId(channel),
                dir: api.dir,
                "data-channel": channel,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
            });
        },

        getChannelSliderValueTextProps(props: ChannelProps) {
            const { channel } = props;
            return normalize({
                ...parts.channelSliderValueText.attrs,
                id: api.getChannelSliderValueTextId(channel),
                dir: api.dir,
                "data-channel": channel,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
            });
        },

        getChannelInputProps(props: ChannelInputProps) {
            const { channel, orientation } = props;
            const formattedValue = formatChannelInputValue(api, channel);
            const isTextChannel = channel === "hex" || channel === "css";
            const trackedInput = ctrl.channelInputs.get(channel);
            if (
                trackedInput &&
                !ctrl.dirtyChannels.has(channel) &&
                trackedInput.value !== formattedValue
            ) {
                trackedInput.value = formattedValue;
            }
            const commitOrRevert = (target: HTMLInputElement) => {
                const isEdited =
                    ctrl.dirtyChannels.has(channel) ||
                    target.value !== formattedValue;
                ctrl.dirtyChannels.delete(channel);
                if (!isEdited) return;
                const ok = commitChannelInput(channel, target.value, true);
                if (!ok) {
                    target.value = formatChannelInputValue(
                        colorPicker.connect(service),
                        channel,
                    );
                }
            };
            return normalize({
                ...parts.channelInput.attrs,
                id: api.getChannelInputId(channel),
                dir: api.dir,
                type: "text",
                inputMode: isTextChannel ? "text" : "decimal",
                autoComplete: "off",
                autoCorrect: "off",
                spellCheck: false,
                disabled: api.disabled,
                readOnly: api.readOnly,
                required: api.required,
                defaultValue: formattedValue,
                "aria-label": channel,
                "data-channel": channel,
                "data-orientation": orientation,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(api.invalid),
                ref(node: unknown) {
                    const el =
                        typeof HTMLInputElement !== "undefined" &&
                        node instanceof HTMLInputElement
                            ? node
                            : null;
                    if (el) {
                        ctrl.channelInputs.set(channel, el);
                        if (
                            !ctrl.dirtyChannels.has(channel) &&
                            el.value !== formattedValue
                        ) {
                            el.value = formattedValue;
                        }
                    } else {
                        ctrl.channelInputs.delete(channel);
                    }
                },
                onChange(event: Event) {
                    const target =
                        event.currentTarget as HTMLInputElement | null;
                    if (!target) return;
                    ctrl.dirtyChannels.add(channel);
                    commitChannelInput(channel, target.value, false);
                },
                onBlur(event: FocusEvent) {
                    const target =
                        event.currentTarget as HTMLInputElement | null;
                    if (!target) return;
                    commitOrRevert(target);
                },
                onKeyDown(event: KeyboardEvent) {
                    if (!interactive) return;
                    const target =
                        event.currentTarget as HTMLInputElement | null;
                    if (event.key === "Enter") {
                        const nativeEvent = (
                            event as KeyboardEvent & {
                                nativeEvent?: KeyboardEvent;
                            }
                        ).nativeEvent;
                        if (
                            event.isComposing ||
                            nativeEvent?.isComposing ||
                            event.keyCode === 229
                        ) {
                            return;
                        }
                        if (target) {
                            commitOrRevert(target);
                        }
                        return;
                    }
                    if (isTextChannel) return;
                    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") {
                        return;
                    }
                    event.preventDefault();
                    const range = hsba.getChannelRange(channel);
                    const step = event.shiftKey ? range.pageSize : range.step;
                    const delta = event.key === "ArrowUp" ? step : -step;
                    const currentVal = api.getChannelValue(channel);
                    const nextVal = Math.min(
                        range.maxValue,
                        Math.max(range.minValue, currentVal + delta),
                    );
                    service.send({
                        type: "CHANNEL.SET",
                        channel,
                        value: nextVal,
                        settle: true,
                    });
                    ctrl.dirtyChannels.delete(channel);
                    if (target) {
                        target.value = formatChannelInputValue(
                            colorPicker.connect(service),
                            channel,
                        );
                    }
                },
            });
        },

        getFormatSelectProps() {
            return normalize({
                ...parts.formatSelect.attrs,
                id: api.formatSelectId,
                dir: api.dir,
                "aria-label": "change color format",
                disabled: api.disabled,
                value: api.format,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                onChange(event: Event) {
                    if (!interactive) return;
                    const target =
                        event.currentTarget as HTMLSelectElement | null;
                    const next = target?.value;
                    if (next === "rgba" || next === "hsla" || next === "hsba") {
                        service.send({ type: "FORMAT.SET", format: next });
                    }
                },
            });
        },

        getFormatTriggerProps() {
            return normalize({
                ...parts.formatTrigger.attrs,
                id: api.formatTriggerId,
                type: "button",
                dir: api.dir,
                disabled: api.disabled,
                "aria-label": "change color format",
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                onClick() {
                    if (!interactive) return;
                    const idx = COLOR_FORMATS.indexOf(api.format);
                    const next =
                        COLOR_FORMATS[(idx + 1) % COLOR_FORMATS.length]!;
                    service.send({ type: "FORMAT.SET", format: next });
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
                        type: "SWATCH.SELECT",
                        value: state.value,
                    });
                    ctrl.sync();
                },
            });
        },

        getSwatchIndicatorProps(props: SwatchProps) {
            const swatchColor = toColor(props.value);
            const checked = api.value.isEqual(swatchColor);
            return normalize({
                ...parts.swatchIndicator.attrs,
                dir: api.dir,
                hidden: !checked,
                "data-state": checked ? "checked" : "unchecked",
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
