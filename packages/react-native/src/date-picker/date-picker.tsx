// The modal date picker: a calendar in a dialog. Given a trigger (or `open`, `defaultOpen` or
// `onOpenChange`), it opens in a `Modal` over a scrim as the dialog does; without, it's the
// surface alone. The calendar holds a draft: OK commits it and closes, Cancel drops it. The view
// trigger switches between the month's days and the years.

import { datePickerAnatomy, datePickerOverlayAnatomy } from "@pureform/anatomy";
import type { PartName } from "@pureform/anatomy";
import {
    isCurrentCalendarPeriod,
    datePickerSelection,
    isPresent,
    partAsRoot,
    pickerLocale,
    pickerWeekStart,
    selectedDateText,
    calendarYears,
} from "@pureform/binding-core";
import type {
    CalendarInstances,
    DatePickerContentProps,
    DatePickerRootOwnProps,
} from "@pureform/binding-core";
import { useMachine } from "@pureform/fsm-react-native";
import * as datePicker from "@pureform/machines/date-picker";
import { useId, useMemo } from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { Button } from "../button/button";
import type { ButtonProps } from "../button/button";
import {
    CellList,
    DayGrid,
    gridSlide,
    monthTitle,
    startMonth,
} from "../calendar";
import { IconButton } from "../icon-button/icon-button";
import { useIcon } from "../icons";
import { ModalScrimLayer, ModalWindow, useModalOverlay } from "../modal";
import { withEngine } from "../parts";
import {
    useNativeScrimSlots,
    useNativeSlotReader,
    overlayKeys,
} from "../slot-props";
import type { InnerPropsOf, NativeSlotProps } from "../slot-props";
import { useComponentSlots } from "../styles";
import { partId } from "../text-input";
import { triggerButtonProps } from "../trigger-button";

type Part = PartName<typeof datePickerAnatomy>;

function DatePickerIcon(props: {
    readonly role: "edit" | "dropdown" | "prev" | "next";
    readonly semantic?: string;
    readonly fallback: string;
}): ReactNode {
    return useIcon("datePicker", props.role, {
        ...(props.semantic !== undefined ? { semantic: props.semantic } : {}),
        fallback: props.fallback,
    });
}
const KEYS = overlayKeys(datePickerOverlayAnatomy);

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

/** What each part renders as, for its keyed `style` and `slotProps`: the web's parts. */
export interface DatePickerHosts {
    readonly trigger: "Pressable";
    readonly content: "View";
    readonly header: "View";
    readonly headline: "Text";
    readonly selectedDate: "Text";
    readonly modeToggle: "View";
    readonly divider: "View";
    readonly controls: "View";
    readonly viewTrigger: "Pressable";
    readonly prev: "View";
    readonly next: "View";
    readonly actions: "View";
    readonly weekdays: "View";
    readonly weekday: "Text";
    readonly grid: "View";
    readonly week: "View";
    readonly yearList: "ScrollView";
    readonly cell: "View";
    readonly backdrop: "View";
}

/** The ready-made picker's props: Root's, its content, and `style` and `slotProps` keyed by part
 *  (and `cell` for each calendar cell; a cell, week or weekday also by copy,
 *  `CalendarInstances`). */
export interface DatePickerProps
    extends
        Omit<DatePickerRootOwnProps, "unstyled" | "restoreFocus">,
        DatePickerContentProps<ReactNode>,
        NativeSlotProps<DatePickerHosts, CalendarInstances> {
    /** The cancel button's `style`, `slotProps`, `tokens` and `testId`. */
    readonly cancelButtonProps?: InnerPropsOf<ButtonProps> | undefined;
    /** The confirm button's `style`, `slotProps`, `tokens` and `testId`. */
    readonly confirmButtonProps?: InnerPropsOf<ButtonProps> | undefined;
}

interface SurfaceProps extends DatePickerProps {
    readonly committed: readonly string[];
    readonly onCommit: (value: readonly string[]) => void;
    readonly onDismiss: () => void;
}

