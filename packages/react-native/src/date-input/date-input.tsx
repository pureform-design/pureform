// The date input: the modal picker's surface with a text field in place of the calendar, its
// input a row of segments driven by @pureform/machines/date-input: the month, the day and the
// year in the locale's order, each a numeric `TextInput` (a spin button to assistive technology)
// with its placeholder ("mm"), and the locale's separators between. Cancel calls `onCancel`,
// OK calls `onConfirm` with the date.

import { dateInputAnatomy } from "@pureform/anatomy";
import {
    dateFormatHint,
    dateInputSelection,
    isPresent,
    pickerLocale,
    selectedDateText,
    selectedTimeText,
} from "@pureform/binding-core";
import type {
    DateInputContentProps,
    DateInputPart,
    DateInputRootOwnProps,
} from "@pureform/binding-core";
import { useMachine } from "@pureform/fsm-react-native";
import * as dateInput from "@pureform/machines/date-input";
import { toISO } from "@pureform/machines/date-picker";
import { useTokens } from "@pureform/rn-adapter/react";
import type { Selection } from "@pureform/styling";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { TextInputKeyPressEvent } from "react-native";

import { Button } from "../button/button";
import type { ButtonProps } from "../button/button";
import { IconButton } from "../icon-button/icon-button";
import { IconSlot, iconSlot, ownText, withMirror } from "../icon-style";
import { useIcon } from "../icons";
import { withEngine } from "../parts";
import { useDirection } from "../provider";
import { useNativeSlotReader } from "../slot-props";
import type { InnerPropsOf, NativeSlotProps, PartSlots } from "../slot-props";
import { colorText, useComponentSlots } from "../styles";
import { partId } from "../text-input";

const parseDates = (
    values: readonly string[] | undefined,
): readonly (dateInput.DateValue | undefined)[] | undefined => {
    if (values === undefined) return undefined;
    const result: (dateInput.DateValue | undefined)[] = [];
    for (const value of values) {
        if (value === "") {
            result.push(undefined);
            continue;
        }
        try {
            result.push(dateInput.parse(value));
        } catch {
            // Ignore unparseable ISO strings.
        }
    }
    return result;
};

const parseSingle = (
    value: string | undefined,
): dateInput.DateValue | undefined => {
    if (!value) return undefined;
    try {
        return dateInput.parse(value);
    } catch {
        return undefined;
    }
};

// A segment's input, as far as moving focus goes.
interface Focusable {
    focus(): void;
}

const SEGMENT_LABEL: Record<dateInput.EditableSegmentType, string> = {
    month: "month",
    day: "day",
    year: "year",
    hour: "hour",
    minute: "minute",
    second: "second",
    dayPeriod: "day period",
};

function DateInputCalendarIcon(): ReactNode {
    return useIcon("dateInput", "calendar", { fallback: "📅" });
}

interface SegmentOptions {
    readonly kind: dateInput.EditableSegmentType;
    readonly placeholder: string;
    readonly length: number;
    readonly text: string;
    readonly numericValue?: number | undefined;
    readonly minValue?: number | undefined;
    readonly maxValue?: number | undefined;
    readonly selection: Selection<"dateInput">;
    readonly invalid: boolean;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly testID: string;
    readonly slot: PartSlots;
    readonly inputRef: (input: Focusable | null) => void;
    readonly onText: (text: string) => void;
    readonly onKey: (key: string) => boolean;
    readonly onFocus: (focused: boolean) => void;
}

