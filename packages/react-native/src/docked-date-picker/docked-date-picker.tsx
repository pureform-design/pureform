// The docked date picker: a text field holding the date as the locale writes it, whose trailing
// calendar button opens a calendar under it, over the page through the portal host. Typed text
// becomes the date once the field loses focus or is submitted; choosing a day sets it and, by
// default, closes the calendar, as do a press outside, the back button, and Escape. The month and
// year buttons switch the calendar to a list of months or years.

import { dockedDatePickerAnatomy } from "@pureform/anatomy";
import type { PartName, TestIdOverride } from "@pureform/anatomy";
import {
    dateFormatHint,
    dockedDatePickerSelection,
    monthName,
    isPresent,
    isCurrentCalendarPeriod,
    pickerLocale,
    pickerWeekStart,
    calendarYears,
} from "@pureform/binding-core";
import type {
    CalendarInstances,
    DockedDatePickerContentProps,
    DockedDatePickerRootOwnProps,
} from "@pureform/binding-core";
import { useMachine } from "@pureform/fsm-react-native";
import * as datePicker from "@pureform/machines/date-picker";
import { memo, useEffect, useId, useMemo, useRef } from "react";
import type { ComponentRef, ReactNode } from "react";
import { Pressable, View } from "react-native";

import { Button } from "../button/button";
import { CellList, DayGrid, gridSlide } from "../calendar";
import { IconButton } from "../icon-button/icon-button";
import { useIcon } from "../icons";
import { Anchored, useFieldPopup } from "../overlay";
import { useStableCallback } from "../parts";
import { Portal } from "../portal";
import { useEngine } from "../provider";
import { resolveText } from "../resolve-text";
import { useNativeSlotReader } from "../slot-props";
import type { NativeSlotProps } from "../slot-props";
import { useComponentSlots } from "../styles";
import { Field, partId } from "../text-input";

type Part = PartName<typeof dockedDatePickerAnatomy>;

const POSITIONING = {} as const;
const POPUP_ORIGIN = { transformOrigin: "top left" } as const;

function DockedDatePickerIcon(props: {
    readonly role: "calendar" | "dropdown" | "prev" | "next";
    readonly semantic?: string;
    readonly fallback: string;
}): ReactNode {
    return useIcon("dockedDatePicker", props.role, {
        ...(props.semantic !== undefined ? { semantic: props.semantic } : {}),
        fallback: props.fallback,
    });
}

const parseDates = (
    values: readonly string[] | undefined,
): readonly datePicker.DateValue[] | undefined => {
    if (values === undefined) return undefined;
    const result: datePicker.DateValue[] = [];
    for (const value of values) {
        try {
            result.push(datePicker.parse(value));
        } catch {
            // Ignore unparseable ISO strings.
        }
    }
    return result;
};

const parseSingle = (
    value: string | undefined,
): datePicker.DateValue | undefined => {
    if (!value) return undefined;
    try {
        return datePicker.parse(value);
    } catch {
        return undefined;
    }
};

/** What each part renders as, for its keyed `style` and `slotProps`. */
export interface DockedDatePickerHosts {
    readonly root: "View";
    readonly container: "View";
    readonly leadingIcon: "View";
    readonly prefixText: "Text";
    readonly input: "TextInput";
    readonly suffixText: "Text";
    readonly label: "Text";
    readonly trailingIcon: "View";
    readonly trigger: "Pressable";
    readonly supportingText: "Text";
    readonly content: "View";
    readonly controls: "View";
    readonly actions: "View";
    readonly prev: "Pressable";
    readonly monthButton: "Pressable";
    readonly next: "Pressable";
    readonly yearButton: "Pressable";
    readonly weekdays: "View";
    readonly weekday: "Text";
    readonly grid: "View";
    readonly week: "View";
    readonly monthList: "ScrollView";
    readonly yearList: "ScrollView";
    readonly cell: "View";
}

/** The ready-made picker's props: Root's, its content, and `style` and `slotProps` keyed by part
 *  (and `cell` for each calendar cell; a cell, week or weekday also by copy,
 *  `CalendarInstances`). */
export interface DockedDatePickerProps
    extends
        Omit<
            DockedDatePickerRootOwnProps,
            "unstyled" | "leadingIcon" | "prefixText" | "suffixText" | "testId"
        >,
        DockedDatePickerContentProps<ReactNode>,
        NativeSlotProps<DockedDatePickerHosts, CalendarInstances> {
    /** Native overlays a separate Pressable over trailingIcon; it has its own trigger ID. */
    readonly testId?: TestIdOverride<
        PartName<typeof dockedDatePickerAnatomy> | "trigger"
    >;
}