function SurfaceImpl(props: SurfaceProps): ReactNode {
    const nativeSlots = useNativeSlotReader("datePicker");
    const generatedId = useId();
    const locale = pickerLocale(props);
    const mode = props.selectionMode ?? "single";
    const committedDates = useMemo(
        () => parseDates(props.committed) ?? [],
        [props.committed],
    );
    const initialFocus = useMemo(
        () => datePicker.parse(startMonth(props.committed)),
        // eslint-disable-next-line react-hooks/exhaustive-deps -- initial focused month only
        [],
    );
    const min = useMemo(() => parseSingle(props.min), [props.min]);
    const max = useMemo(() => parseSingle(props.max), [props.max]);
    const service = useMachine(datePicker.machine, {
        id: generatedId,
        inline: true,
        closeOnSelect: false,
        locale,
        selectionMode: mode,
        defaultValue: committedDates,
        defaultFocusedValue: initialFocus,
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
    });
    const api = datePicker.connect(service);
    const draft = api.value.map(datePicker.toISO);
    const month = `${datePicker.toISO(api.focusedValue).slice(0, 7)}-01`;
    const view: "day" | "year" = api.view === "year" ? "year" : "day";
    const {
        styles: s,
        views: v,
        selected,
    } = useComponentSlots<Part>("datePicker", datePickerSelection(props));
    const id = (part: Part) =>
        partId(datePickerOverlayAnatomy, KEYS(part), props.testId);
    const slot = nativeSlots(props, KEYS);
    const year = api.focusedValue.year;
    const title = monthTitle(month, locale);
    const shownDate = selectedDateText(draft, locale);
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
                    {shownDate ?? props.placeholder ?? "Selected date"}
                </v.selectedDate.Text>
                {props.onModeToggle ? (
                    <v.modeToggle.View
                        {...slot.props("modeToggle")}
                        style={slot.style("modeToggle", s.modeToggle)}
                        testID={id("modeToggle")}
                    >
                        <IconButton
                            aria-label={
                                props.modeToggleLabel ?? "Switch to text input"
                            }
                            icon={<DatePickerIcon role="edit" fallback="✎" />}
                            onPress={props.onModeToggle}
                        />
                    </v.modeToggle.View>
                ) : null}
            </v.header.View>
            <v.divider.View
                {...slot.props("divider")}
                style={slot.style("divider", s.divider)}
                testID={id("divider")}
            />
            <v.controls.View
                {...slot.props("controls")}
                style={slot.style("controls", s.controls)}
                testID={id("controls")}
            >
                <v.viewTrigger.View
                    {...slot.props("viewTrigger")}
                    style={slot.style("viewTrigger", s.viewTrigger)}
                    testID={id("viewTrigger")}
                >
                    <Button
                        variant="text"
                        label={title}
                        secondaryIcon={
                            <View
                                style={
                                    view !== "day"
                                        ? { transform: [{ rotate: "180deg" }] }
                                        : undefined
                                }
                            >
                                <DatePickerIcon
                                    role="dropdown"
                                    semantic="dropDown"
                                    fallback="▾"
                                />
                            </View>
                        }
                        aria-label={
                            view === "day"
                                ? `${title}, choose year`
                                : `${title}, choose day`
                        }
                        disabled={props.disabled}
                        onLongPress={slot.on(
                            "viewTrigger",
                            "onLongPress",
                            undefined,
                        )}
                        onPress={slot.on("viewTrigger", "onPress", () =>
                            service.send({
                                type: "VIEW.SET",
                                view: view === "day" ? "year" : "day",
                            }),
                        )}
                    />
                </v.viewTrigger.View>
                {view === "day" ? (
                    <>
                        <v.prev.View
                            {...slot.props("prev")}
                            style={slot.style("prev", s.prev)}
                            testID={id("prev")}
                        >
                            <IconButton
                                aria-label="Previous month"
                                icon={
                                    <DatePickerIcon
                                        role="prev"
                                        semantic="chevronStart"
                                        fallback="‹"
                                    />
                                }
                                mirrorIcon
                                disabled={props.disabled}
                                onPress={() =>
                                    service.send({
                                        type: "VIEW.PREV",
                                        view: "day",
                                    })
                                }
                            />
                        </v.prev.View>
                        <v.next.View
                            {...slot.props("next")}
                            style={slot.style("next", s.next)}
                            testID={id("next")}
                        >
                            <IconButton
                                aria-label="Next month"
                                icon={
                                    <DatePickerIcon
                                        role="next"
                                        semantic="chevronEnd"
                                        fallback="›"
                                    />
                                }
                                mirrorIcon
                                disabled={props.disabled}
                                onPress={() =>
                                    service.send({
                                        type: "VIEW.NEXT",
                                        view: "day",
                                    })
                                }
                            />
                        </v.next.View>
                    </>
                ) : null}
            </v.controls.View>
            {view === "day" ? (
                <DayGrid
                    slots={{
                        styles: s,
                        views: v,
                        id,
                        slot,
                        slide: gridSlide(selected.transitions),
                    }}
                    month={month}
                    selected={draft}
                    mode={mode}
                    locale={locale}
                    firstDay={pickerWeekStart(props)}
                    min={props.min}
                    max={props.max}
                    isDateUnavailable={props.isDateUnavailable}
                    disabled={props.disabled || props.readOnly}
                    onChoose={(day) =>
                        service.send({
                            type: "DAY.SELECT",
                            value: datePicker.parse(day),
                        })
                    }
                />
            ) : (
                <CellList
                    slots={{ styles: s, views: v, id, slot }}
                    part="yearList"
                    view="year"
                    cells={calendarYears(year, props).map((each) => ({
                        key: each,
                        text: String(each),
                        selected: each === year,
                        current: isCurrentCalendarPeriod("year", each),
                        disabled: !!props.disabled,
                    }))}
                    onChoose={(each) => {
                        service.send({ type: "YEAR.SELECT", year: each });
                        service.send({ type: "VIEW.SET", view: "day" });
                    }}
                />
            )}
            <v.actions.View
                {...slot.props("actions")}
                style={slot.style("actions", s.actions)}
                testID={id("actions")}
            >
                <Button
                    {...props.cancelButtonProps}
                    variant="text"
                    label={props.cancelLabel ?? "Cancel"}
                    onPress={() => {
                        service.send({
                            type: "VALUE.SET",
                            value: committedDates,
                        });
                        props.onDismiss();
                    }}
                />
                <Button
                    {...props.confirmButtonProps}
                    variant="text"
                    label={props.confirmLabel ?? "OK"}
                    disabled={props.disabled || props.readOnly}
                    onPress={() => props.onCommit(draft)}
                />
            </v.actions.View>
        </v.root.View>
    );
}