// One segment, with its own focus: the focused one shows the focus color behind its digits.
function Segment({ inputRef, ...options }: SegmentOptions): ReactNode {
    const { slot } = options;
    const [focused, setFocused] = useState(false);
    const tokens = useTokens();
    const {
        styles: s,
        selected,
        views: v,
    } = useComponentSlots<DateInputPart>("dateInput", options.selection, {
        focus: focused,
        focusVisible: focused,
        filled: true,
        invalid: options.invalid,
        disabled: options.disabled,
        ...(options.readOnly ? { readOnly: true } : {}),
    });
    const value = options.text === "" ? undefined : Number(options.text);
    const text = ownText(s.input);
    const look = { ...text, ...s.segment };
    // Its digits, or its placeholder while it has none, unseen: what sizes the segment, so it hugs
    // them as the web's does.
    return (
        <View>
            <Text aria-hidden style={{ ...look, opacity: 0 }}>
                {options.text === "" ? options.placeholder : options.text}
            </Text>
            <v.segment.TextInput
                {...slot.props("segment")}
                ref={inputRef}
                value={options.text}
                onChangeText={slot.on(
                    "segment",
                    "onChangeText",
                    (text: string) => {
                        options.onText(text);
                    },
                )}
                onKeyPress={slot.on(
                    "segment",
                    "onKeyPress",
                    (event: TextInputKeyPressEvent) => {
                        if (options.onKey(event.nativeEvent.key))
                            (
                                event as { preventDefault?: () => void }
                            ).preventDefault?.();
                    },
                )}
                onFocus={slot.on("segment", "onFocus", () => {
                    setFocused(true);
                    options.onFocus(true);
                })}
                onBlur={slot.on("segment", "onBlur", () => {
                    setFocused(false);
                    options.onFocus(false);
                })}
                editable={!options.disabled && !options.readOnly}
                inputMode={options.kind === "dayPeriod" ? "text" : "numeric"}
                keyboardType={
                    options.kind === "dayPeriod" ? "default" : "number-pad"
                }
                placeholder={options.placeholder}
                // In the segment's own color, as the web's: the focused empty segment's
                // placeholder reads on the focus color.
                placeholderTextColor={
                    colorText(selected.styles.segment?.color) ??
                    colorText(tokens["colors.onSurfaceVariant"])
                }
                role="spinbutton"
                aria-label={SEGMENT_LABEL[options.kind]}
                aria-valuemin={
                    options.minValue ??
                    (options.kind === "minute" ||
                    options.kind === "second" ||
                    options.kind === "hour" ||
                    options.kind === "dayPeriod"
                        ? 0
                        : 1)
                }
                aria-valuemax={
                    options.maxValue ??
                    (options.kind === "month"
                        ? 12
                        : options.kind === "day"
                          ? 31
                          : options.kind === "hour"
                            ? 23
                            : options.kind === "minute" ||
                                options.kind === "second"
                              ? 59
                              : options.kind === "dayPeriod"
                                ? 1
                                : 9999)
                }
                {...((options.numericValue ?? value) === undefined
                    ? { "aria-valuetext": "Empty" }
                    : { "aria-valuenow": options.numericValue ?? value })}
                aria-invalid={options.invalid}
                style={slot.style("segment", {
                    ...look,
                    ...(StyleSheet.absoluteFill as object),
                    textAlign: "center",
                })}
                testID={options.testID}
            />
        </View>
    );
}

// A separator between the segments. It takes a segment's look (its padding included) but not the
// focus a segment in the row has, which the root's styles carry: a web separator isn't a focus
// target either.
function Separator(options: {
    readonly selection: Selection<"dateInput">;
    readonly invalid: boolean;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly text: string;
}): ReactNode {
    const { styles: s, views: v } = useComponentSlots<DateInputPart>(
        "dateInput",
        options.selection,
        {
            filled: true,
            invalid: options.invalid,
            disabled: options.disabled,
            ...(options.readOnly ? { readOnly: true } : {}),
        },
    );
    return (
        <v.input.Text
            selectable={false}
            aria-hidden
            style={{ ...ownText(s.input), ...s.segment }}
        >
            {options.text}
        </v.input.Text>
    );
}

/** What each part renders as, for its keyed `style` and `slotProps`. */
export interface DateInputHosts {
    readonly root: "View";
    readonly header: "View";
    readonly headline: "Text";
    readonly selectedDate: "Text";
    readonly selectedTime: "Text";
    readonly modeToggle: "View";
    readonly divider: "View";
    readonly field: "View";
    readonly container: "View";
    readonly input: "View";
    readonly segment: "TextInput";
    readonly leadingIcon: "View";
    readonly trailingIcon: "View";
    readonly prefixText: "Text";
    readonly suffixText: "Text";
    readonly label: "Text";
    readonly supportingText: "Text";
    readonly actions: "View";
}

export interface DateInputProps
    extends
        Omit<
            DateInputRootOwnProps,
            | "unstyled"
            | "leadingIcon"
            | "trailingIcon"
            | "prefixText"
            | "suffixText"
        >,
        DateInputContentProps<ReactNode>,
        NativeSlotProps<DateInputHosts> {
    /** The cancel button's `style`, `slotProps`, `tokens` and `testId`. */
    readonly cancelButtonProps?: InnerPropsOf<ButtonProps> | undefined;
    /** The confirm button's `style`, `slotProps`, `tokens` and `testId`. */
    readonly confirmButtonProps?: InnerPropsOf<ButtonProps> | undefined;
}