type CalendarView = "day" | "month" | "year";

const Popup = memo(function Popup(props: {
    readonly pickerProps: DockedDatePickerProps;
    readonly send: datePicker.Service["send"];
    readonly view: CalendarView;
    readonly year: number;
    readonly monthNumber: number;
    readonly month: string;
    readonly value: readonly string[];
}): ReactNode {
    const nativeSlots = useNativeSlotReader("dockedDatePicker");
    const { pickerProps, send, view, year, monthNumber, month, value } = props;
    const locale = pickerLocale(pickerProps);
    const {
        styles: s,
        views: v,
        selected,
    } = useComponentSlots<Part>(
        "dockedDatePicker",
        dockedDatePickerSelection({
            ...pickerProps,
            leadingIcon: isPresent(pickerProps.leadingIcon),
            prefixText: isPresent(pickerProps.prefixText),
            suffixText: isPresent(pickerProps.suffixText),
        }),
    );
    const id = (part: Part) =>
        partId(dockedDatePickerAnatomy, part, pickerProps.testId);
    const slot = nativeSlots(pickerProps);
    const slots = {
        styles: s,
        views: v,
        id,
        slot,
        slide: gridSlide(selected.transitions),
    };
    const toggle = (
        part: "monthButton" | "yearButton",
        target: CalendarView,
        text: string,
    ) => {
        const Slot = v[part];
        return (
            <Slot.View
                {...slot.props(part)}
                style={slot.style(part, s[part])}
                testID={id(part)}
            >
                <Button
                    variant="text"
                    label={text}
                    secondaryIcon={
                        <View
                            style={
                                view === target
                                    ? { transform: [{ rotate: "180deg" }] }
                                    : undefined
                            }
                        >
                            <DockedDatePickerIcon
                                role="dropdown"
                                semantic="dropDown"
                                fallback="▾"
                            />
                        </View>
                    }
                    aria-expanded={view === target}
                    disabled={pickerProps.disabled}
                    onLongPress={slot.on(part, "onLongPress", undefined)}
                    onPress={slot.on(part, "onPress", () =>
                        send({
                            type: "VIEW.SET",
                            view: view === target ? "day" : target,
                        }),
                    )}
                />
            </Slot.View>
        );
    };
    const arrow = (
        part: "prev" | "next",
        label: string,
        unit: "day" | "month",
        withId: boolean,
    ) => {
        const Slot = v[part];
        return (
            <Slot.View
                style={s[part]}
                {...(withId ? { testID: id(part) } : {})}
            >
                <IconButton
                    aria-label={label}
                    icon={
                        <DockedDatePickerIcon
                            role={part}
                            semantic={
                                part === "prev" ? "chevronStart" : "chevronEnd"
                            }
                            fallback={part === "prev" ? "‹" : "›"}
                        />
                    }
                    mirrorIcon
                    disabled={pickerProps.disabled || view !== "day"}
                    onPress={() =>
                        send({
                            type: part === "prev" ? "VIEW.PREV" : "VIEW.NEXT",
                            view: unit,
                        })
                    }
                />
            </Slot.View>
        );
    };
    return (
        <v.content.View
            {...slot.props("content")}
            role="dialog"
            aria-label={
                typeof pickerProps.label === "string" && pickerProps.label
                    ? pickerProps.label
                    : "Calendar"
            }
            style={slot.style("content", s.content)}
            testID={id("content")}
        >
            <v.controls.View
                {...slot.props("controls")}
                style={slot.style("controls", s.controls)}
                testID={id("controls")}
            >
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                    {arrow("prev", "Previous month", "day", true)}
                    {toggle(
                        "monthButton",
                        "month",
                        monthName(locale, monthNumber, pickerProps.monthFormat),
                    )}
                    {arrow("next", "Next month", "day", true)}
                </View>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                    {arrow("prev", "Previous year", "month", false)}
                    {toggle("yearButton", "year", String(year))}
                    {arrow("next", "Next year", "month", false)}
                </View>
            </v.controls.View>
            {view === "day" ? (
                <DayGrid
                    slots={slots}
                    month={month}
                    selected={value}
                    mode={pickerProps.selectionMode ?? "single"}
                    locale={locale}
                    firstDay={pickerWeekStart(pickerProps)}
                    min={pickerProps.min}
                    max={pickerProps.max}
                    isDateUnavailable={pickerProps.isDateUnavailable}
                    disabled={pickerProps.disabled || pickerProps.readOnly}
                    onChoose={(day) =>
                        send({
                            type: "DAY.SELECT",
                            value: datePicker.parse(day),
                        })
                    }
                />
            ) : view === "month" ? (
                <CellList
                    slots={slots}
                    part="monthList"
                    view="month"
                    cells={Array.from({ length: 12 }, (_, index) => ({
                        key: index + 1,
                        text: monthName(
                            locale,
                            index + 1,
                            pickerProps.monthFormat,
                        ),
                        selected: index + 1 === monthNumber,
                        current: isCurrentCalendarPeriod(
                            "month",
                            year,
                            index + 1,
                        ),
                        disabled: !!pickerProps.disabled,
                    }))}
                    onChoose={(chosen) =>
                        send({ type: "MONTH.SELECT", month: chosen })
                    }
                />
            ) : (
                <CellList
                    slots={slots}
                    part="yearList"
                    view="year"
                    cells={calendarYears(year, pickerProps).map((each) => ({
                        key: each,
                        text: String(each),
                        selected: each === year,
                        current: isCurrentCalendarPeriod("year", each),
                        disabled: !!pickerProps.disabled,
                    }))}
                    onChoose={(chosen) => {
                        send({ type: "YEAR.SELECT", year: chosen });
                        send({ type: "VIEW.SET", view: "day" });
                    }}
                />
            )}
            {isPresent(pickerProps.actions) ? (
                <v.actions.View
                    {...slot.props("actions")}
                    style={slot.style("actions", s.actions)}
                    testID={id("actions")}
                >
                    {resolveText(pickerProps.actions, v.actions, s.actions)}
                </v.actions.View>
            ) : null}
        </v.content.View>
    );
});

