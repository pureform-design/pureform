// The slider: the inactive tracks either side of the active one, its stops, and per thumb a handle
// holding its state layer (where it ripples), and a value indicator, dragged by pointer or touch, which
// presses and drags it in its interaction source. A range has two thumbs; a centered slider's
// active track grows from the middle; `orientation: "vertical"` stands it up. The parts are placed
// by the instance's tokens (percentages of the range): the root's from the value, and each
// thumb's and stop's own, resolved for it.

import { sliderAnatomy } from "@pureform/anatomy";
import type { TestIdOverride } from "@pureform/anatomy";
import {
    isPresent,
    sliderMarkerTokens,
    sameSliderInsetIcon,
    sliderInsetIconOverflows,
    sliderInsetIconMeasuresOfStyle,
    sliderSelection,
    sliderStopActive,
    sliderStops,
    sliderThumbTokens,
    sliderValues,
    sliderValueShape,
} from "@pureform/binding-core";
import type {
    ChangeDetails,
    InteractiveProps,
    SliderInsetIconMeasures,
    SliderInstances,
    SliderMarkerInstance,
    SliderPart,
    SliderThumbInstance,
    SliderValue,
    SliderVariantProps,
} from "@pureform/binding-core";
import { useMachine } from "@pureform/fsm-react-native";
import * as slider from "@pureform/machines/slider";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { GestureResponderEvent, LayoutChangeEvent } from "react-native";
import { Text } from "react-native";

import { IconSlot, iconSlot } from "../icon-style";
import { useSurfaceIndication } from "../indication";
import { testIdOf, withEngine } from "../parts";
import { useDirection } from "../provider";
import { useNativeSlotReader, withUnselectable } from "../slot-props";
import type { PartSlots } from "../slot-props";
import type { NativeSlotProps } from "../slot-props";
import { useComponentSlots } from "../styles";

const [INDICATION] = sliderAnatomy.indication!;

/** What each part renders as, for its keyed `style` and `slotProps`. */
export interface SliderHosts {
    readonly handle: "View";
    readonly stateLayer: "View";
    readonly valueIndicator: "View";
    readonly root: "View";
    readonly startTrack: "View";
    readonly track: "View";
    readonly activeTrack: "View";
    readonly insetIcon: "View";
    readonly markerGroup: "View";
    readonly marker: "View";
}

export interface SliderProps<V extends SliderValue = SliderValue>
    extends
        SliderVariantProps,
        InteractiveProps,
        NativeSlotProps<SliderHosts, SliderInstances> {
    /** The value, or a range's two. Controlled when defined. */
    readonly value?: V | undefined;
    readonly defaultValue?: V | undefined;
    readonly onValueChange?:
        | ((details: ChangeDetails<"value", V>) => void)
        | undefined;
    /** Default 0. */
    readonly min?: number | undefined;
    /** Default 100. */
    readonly max?: number | undefined;
    /** Default 1. */
    readonly step?: number | undefined;
    /** The step of Page Up, Page Down, and a Shift-arrow. */
    readonly largeStep?: number | undefined;
    /** A range's least distance between its thumbs, in steps. */
    readonly minStepsBetweenThumbs?: number | undefined;
    /** How range thumbs behave when dragged past each other. */
    readonly thumbCollisionBehavior?: "none" | "push" | "swap" | undefined;
    /** The active track runs from the middle of the range to the value. */
    readonly centered?: boolean | undefined;
    /** Stop indicators: one at every step (`true`), or at the given values. */
    readonly stops?: boolean | readonly number[] | undefined;
    /** Shows the value beside the handle while it's dragged. */
    readonly valueIndicator?: boolean | undefined;
    /** An icon inside the active track, at its start; drawn at sizes `medium` and up. */
    readonly insetIcon?: ReactNode;
    readonly disabled?: boolean | undefined;
    /** Shows the value but takes no change. */
    readonly readOnly?: boolean | undefined;
    /** What the slider sets, for assistive technology. */
    readonly "aria-label"?: string | undefined;
    readonly testId?: TestIdOverride<SliderPart> | undefined;
}

// What the root is, read for where it sits: the DOM's rectangle on the web, `measure` on a
// device.
interface Measurable {
    getBoundingClientRect?: () => DOMRect;
    measure: (
        done: (
            x: number,
            y: number,
            width: number,
            height: number,
            left: number,
            top: number,
        ) => void,
    ) => void;
}