function DateInputImpl(props: DateInputProps): ReactNode {
    const nativeSlots = useNativeSlotReader("dateInput");
    const generatedId = useId();
    const locale = pickerLocale(props);
    const dir = useDirection();
    const rtl = dir === "rtl";
    const controlledValue = useMemo(
        () => parseDates(props.value),
        [props.value],
    );
    const defaultValue = useMemo(
        () => parseDates(props.defaultValue),
        [props.defaultValue],
    );
    const min = useMemo(() => parseSingle(props.min), [props.min]);
    const max = useMemo(() => parseSingle(props.max), [props.max]);
    const lastEmitted = useRef<string | undefined>(
        props.value === undefined ? undefined : props.value.join(","),
    );
    const lastRequested = useRef<string | undefined>(
        props.value === undefined ? undefined : props.value.join(","),
    );
    const syncing = useRef(false);
    const isCompleteDate = (iso: string, parsed?: dateInput.DateValue) => {
        if (iso === "" || Number(iso.slice(0, 4)) < 1000) return false;
        const date = parsed ?? parseSingle(iso);
        if (!date) return false;
        if (min !== undefined && date.compare(min) < 0) return false;
        if (max !== undefined && date.compare(max) > 0) return false;
        return !props.isDateUnavailable?.(toISO(date));
    };
    const service = useMachine(dateInput.machine, {
        id: generatedId,
        dir,
        locale,
        ...(props.selectionMode !== undefined
            ? { selectionMode: props.selectionMode }
            : {}),
        ...(props.granularity !== undefined
            ? { granularity: props.granularity }
            : {}),
        ...(props.hourCycle !== undefined
            ? { hourCycle: props.hourCycle }
            : {}),
        ...(props.shouldForceLeadingZeros !== undefined
            ? { shouldForceLeadingZeros: props.shouldForceLeadingZeros }
            : {}),
        ...(controlledValue !== undefined ? { value: controlledValue } : {}),
        ...(defaultValue !== undefined ? { defaultValue } : {}),
        ...(min !== undefined ? { min } : {}),
        ...(max !== undefined ? { max } : {}),
        ...(props.isDateUnavailable !== undefined
            ? {
                  isDateUnavailable: (date) =>
                      props.isDateUnavailable!(toISO(date)),
              }
            : {}),
        disabled: props.disabled ?? false,
        readOnly: props.readOnly ?? false,
        invalid: props.error !== undefined || !!props.invalid,
        onValueChange: (details) => {
            if (syncing.current) return;
            const valid = details.valueAsString.map((iso, i) =>
                isCompleteDate(iso, details.value[i]) ? iso : "",
            );
            while (valid.length > 0 && valid[valid.length - 1] === "") {
                valid.pop();
            }
            const nextKey = valid.join(",");
            const controlled = props.value !== undefined;
            const committedKey = controlled
                ? props.value.join(",")
                : lastEmitted.current;
            if (nextKey === committedKey) return;
            if (controlled) {
                lastRequested.current = nextKey;
            } else {
                lastEmitted.current = nextKey;
            }
            props.onValueChange?.({ value: valid });
        },
    });
    const api = dateInput.connect(service);
    const controlledKey =
        props.value === undefined ? undefined : props.value.join(",");
    const prevControlled = useRef(controlledKey);
    useEffect(() => {
        if (prevControlled.current === controlledKey) return;
        prevControlled.current = controlledKey;
        if (
            controlledValue !== undefined &&
            controlledKey !== lastRequested.current
        ) {
            lastRequested.current = controlledKey;
            syncing.current = true;
            try {
                service.send({ type: "VALUE.SET", value: controlledValue });
            } finally {
                syncing.current = false;
            }
        }
    }, [controlledKey, controlledValue, service]);
    const value = api.valueAsString.filter((iso, i) =>
        isCompleteDate(iso, api.value[i]),
    );
    const focused = service.state.matches("focused");
    const activeSegment = service.context.get("activeSegment");
    const digitBuffer = service.context.get("digitBuffer");
    const isRange = props.selectionMode === "range";
    const indexes = isRange ? ([0, 1] as const) : ([0] as const);
    const inputs = useRef(new Map<string, Focusable>());
    const invalid = props.error !== undefined || !!props.invalid;
    const {
        styles: s,
        selected,
        views: v,
    } = useComponentSlots<DateInputPart>(
        "dateInput",
        dateInputSelection({
            ...props,
            leadingIcon: isPresent(props.leadingIcon),
            trailingIcon: isPresent(props.trailingIcon),
            prefixText: isPresent(props.prefixText),
            suffixText: isPresent(props.suffixText),
        }),
        {
            focus: focused,
            focusVisible: focused,
            // Always filled, as the web's: the label stays floated over the placeholders.
            filled: true,
            invalid,
            disabled: props.disabled ?? false,
            ...(props.readOnly ? { readOnly: true } : {}),
        },
    );
    const id = (part: DateInputPart) =>
        partId(dateInputAnatomy, part, props.testId);
    const slot = nativeSlots(props);
    const focusAt = (
        groupIndex: number,
        order: readonly dateInput.EditableSegmentType[],
        kind: dateInput.EditableSegmentType,
        step: number,
    ) => {
        const next = order[order.indexOf(kind) + step];
        if (next) inputs.current.get(`${groupIndex}:${next}`)?.focus();
    };
    const onKey = (
        groupIndex: number,
        order: readonly dateInput.EditableSegmentType[],
        segment: dateInput.DateSegment,
        kind: dateInput.EditableSegmentType,
        shown: string,
        key: string,
    ): boolean => {
        switch (key) {
            case "Backspace":
                if (shown !== "") {
                    if (!props.disabled && !props.readOnly) {
                        service.send({
                            type: "SEGMENT.CLEAR",
                            index: groupIndex,
                            segmentType: kind,
                        });
                    }
                    return true;
                }
                focusAt(groupIndex, order, kind, -1);
                return true;
            case "Delete":
                if (shown !== "" && !props.disabled && !props.readOnly) {
                    service.send({
                        type: "SEGMENT.CLEAR",
                        index: groupIndex,
                        segmentType: kind,
                    });
                }
                return true;
            case "ArrowRight":
            case "ArrowLeft":
                focusAt(
                    groupIndex,
                    order,
                    kind,
                    (key === "ArrowRight") !== rtl ? 1 : -1,
                );
                return true;
            case "ArrowUp":
            case "ArrowDown":
                if (props.disabled || props.readOnly) return true;
                if (segment.isPlaceholder && kind !== "year") {
                    service.send({
                        type: "SEGMENT.SET_BOUND",
                        index: groupIndex,
                        segmentType: kind,
                        bound: key === "ArrowUp" ? "min" : "max",
                    });
                } else {
                    service.send({
                        type: "SEGMENT.STEP",
                        index: groupIndex,
                        segmentType: kind,
                        delta: key === "ArrowUp" ? 1 : -1,
                    });
                }
                return true;
        }
        return false;
    };
    const hint = dateFormatHint(locale, props.granularity, props.hourCycle);
    const selection = dateInputSelection({
        ...props,
        leadingIcon: isPresent(props.leadingIcon),
        trailingIcon: isPresent(props.trailingIcon),
        prefixText: isPresent(props.prefixText),
        suffixText: isPresent(props.suffixText),
    });
    const label = typeof props.label === "string" ? props.label : "Date";
    const icon = (part: "leadingIcon" | "trailingIcon", node: ReactNode) => {
        if (!isPresent(node)) return null;
        const Slot = v[part];
        const mirror =
            part === "leadingIcon"
                ? Boolean(props.mirrorLeadingIcon)
                : Boolean(props.mirrorTrailingIcon);
        return (
            <Slot.View
                {...slot.props(part)}
                {...(part === "trailingIcon" ? { pointerEvents: "none" } : {})}
                style={slot.style(part, withMirror(s[part], rtl && mirror))}
                testID={id(part)}
            >
                <IconSlot {...iconSlot(selected, part)} motion={s[part]}>
                    {node}
                </IconSlot>
            </Slot.View>
        );
    };
    const affix = (part: "prefixText" | "suffixText", node: ReactNode) => {
        if (!isPresent(node)) return null;
        const Slot = v[part];
        return (
            <Slot.Text
                {...slot.props(part)}
                selectable={false}
                style={slot.style(part, s[part])}
                testID={id(part)}
            >
                {node}
            </Slot.Text>
        );
    };
    return (
        <v.root.View
            {...slot.props("root")}
            role="dialog"
            aria-label={
                typeof props.headline === "string"
                    ? props.headline
                    : "Select date"
            }
            style={slot.style("root", s.root)}
            testID={id("root")}
        >
            <v.header.View
                {...slot.props("header")}
                style={slot.style("header", s.header)}
                testID={id("header")}
            >
                <v.headline.Text
                    {...slot.props("headline")}
                    style={slot.style("headline", s.headline)}
                    testID={id("headline")}
                >
                    {props.headline ?? "Select date"}
                </v.headline.Text>
                <v.selectedDate.Text
                    {...slot.props("selectedDate")}
                    style={slot.style("selectedDate", s.selectedDate)}
                    testID={id("selectedDate")}
                >
                    {selectedDateText(value, locale, { granularity: "day" }) ??
                        props.placeholder ??
                        "Enter date"}
                </v.selectedDate.Text>
                {props.onModeToggle ? (
                    <v.modeToggle.View
                        {...slot.props("modeToggle")}
                        style={slot.style("modeToggle", s.modeToggle)}
                        testID={id("modeToggle")}
                    >
                        <IconButton
                            aria-label={
                                props.modeToggleLabel ?? "Switch to calendar"
                            }
                            icon={<DateInputCalendarIcon />}
                            onPress={props.onModeToggle}
                        />
                    </v.modeToggle.View>
                ) : null}
                {(() => {
                    const selectedTime = selectedTimeText(value, locale, {
                        granularity: props.granularity,
                        hourCycle: props.hourCycle,
                    });
                    return selectedTime ? (
                        <v.selectedTime.Text
                            {...slot.props("selectedTime")}
                            style={slot.style("selectedTime", s.selectedTime)}
                            testID={id("selectedTime")}
                        >
                            {selectedTime}
                        </v.selectedTime.Text>
                    ) : null;
                })()}
            </v.header.View>
            <v.divider.View
                {...slot.props("divider")}
                style={slot.style("divider", s.divider)}
                testID={id("divider")}
            />
            {indexes.map((groupIndex) => {
                const groupSegments = api.getSegments({ index: groupIndex });
                const order = groupSegments.flatMap((segment) =>
                    segment.type === "literal" ||
                    segment.type === "timeZoneName"
                        ? []
                        : [segment.type],
                );
                const fieldLabel = isRange
                    ? groupIndex === 0
                        ? (props.label ?? "Start date")
                        : "End date"
                    : (props.label ?? "Date");
                const ariaLabel =
                    typeof fieldLabel === "string" ? fieldLabel : label;
                return (
                    <v.field.View
                        key={groupIndex}
                        {...slot.props("field")}
                        style={slot.style(
                            "field",
                            groupIndex > 0
                                ? [s.field, { paddingTop: 0 }]
                                : s.field,
                        )}
                        testID={id("field")}
                    >
                        <v.container.View
                            {...slot.props("container")}
                            style={slot.style("container", s.container)}
                            testID={id("container")}
                        >
                            {icon("leadingIcon", props.leadingIcon)}
                            {affix("prefixText", props.prefixText)}
                            <v.input.View
                                {...slot.props("input")}
                                role="group"
                                aria-label={ariaLabel}
                                style={slot.style("input", s.input)}
                                testID={id("input")}
                            >
                                {groupSegments.map((segment, index) => {
                                    if (
                                        segment.type === "literal" ||
                                        segment.type === "timeZoneName"
                                    ) {
                                        return (
                                            <Separator
                                                key={index}
                                                selection={selection}
                                                invalid={invalid}
                                                disabled={
                                                    props.disabled ?? false
                                                }
                                                readOnly={
                                                    props.readOnly ?? false
                                                }
                                                text={segment.text}
                                            />
                                        );
                                    }
                                    const kind = segment.type;
                                    const length = kind === "year" ? 4 : 2;
                                    const shown =
                                        activeSegment ===
                                            `${groupIndex}:${kind}` &&
                                        digitBuffer !== ""
                                            ? digitBuffer
                                            : segment.isPlaceholder
                                              ? ""
                                              : segment.text;
                                    return (
                                        <Segment
                                            key={kind}
                                            kind={kind}
                                            placeholder={segment.placeholder}
                                            length={length}
                                            text={shown}
                                            numericValue={
                                                segment.isPlaceholder
                                                    ? undefined
                                                    : segment.value
                                            }
                                            minValue={segment.minValue}
                                            maxValue={segment.maxValue}
                                            selection={selection}
                                            invalid={invalid}
                                            disabled={props.disabled ?? false}
                                            readOnly={props.readOnly ?? false}
                                            testID={id("segment")}
                                            slot={slot}
                                            inputRef={(input) => {
                                                const key = `${groupIndex}:${kind}`;
                                                if (input)
                                                    inputs.current.set(
                                                        key,
                                                        input,
                                                    );
                                                else inputs.current.delete(key);
                                            }}
                                            onText={(nextText) => {
                                                if (nextText === "") {
                                                    service.send({
                                                        type: "SEGMENT.CLEAR",
                                                        index: groupIndex,
                                                        segmentType: kind,
                                                    });
                                                    return;
                                                }
                                                const raw = nextText.startsWith(
                                                    shown,
                                                )
                                                    ? nextText.slice(
                                                          shown.length,
                                                      )
                                                    : nextText;
                                                if (kind === "dayPeriod") {
                                                    const lower =
                                                        raw.toLowerCase();
                                                    const dayPeriod =
                                                        lower.includes("p")
                                                            ? "PM"
                                                            : lower.includes(
                                                                    "a",
                                                                )
                                                              ? "AM"
                                                              : undefined;
                                                    if (dayPeriod) {
                                                        service.send({
                                                            type: "SEGMENT.SET_DAY_PERIOD",
                                                            index: groupIndex,
                                                            dayPeriod,
                                                        });
                                                    }
                                                    return;
                                                }
                                                const added = raw.replace(
                                                    /\D/g,
                                                    "",
                                                );
                                                if (added === "") return;
                                                if (
                                                    shown !== "" &&
                                                    !nextText.startsWith(shown)
                                                ) {
                                                    service.send({
                                                        type: "SEGMENT.CLEAR",
                                                        index: groupIndex,
                                                        segmentType: kind,
                                                    });
                                                }
                                                for (const digit of added) {
                                                    service.send({
                                                        type: "SEGMENT.TYPE_DIGIT",
                                                        index: groupIndex,
                                                        segmentType: kind,
                                                        digit,
                                                    });
                                                }
                                                const buffer =
                                                    service.context.get(
                                                        "digitBuffer",
                                                    );
                                                const partial =
                                                    service.context.get(
                                                        "partials",
                                                    )[groupIndex] ?? {};
                                                if (
                                                    dateInput.shouldAutoAdvance(
                                                        kind,
                                                        buffer,
                                                        partial,
                                                        api.hourCycle,
                                                    )
                                                ) {
                                                    focusAt(
                                                        groupIndex,
                                                        order,
                                                        kind,
                                                        1,
                                                    );
                                                }
                                            }}
                                            onKey={(key) =>
                                                onKey(
                                                    groupIndex,
                                                    order,
                                                    segment,
                                                    kind,
                                                    shown,
                                                    key,
                                                )
                                            }
                                            onFocus={(isFocused) => {
                                                if (isFocused) {
                                                    service.send({
                                                        type: "SEGMENT.FOCUS",
                                                        index: groupIndex,
                                                        segmentType: kind,
                                                    });
                                                } else {
                                                    service.send({
                                                        type: "SEGMENT.BLUR",
                                                    });
                                                }
                                            }}
                                        />
                                    );
                                })}
                            </v.input.View>
                            {affix("suffixText", props.suffixText)}
                            <v.label.Text
                                {...slot.props("label")}
                                selectable={false}
                                pointerEvents="none"
                                style={slot.style("label", s.label)}
                                testID={id("label")}
                            >
                                {fieldLabel}
                            </v.label.Text>
                            {icon("trailingIcon", props.trailingIcon)}
                        </v.container.View>
                        <v.supportingText.Text
                            {...slot.props("supportingText")}
                            style={slot.style(
                                "supportingText",
                                s.supportingText,
                            )}
                            testID={id("supportingText")}
                        >
                            {props.error ?? props.supportingText ?? hint}
                        </v.supportingText.Text>
                    </v.field.View>
                );
            })}
            <v.actions.View
                {...slot.props("actions")}
                style={slot.style("actions", s.actions)}
                testID={id("actions")}
            >
                <Button
                    {...props.cancelButtonProps}
                    variant="text"
                    label={props.cancelLabel ?? "Cancel"}
                    onPress={() => props.onCancel?.()}
                />
                <Button
                    {...props.confirmButtonProps}
                    variant="text"
                    label={props.confirmLabel ?? "OK"}
                    disabled={props.disabled || props.readOnly}
                    onPress={() => props.onConfirm?.(value)}
                />
            </v.actions.View>
        </v.root.View>
    );
}

/** Material's date input: `<DateInput locale="en-US" onConfirm={(value) => …} />`. */
export const DateInput = withEngine(DateInputImpl, "DateInput");