/** Material's docked date picker:
 *  `<DockedDatePicker label="Date" locale="en-US" onValueChange={({ value }) => …} />`. */
export function DockedDatePicker(props: DockedDatePickerProps): ReactNode {
    const nativeSlots = useNativeSlotReader("dockedDatePicker");
    const generatedId = useId();
    const locale = pickerLocale(props);
    const mode = props.selectionMode ?? "single";
    const controlledValue = useMemo(
        () => parseDates(props.value),
        [props.value],
    );
    const defaultValue = useMemo(
        () => parseDates(props.defaultValue),
        [props.defaultValue],
    );
    const initialFocused = controlledValue?.[0] ?? defaultValue?.[0];
    const min = useMemo(() => parseSingle(props.min), [props.min]);
    const max = useMemo(() => parseSingle(props.max), [props.max]);
    const service = useMachine(datePicker.machine, {
        id: generatedId,
        locale,
        selectionMode: mode,
        closeOnSelect: props.closeOnSelect ?? true,
        preserveInvalidInput: props.preserveInvalidInput ?? false,
        ...(controlledValue !== undefined ? { value: controlledValue } : {}),
        ...(defaultValue !== undefined ? { defaultValue } : {}),
        ...(initialFocused !== undefined
            ? { defaultFocusedValue: initialFocused }
            : {}),
        ...(props.open !== undefined ? { open: props.open } : {}),
        ...(props.defaultOpen !== undefined
            ? { defaultOpen: props.defaultOpen }
            : {}),
        ...(min !== undefined ? { min } : {}),
        ...(max !== undefined ? { max } : {}),
        ...(props.isDateUnavailable !== undefined
            ? {
                  isDateUnavailable: (date) =>
                      props.isDateUnavailable!(datePicker.toISO(date)),
              }
            : {}),
        disabled: props.disabled ?? false,
        readOnly: props.readOnly ?? false,
        onValueChange: (details) =>
            props.onValueChange?.({
                value: details.value.map(datePicker.toISO),
            }),
        onOpenChange: (details) => props.onOpenChange?.(details),
        onInvalidInput: (details) => props.onInvalidInput?.(details),
        onInputValueChange: (details) => props.onInputValueChange?.(details),
    });
    const api = datePicker.connect(service);
    const valueIso = api.value.map(datePicker.toISO);
    const valueKey = valueIso.join(",");
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- keyed on the ISO date list so placement updates don't re-render the calendar grid
    const value = useMemo(() => valueIso, [valueKey]);
    const focusedMonth = `${datePicker.toISO(api.focusedValue).slice(0, 7)}-01`;
    const focusedYear = api.focusedValue.year;
    const focusedMonthNumber = api.focusedValue.month;
    const calendarView: CalendarView = api.view;
    const prevOpen = useRef(api.open);
    useEffect(() => {
        const wasOpen = prevOpen.current;
        prevOpen.current = api.open;
        if (
            !wasOpen &&
            api.open &&
            api.value[0] &&
            datePicker.toISO(api.focusedValue) !==
                datePicker.toISO(api.value[0])
        ) {
            api.setFocusedValue(api.value[0]);
        }
    }, [api.open, api.value, api.focusedValue, api]);
    const disabled = props.disabled || props.readOnly;
    const shownText = api.valueAsString[0] ?? "";
    const prevShown = useRef(shownText);
    useEffect(() => {
        if (prevShown.current === shownText) return;
        prevShown.current = shownText;
        service.send({ type: "INPUT.SYNC", value: shownText });
    }, [shownText, service]);
    const open = api.open;
    const setOpen = (next: boolean) => {
        if (
            next &&
            api.value[0] &&
            datePicker.toISO(api.focusedValue) !==
                datePicker.toISO(api.value[0])
        ) {
            api.setFocusedValue(api.value[0]);
        }
        service.send({ type: next ? "OPEN" : "CLOSE" });
    };
    const engine = useEngine();
    const { presence, container, anchor, onPlaced, show, close, trigger } =
        useFieldPopup(open, setOpen);
    const commitText = () => service.send({ type: "INPUT.COMMIT" });
    const send = useStableCallback(
        (event: Parameters<datePicker.Service["send"]>[0]) =>
            service.send(event),
    );
    const slot = nativeSlots(props);
    const rootRef = useRef<ComponentRef<typeof View>>(null);
    return (
        <View ref={rootRef}>
            <Field
                {...(props.label === undefined ? {} : { label: props.label })}
                {...(props.leadingIcon === undefined
                    ? {}
                    : { leadingIcon: props.leadingIcon })}
                {...(props.prefixText === undefined
                    ? {}
                    : { prefixText: props.prefixText })}
                {...(props.suffixText === undefined
                    ? {}
                    : { suffixText: props.suffixText })}
                supportingText={
                    props.error ??
                    props.supportingText ??
                    dateFormatHint(locale)
                }
                invalid={props.error !== undefined || props.invalid}
                disabled={props.disabled}
                readOnly={props.readOnly}
                name="dockedDatePicker"
                style={props.style}
                slotProps={props.slotProps}
                selection={dockedDatePickerSelection({
                    ...props,
                    leadingIcon: isPresent(props.leadingIcon),
                    prefixText: isPresent(props.prefixText),
                    suffixText: isPresent(props.suffixText),
                })}
                testId={(part) =>
                    partId(dockedDatePickerAnatomy, part, props.testId)
                }
                trailingIcon={
                    <DockedDatePickerIcon role="calendar" fallback="📅" />
                }
                inputProps={{
                    onBlur: commitText,
                    onSubmitEditing: commitText,
                    placeholder: dateFormatHint(locale),
                    inputMode: "numeric",
                }}
                value={disabled ? shownText : service.context.get("inputValue")}
                onValueChange={(details) =>
                    service.send({ type: "INPUT.CHANGE", value: details.value })
                }
                expanded={open}
                container={container}
            />
            {/* The calendar button, over the field's trailing icon (which takes no presses). */}
            <Pressable
                {...slot.props("trigger")}
                role="button"
                aria-label={props.triggerLabel ?? "Open calendar"}
                aria-expanded={open}
                aria-haspopup="dialog"
                disabled={disabled}
                onLayout={trigger.onLayout}
                onPress={slot.on("trigger", "onPress", () =>
                    open ? close() : show(),
                )}
                style={slot.style("trigger", trigger.style)}
                testID={
                    typeof props.testId === "string"
                        ? `${props.testId}-trigger`
                        : (props.testId?.trigger ??
                          "pf-docked-date-picker-trigger")
                }
            />
            {presence.present && anchor ? (
                <Portal layer="menu">
                    <Anchored
                        anchor={anchor}
                        positioning={POSITIONING}
                        placement="bottom-start"
                        gutter={0}
                        onPressOutside={close}
                        exclude={() => rootRef.current}
                        onPlaced={onPlaced}
                    >
                        {(placed) => (
                            <engine.View
                                {...presence.props}
                                style={{
                                    pointerEvents: open ? "auto" : "none",
                                    ...(placed
                                        ? {
                                              transformOrigin:
                                                  placed.transformOrigin,
                                          }
                                        : POPUP_ORIGIN),
                                    ...presence.style,
                                }}
                            >
                                <Popup
                                    pickerProps={props}
                                    send={send}
                                    view={calendarView}
                                    year={focusedYear}
                                    monthNumber={focusedMonthNumber}
                                    month={focusedMonth}
                                    value={value}
                                />
                            </engine.View>
                        )}
                    </Anchored>
                </Portal>
            ) : null}
        </View>
    );
}