const Surface = withEngine(SurfaceImpl, "DatePickerSurface");

function useValue(props: DatePickerProps) {
    const generatedId = useId();
    const controlledValue = useMemo(
        () => parseDates(props.value),
        [props.value],
    );
    const defaultValue = useMemo(
        () => parseDates(props.defaultValue),
        [props.defaultValue],
    );
    const service = useMachine(datePicker.machine, {
        id: generatedId,
        inline: true,
        locale: pickerLocale(props),
        selectionMode: props.selectionMode ?? "single",
        ...(controlledValue !== undefined ? { value: controlledValue } : {}),
        ...(defaultValue !== undefined ? { defaultValue } : {}),
        onValueChange: (details) =>
            props.onValueChange?.({
                value: details.value.map(datePicker.toISO),
            }),
    });
    const api = datePicker.connect(service);
    return [
        api.value.map(datePicker.toISO),
        (next: readonly string[]) =>
            service.send({
                type: "VALUE.SET",
                value: parseDates(next) ?? [],
            }),
    ] as const;
}

function StandaloneDatePicker(props: DatePickerProps): ReactNode {
    const [value, setValue] = useValue(props);
    return (
        <Surface
            {...props}
            committed={value}
            onCommit={setValue}
            onDismiss={() => {}}
        />
    );
}

function ModalDatePicker(props: DatePickerProps): ReactNode {
    const nativeSlots = useNativeSlotReader("datePicker");
    const scrimSlots = useNativeScrimSlots("datePicker");
    const [value, setValue] = useValue(props);
    const { open, presence, close, show } = useModalOverlay(
        "DatePicker",
        props,
    );
    const given = {
        disabled: props.disabled,
        onPress: show,
        "aria-haspopup": "dialog" as const,
        "aria-expanded": open,
    };
    return (
        <>
            {!isPresent(props.trigger) ? null : typeof props.trigger ===
              "function" ? (
                props.trigger(given)
            ) : (
                <Button
                    {...triggerButtonProps(nativeSlots(props, KEYS), undefined)}
                    label={props.trigger}
                    {...given}
                    testId={{
                        root: partId(
                            datePickerOverlayAnatomy,
                            "trigger",
                            props.testId,
                        ),
                    }}
                />
            )}
            <ModalWindow
                visible={presence.present}
                label={
                    typeof props.headline === "string"
                        ? props.headline
                        : "Select date"
                }
            >
                <ModalScrimLayer
                    scrimTestId={partAsRoot<string>(props.testId, "backdrop")}
                    scrimSlot={scrimSlots(props)}
                    open={open}
                    presence={presence}
                    onPressOutside={
                        (props.closeOnInteractOutside ?? true)
                            ? close
                            : undefined
                    }
                    positionerStyle={styles.positioner}
                >
                    <Surface
                        {...props}
                        committed={value}
                        onCommit={(next) => {
                            setValue(next);
                            close();
                        }}
                        onDismiss={close}
                    />
                </ModalScrimLayer>
            </ModalWindow>
        </>
    );
}

// Centers the picker, as the dialog's positioner does.
const styles = StyleSheet.create({
    positioner: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
    },
});

/** Material's modal date picker:
 *  `<DatePicker trigger="Pick a date" locale="en-GB" onValueChange={({ value }) => …} />`.
 *  Without a trigger, `open`, `defaultOpen` or `onOpenChange`, its surface alone. */
export function DatePicker(props: DatePickerProps): ReactNode {
    return props.trigger === undefined &&
        props.open === undefined &&
        props.onOpenChange === undefined &&
        props.defaultOpen === undefined ? (
        <StandaloneDatePicker {...props} />
    ) : (
        <ModalDatePicker {...props} />
    );
}