interface Track {
    readonly start: number;
    readonly length: number;
}

// What assistive technology can do to it.
const ADJUSTABLE = [{ name: "increment" }, { name: "decrement" }] as const;

const TEXT_KEYS = [
    "color",
    "fontFamily",
    "fontSize",
    "fontWeight",
    "letterSpacing",
    "lineHeight",
    "textAlign",
] as const;

// The text's own properties of a slot's style, for the value inside the value indicator.
const textOf = (style: object | undefined) => {
    const picked: Record<string, unknown> = {};
    for (const key of TEXT_KEYS) {
        const value = (style as Record<string, unknown> | undefined)?.[key];
        if (value !== undefined) picked[key] = value;
    }
    return picked;
};

type Slots = ReturnType<typeof useComponentSlots<SliderPart>>;
type State = Parameters<typeof useComponentSlots>[2];

/** A thumb: its state layer, handle, and value indicator, styled for its own place. */
function Thumb(props: {
    readonly selection: Record<string, unknown>;
    readonly state: State;
    readonly percent: number;
    readonly value: number;
    readonly showValue: boolean;
    readonly layer: ((selected: Slots["selected"]) => ReactNode) | undefined;
    readonly id: (part: SliderPart) => string | undefined;
    readonly index: number;
    readonly slot: PartSlots;
}): ReactNode {
    const slot = props.slot;
    const thumb: SliderThumbInstance | undefined =
        slot.each("handle") ||
        slot.each("stateLayer") ||
        slot.each("valueIndicator")
            ? { index: props.index, value: props.value }
            : undefined;
    const selection = props.selection as { tokens?: object };
    const {
        styles: s,
        selected,
        views: v,
    } = useComponentSlots<SliderPart>(
        "slider",
        {
            ...selection,
            tokens: {
                ...selection.tokens,
                ...sliderThumbTokens(props.percent),
            },
        },
        props.state,
    );
    return (
        <>
            <v.handle.View
                {...slot.props("handle", thumb)}
                pointerEvents="none"
                style={slot.style("handle", s.handle, thumb)}
                testID={props.id("handle")}
            >
                <v.stateLayer.View
                    {...slot.props("stateLayer", thumb)}
                    pointerEvents="none"
                    style={slot.style("stateLayer", s.stateLayer, thumb)}
                    testID={props.id("stateLayer")}
                >
                    {props.layer?.(selected)}
                </v.stateLayer.View>
            </v.handle.View>
            {props.showValue && (
                <v.valueIndicator.View
                    {...slot.props("valueIndicator", thumb)}
                    pointerEvents="none"
                    style={slot.style(
                        "valueIndicator",
                        s.valueIndicator,
                        thumb,
                    )}
                    testID={props.id("valueIndicator")}
                >
                    <Text style={textOf(s.valueIndicator)}>{props.value}</Text>
                </v.valueIndicator.View>
            )}
        </>
    );
}

/** A stop, styled for its own place and whether it's on the active track. */
function Marker(props: {
    readonly selection: Record<string, unknown>;
    readonly state: State;
    readonly percent: number;
    readonly active: boolean;
    readonly testID: string | undefined;
    readonly value: number;
    readonly index: number;
    readonly slot: PartSlots;
}): ReactNode {
    const slot = props.slot;
    const marker: SliderMarkerInstance | undefined = slot.each("marker")
        ? { value: props.value, index: props.index }
        : undefined;
    const selection = props.selection as { tokens?: object };
    const { styles: s, views: v } = useComponentSlots<SliderPart>(
        "slider",
        {
            ...selection,
            tokens: {
                ...selection.tokens,
                ...sliderMarkerTokens(props.percent, props.active),
            },
        },
        props.state,
    );
    return (
        <v.marker.View
            {...slot.props("marker", marker)}
            pointerEvents="none"
            style={slot.style("marker", s.marker, marker)}
            testID={props.testID}
        />
    );
}

function SliderImpl(props: SliderProps): ReactNode {
    const nativeSlots = useNativeSlotReader("slider");
    const min = props.min ?? 0;
    const max = props.max ?? 100;
    const step = props.step ?? 1;
    const vertical = props.orientation === "vertical";
    const rtl = useDirection() === "rtl";
    const given = props.value ?? props.defaultValue;
    const machineId = useId();
    const service = useMachine(slider.machine, {
        id: machineId,
        value: sliderValues(props.value),
        defaultValue: sliderValues(props.defaultValue) ?? [min],
        min,
        max,
        step,
        largeStep: props.largeStep,
        minStepsBetweenThumbs: props.minStepsBetweenThumbs,
        thumbCollisionBehavior: props.thumbCollisionBehavior,
        orientation: vertical ? "vertical" : "horizontal",
        dir: rtl ? "rtl" : "ltr",
        disabled: props.disabled,
        readOnly: props.readOnly,
        onValueChange: (details) =>
            props.onValueChange?.({
                value: sliderValueShape(details.value, given),
            }),
    });
    const api = slider.createApi(service);
    const values = api.value;
    // The thumb the keyboard and a drag move: the one nearest where a drag started.
    const [active, setActive] = useState(values.length - 1);
    // Where the track sits on the page, read when a drag starts; until then, none.
    const track = useRef<Track>(undefined);
    // Tracks ownership of async native `measure()` callbacks across gesture grants/ends.
    const gesture = useRef<{
        id: number;
        status: "active" | "released" | "cancelled";
    }>({ id: 0, status: "cancelled" });
    const root = useRef<Measurable>(null);
    useEffect(
        () => () => {
            gesture.current = {
                id: gesture.current.id + 1,
                status: "cancelled",
            };
        },
        [],
    );
    const percentOf = api.percentOf;
    const percents = [...api.percents];
    const indication = useSurfaceIndication(INDICATION!, {
        indication: props.indication,
        interactionSource: props.interactionSource,
        disabled: props.disabled,
    });
    const { interaction } = indication;
    const selection = indication.select(sliderSelection(props, percents));
    // The root's length along the axis, for whether the inset icon fits in the active track.
    const [length, setLength] = useState(0);
    // The theme's `insetIconSize`, `insetIconPadding` and `handleClearance`, read from the
    // icon's and the inactive track's resolved styles.
    const [measures, setMeasures] = useState<SliderInsetIconMeasures>();
    const overflowing =
        isPresent(props.insetIcon) &&
        sliderInsetIconOverflows(length, percents, props.centered, measures);
    const state = {
        ...indication.states(),
        ...(overflowing ? { overflowing: true } : {}),
        dragged: indication.state.dragged,
        ...(props.disabled ? { disabled: true } : {}),
    };
    const {
        styles: s,
        selected,
        views: v,
    } = useComponentSlots<SliderPart>("slider", selection, state);
    const measured = sliderInsetIconMeasuresOfStyle(
        {
            insetIcon: s.insetIcon as Record<string, unknown> | undefined,
            track: s.track as Record<string, unknown> | undefined,
        },
        {
            vertical: props.orientation === "vertical",
            overflowing,
            percents,
            centered: props.centered,
        },
    );
    useEffect(() => {
        // oxlint-disable-next-line react/set-state-in-effect -- measures follow the styles' values; the same values bail out of the update
        setMeasures((last) =>
            sameSliderInsetIcon(measured, last) ? last : measured,
        );
        // oxlint-disable-next-line react-hooks/exhaustive-deps -- keyed by the measure's fields, not the object's identity
    }, [measured?.size, measured?.padding, measured?.clearance]);
    // Route user-initiated interactions through the machine's guarded events so
    // `readOnly` is enforced and `focusedIndex` follows swapped thumbs across moves.
    const interactive = api.interactive;
    const syncActiveFromMachine = () => {
        const nextActive = service.context.get("focusedIndex");
        if (nextActive >= 0) setActive(nextActive);
    };
    const pointValue = (event: GestureResponderEvent) => {
        if (!track.current) return undefined;
        const { start, length } = track.current;
        const at = vertical ? event.nativeEvent.pageY : event.nativeEvent.pageX;
        let ratio = Math.min(Math.max((at - start) / length, 0), 1);
        if (vertical || rtl) ratio = 1 - ratio;
        return min + ratio * (max - min);
    };
    const move = (event: GestureResponderEvent) => {
        if (!interactive) return;
        const next = pointValue(event);
        if (next === undefined) return;
        service.send({ type: "POINTER.MOVE", value: next });
        syncActiveFromMachine();
    };
    const end = (cancelled: boolean) => {
        gesture.current = {
            id: gesture.current.id,
            status: cancelled ? "cancelled" : "released",
        };
        track.current = undefined;
        interaction.dragStop();
        if (cancelled) {
            service.send({ type: "POINTER.CANCEL" });
            interaction.cancel();
        } else {
            service.send({ type: "POINTER.UP" });
            interaction.release();
        }
    };
    const id = (part: SliderPart) =>
        testIdOf(sliderAnatomy, part, props.testId);
    const slot = nativeSlots(props);
    // The keys a range input takes: a step by the arrows (sideways by direction), the ends by
    // Home and End.
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const backward = forward === "ArrowLeft" ? "ArrowRight" : "ArrowLeft";
    const stepBy = (by: number) => {
        if (!interactive) return;
        service.send({ type: "FOCUS", index: active });
        service.send({
            type: by >= 0 ? "INCREMENT" : "DECREMENT",
            index: active,
            step: Math.abs(by) * step,
        });
        syncActiveFromMachine();
    };
    const onKeyDown = (event: { nativeEvent: { key?: string } }) => {
        if (!interactive) return;
        const key = event.nativeEvent.key;
        if (key === forward || key === "ArrowUp") stepBy(1);
        else if (key === backward || key === "ArrowDown") stepBy(-1);
        else if (key === "Home") {
            service.send({ type: "FOCUS", index: active });
            service.send({ type: "HOME", index: active });
            syncActiveFromMachine();
        } else if (key === "End") {
            service.send({ type: "FOCUS", index: active });
            service.send({ type: "END", index: active });
            syncActiveFromMachine();
        }
    };
    const stops = sliderStops(props.stops, props);
    return (
        <v.root.View
            {...slot.props("root")}
            ref={root as never}
            role="slider"
            {...(props["aria-label"] === undefined
                ? {}
                : { "aria-label": props["aria-label"] })}
            aria-valuenow={values[active]}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-disabled={props.disabled}
            aria-readonly={props.readOnly}
            aria-orientation={vertical ? "vertical" : "horizontal"}
            focusable={!props.disabled}
            accessibilityActions={ADJUSTABLE}
            onAccessibilityAction={slot.on(
                "root",
                "onAccessibilityAction",
                (event: { nativeEvent: { actionName: string } }) =>
                    stepBy(
                        event.nativeEvent.actionName === "increment" ? 1 : -1,
                    ),
            )}
            {...({ onKeyDown } as object)}
            onFocus={slot.on("root", "onFocus", interaction.handlers.onFocus)}
            onBlur={slot.on("root", "onBlur", interaction.handlers.onBlur)}
            onPointerEnter={slot.on(
                "root",
                "onPointerEnter",
                interaction.handlers.onHoverIn,
            )}
            onPointerLeave={slot.on(
                "root",
                "onPointerLeave",
                interaction.handlers.onHoverOut,
            )}
            onStartShouldSetResponder={slot.on(
                "root",
                "onStartShouldSetResponder",
                () => interactive,
            )}
            onMoveShouldSetResponder={slot.on(
                "root",
                "onMoveShouldSetResponder",
                () => interactive,
            )}
            onResponderTerminationRequest={(event: GestureResponderEvent) => {
                (
                    slot.props("root") as {
                        onResponderTerminationRequest?: (
                            event: GestureResponderEvent,
                        ) => boolean;
                    }
                ).onResponderTerminationRequest?.(event);
                return false;
            }}
            onResponderGrant={slot.on(
                "root",
                "onResponderGrant",
                // oxlint-disable-next-line react/refs -- slot.on wraps a handler that runs on the event, reading its refs then, not during render
                (event: GestureResponderEvent) => {
                    if (!interactive) return;
                    const gestureId = gesture.current.id + 1;
                    gesture.current = { id: gestureId, status: "active" };
                    interaction.press(event);
                    interaction.dragStart();
                    const { pageX, pageY } = event.nativeEvent;
                    const start = (from: number, length: number) => {
                        const current = gesture.current;
                        if (
                            current.id !== gestureId ||
                            current.status === "cancelled"
                        ) {
                            return;
                        }
                        track.current = { start: from, length };
                        const at = {
                            nativeEvent: { pageX, pageY },
                        } as GestureResponderEvent;
                        const point = pointValue(at);
                        if (point === undefined) return;
                        // The thumb nearest the point moves.
                        let nearest = 0;
                        values.forEach((thumb, index) => {
                            if (
                                Math.abs(thumb - point) <=
                                Math.abs(values[nearest]! - point)
                            )
                                nearest = index;
                        });
                        service.send({
                            type: "POINTER.DOWN",
                            value: point,
                            index: nearest,
                        });
                        syncActiveFromMachine();
                        if (current.status === "released") {
                            track.current = undefined;
                            service.send({ type: "POINTER.UP" });
                        }
                    };
                    // At once from the DOM on the web, so the first moves don't wait on measure,
                    // which answers a turn later; through measure on a device.
                    const rect = root.current?.getBoundingClientRect?.();
                    if (rect) {
                        if (vertical)
                            start(rect.top + window.scrollY, rect.height);
                        else start(rect.left + window.scrollX, rect.width);
                    } else
                        root.current?.measure(
                            (_x, _y, width, height, left, top) =>
                                vertical
                                    ? start(top, height)
                                    : start(left, width),
                        );
                },
            )}
            onResponderMove={slot.on(
                "root",
                "onResponderMove",
                // oxlint-disable-next-line react/refs -- slot.on wraps a handler that runs on the event, reading its refs then, not during render
                (event: GestureResponderEvent) => move(event),
            )}
            // oxlint-disable-next-line react/refs -- slot.on wraps a handler that runs on the event, reading its refs then, not during render
            onResponderRelease={slot.on("root", "onResponderRelease", () =>
                end(false),
            )}
            // oxlint-disable-next-line react/refs -- slot.on wraps a handler that runs on the event, reading its refs then, not during render
            onResponderTerminate={slot.on("root", "onResponderTerminate", () =>
                end(true),
            )}
            {...(isPresent(props.insetIcon)
                ? {
                      onLayout: (event: LayoutChangeEvent) => {
                          const { width, height } = event.nativeEvent.layout;
                          setLength(vertical ? height : width);
                      },
                  }
                : {})}
            style={slot.style("root", withUnselectable(s.root))}
            testID={id("root")}
        >
            <v.startTrack.View
                {...slot.props("startTrack")}
                pointerEvents="none"
                style={slot.style("startTrack", s.startTrack)}
                testID={id("startTrack")}
            />
            <v.track.View
                {...slot.props("track")}
                pointerEvents="none"
                style={slot.style("track", s.track)}
                testID={id("track")}
            />
            <v.activeTrack.View
                {...slot.props("activeTrack")}
                pointerEvents="none"
                style={slot.style("activeTrack", s.activeTrack)}
                testID={id("activeTrack")}
            />
            {isPresent(props.insetIcon) && (
                <v.insetIcon.View
                    {...slot.props("insetIcon")}
                    pointerEvents="none"
                    style={slot.style("insetIcon", s.insetIcon)}
                    testID={id("insetIcon")}
                >
                    <IconSlot
                        {...iconSlot(selected, "insetIcon")}
                        motion={s.insetIcon}
                    >
                        {props.insetIcon}
                    </IconSlot>
                </v.insetIcon.View>
            )}
            {stops.length > 0 && (
                <v.markerGroup.View
                    {...slot.props("markerGroup")}
                    pointerEvents="none"
                    style={slot.style("markerGroup", s.markerGroup)}
                    testID={id("markerGroup")}
                >
                    {stops.map((stop, index) => (
                        <Marker
                            key={stop}
                            value={stop}
                            index={index}
                            selection={selection}
                            state={state}
                            percent={percentOf(stop)}
                            active={sliderStopActive(stop, values, props)}
                            testID={id("marker")}
                            slot={slot}
                        />
                    ))}
                </v.markerGroup.View>
            )}
            {values.map((thumb, index) => (
                <Thumb
                    key={index}
                    index={index}
                    slot={slot}
                    selection={selection}
                    state={state}
                    percent={percents[index]!}
                    value={thumb}
                    showValue={
                        !!props.valueIndicator &&
                        index === active &&
                        !props.disabled &&
                        (!!indication.state.dragged ||
                            !!indication.state.focused)
                    }
                    layer={
                        index === active
                            ? (selected) => indication.layer(selected)
                            : undefined
                    }
                    id={id}
                />
            ))}
        </v.root.View>
    );
}

/** Material's slider: `<Slider aria-label="Volume" defaultValue={30} />`, or a range with
 *  `defaultValue={[20, 60]}`. */
export const Slider = withEngine(SliderImpl, "Slider") as <
    V extends SliderValue = number,
>(
    props: SliderProps<V>,
) => ReactNode;
