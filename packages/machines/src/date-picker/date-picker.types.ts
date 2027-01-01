import type {
    CalendarDate,
    CalendarDateTime,
    DateValue,
    ZonedDateTime,
} from "@internationalized/date";
import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export type { CalendarDate, CalendarDateTime, DateValue, ZonedDateTime };

export type DateView = "day" | "month" | "year";
export type SelectionMode = "single" | "range" | "multiple";
export type InvalidInputReason = "format" | "range" | "unavailable";

export type DateRangePreset =
    | "thisWeek"
    | "lastWeek"
    | "thisMonth"
    | "lastMonth"
    | "thisQuarter"
    | "lastQuarter"
    | "thisYear"
    | "lastYear"
    | "last3Days"
    | "last7Days"
    | "last14Days"
    | "last30Days"
    | "last90Days";

export interface TimeValue {
    readonly hour: number;
    readonly minute: number;
    readonly second?: number | undefined;
    readonly millisecond?: number | undefined;
}

export interface VisibleRangeText {
    readonly start: string;
    readonly end: string;
    readonly formatted: string;
}

export interface DatePickerOffset {
    readonly weeks: readonly (readonly DateValue[])[];
    readonly visibleRange: {
        readonly start: DateValue;
        readonly end: DateValue;
    };
    readonly visibleRangeText: VisibleRangeText;
}

export interface InvalidInputDetails {
    readonly inputValue: string;
    readonly reason: InvalidInputReason;
    readonly index?: number | undefined;
}

export interface InputValueChangeDetails {
    readonly inputValue: string;
    readonly index?: number | undefined;
}

export interface ValueChangeDetails {
    readonly value: readonly DateValue[];
    readonly valueAsString: readonly string[];
    readonly view: DateView;
}

export interface ViewChangeDetails {
    readonly view: DateView;
}

export interface OpenChangeDetails {
    readonly open: boolean;
}

export interface FocusChangeDetails {
    readonly focusedValue: DateValue;
    readonly view: DateView;
    readonly value: readonly DateValue[];
}

export interface WeekDay {
    readonly value: DateValue;
    readonly short: string;
    readonly long: string;
    readonly narrow: string;
}

export interface InputProps {
    readonly index?: number | undefined;
    readonly fixOnBlur?: boolean | undefined;
}

export interface PresetTriggerProps {
    readonly value: readonly DateValue[] | DateRangePreset;
}

export interface TableProps {
    readonly view?: DateView | undefined;
    readonly columns?: number | undefined;
    readonly id?: string | undefined;
}

export interface ViewProps {
    readonly view?: DateView | undefined;
}

export interface DayTableCellProps {
    readonly value: DateValue;
    readonly disabled?: boolean | undefined;
    readonly visibleRange?: { start: DateValue; end: DateValue } | undefined;
}

export interface DayTableCellState {
    readonly invalid: boolean;
    readonly disabled: boolean;
    readonly selected: boolean;
    readonly unavailable: boolean;
    readonly outsideRange: boolean;
    readonly inRange: boolean;
    readonly firstInRange: boolean;
    readonly lastInRange: boolean;
    readonly inHoveredRange: boolean;
    readonly firstInHoveredRange: boolean;
    readonly lastInHoveredRange: boolean;
    readonly today: boolean;
    readonly weekend: boolean;
    readonly formattedDate: string;
    readonly focused: boolean;
    readonly ariaLabel: string;
    readonly selectable: boolean;
}

export interface TableCellProps {
    readonly value: number;
    readonly disabled?: boolean | undefined;
    readonly columns?: number | undefined;
}

export interface TableCellState {
    readonly focused: boolean;
    readonly selectable: boolean;
    readonly selected: boolean;
    readonly valueText: string;
    readonly disabled: boolean;
    readonly value: DateValue;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly label?: string | undefined;
    readonly control?: string | undefined;
    readonly input?: string | undefined;
    readonly trigger?: string | undefined;
    readonly clearTrigger?: string | undefined;
    readonly positioner?: string | undefined;
    readonly content?: string | undefined;
    readonly monthSelect?: string | undefined;
    readonly yearSelect?: string | undefined;
}

export interface IntlTranslations {
    readonly dayCell?: ((state: DayTableCellState) => string) | undefined;
    readonly nextTrigger?: ((view: DateView) => string) | undefined;
    readonly prevTrigger?: ((view: DateView) => string) | undefined;
    readonly viewTrigger?: ((view: DateView) => string) | undefined;
    readonly presetTrigger?: ((value: readonly string[]) => string) | undefined;
    readonly clearTrigger?: string | undefined;
    readonly trigger?: ((open: boolean) => string) | undefined;
    readonly content?: string | undefined;
    readonly monthSelect?: string | undefined;
    readonly yearSelect?: string | undefined;
    readonly announcement?:
        | ((details: {
              readonly view: DateView;
              readonly visibleRangeText: VisibleRangeText;
              readonly value: readonly DateValue[];
          }) => string)
        | undefined;
}

export interface LocaleDetails {
    readonly locale: string;
    readonly timeZone: string;
}

export type DatePickerProps = {
    readonly id: string;
    readonly dir?: "ltr" | "rtl" | undefined;
    readonly ids?: ElementIds | undefined;
    readonly translations?: IntlTranslations | undefined;
    readonly locale?: string | undefined;
    readonly timeZone?: string | undefined;
    readonly startOfWeek?: number | undefined;
    readonly fixedWeeks?: boolean | undefined;
    readonly numOfMonths?: number | undefined;
    readonly showWeekNumbers?: boolean | undefined;
    readonly selectionMode?: SelectionMode | undefined;
    readonly maxSelectedDates?: number | undefined;
    readonly outsideDaySelectable?: boolean | undefined;
    readonly minView?: DateView | undefined;
    readonly maxView?: DateView | undefined;
    readonly fixOnBlur?: boolean | undefined;
    readonly format?:
        | ((date: DateValue, details: LocaleDetails) => string)
        | undefined;
    readonly parse?:
        | ((value: string, details: LocaleDetails) => DateValue | undefined)
        | undefined;
    readonly name?: string | undefined;
    readonly form?: string | undefined;
    readonly placeholder?: string | undefined;
    readonly inline?: boolean | undefined;
    readonly closeOnSelect?: boolean | undefined;
    readonly preserveInvalidInput?: boolean | undefined;
    readonly min?: DateValue | undefined;
    readonly max?: DateValue | undefined;
    readonly isDateUnavailable?: ((date: DateValue) => boolean) | undefined;
    readonly value?: readonly DateValue[] | undefined;
    readonly defaultValue?: readonly DateValue[] | undefined;
    readonly focusedValue?: DateValue | undefined;
    readonly defaultFocusedValue?: DateValue | undefined;
    readonly view?: DateView | undefined;
    readonly defaultView?: DateView | undefined;
    readonly open?: boolean | undefined;
    readonly defaultOpen?: boolean | undefined;
    readonly disabled?: boolean | undefined;
    readonly readOnly?: boolean | undefined;
    readonly required?: boolean | undefined;
    readonly invalid?: boolean | undefined;
    readonly onValueChange?:
        | ((details: ValueChangeDetails) => void)
        | undefined;
    readonly onViewChange?: ((details: ViewChangeDetails) => void) | undefined;
    readonly onOpenChange?: ((details: OpenChangeDetails) => void) | undefined;
    readonly onFocusChange?:
        | ((details: FocusChangeDetails) => void)
        | undefined;
    readonly onInvalidInput?:
        | ((details: InvalidInputDetails) => void)
        | undefined;
    readonly onInputValueChange?:
        | ((details: InputValueChangeDetails) => void)
        | undefined;
};

export type DatePickerContext = {
    open: boolean;
    view: DateView;
    value: readonly DateValue[];
    focusedValue: DateValue;
    startValue: DateValue;
    hoveredValue: DateValue | null;
    inputValue: string;
    inputValues: readonly string[];
    fieldsetDisabled: boolean;
};

export type DatePickerRefs = {
    initialValue: readonly DateValue[];
    restoreFocusOnClose: boolean;
    preservedInvalidInput: boolean;
};

export type DatePickerState = "closed" | "open";

export type DatePickerEvent =
    | { type: "OPEN" }
    | { type: "CLOSE"; restoreFocus?: boolean | undefined }
    | { type: "TOGGLE" }
    | { type: "VIEW.SET"; view: DateView }
    | { type: "VIEW.PREV"; view?: DateView | undefined }
    | { type: "VIEW.NEXT"; view?: DateView | undefined }
    | { type: "FOCUS.SET"; value: DateValue }
    | { type: "HOVER.SET"; value: DateValue | null }
    | { type: "DAY.SELECT"; value: DateValue }
    | { type: "TODAY.SELECT" }
    | { type: "TIME.SET"; time: TimeValue; index?: number | undefined }
    | { type: "MONTH.SELECT"; month: number }
    | { type: "YEAR.SELECT"; year: number }
    | { type: "VALUE.SET"; value: readonly DateValue[] }
    | { type: "INPUT.CHANGE"; value: string; index?: number | undefined }
    | { type: "INPUT.SYNC"; value: string; index?: number | undefined }
    | {
          type: "INPUT.COMMIT";
          index?: number | undefined;
          fixOnBlur?: boolean | undefined;
      }
    | { type: "FIELDSET.DISABLED_CHANGE"; disabled: boolean }
    | { type: "FORM.RESET" };

export interface DatePickerSchema extends MachineSchema {
    state: DatePickerState;
    props: DatePickerProps;
    context: DatePickerContext;
    refs: DatePickerRefs;
    event: DatePickerEvent;
    action: string;
    guard: string;
    effect: string;
}

export type DatePickerMachine = Machine<DatePickerSchema>;
export type DatePickerService = Service<DatePickerSchema>;

export interface DatePickerApi {
    readonly open: boolean;
    readonly view: DateView;
    readonly value: readonly DateValue[];
    readonly valueAsString: readonly string[];
    readonly focusedValue: DateValue;
    readonly hoveredValue: DateValue | null;
    readonly visibleRange: {
        readonly start: DateValue;
        readonly end: DateValue;
    };
    readonly visibleRangeText: VisibleRangeText;
    readonly announcement: string;
    readonly showWeekNumbers: boolean;
    readonly numOfMonths: number;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly required: boolean;
    readonly invalid: boolean;
    readonly dir: "ltr" | "rtl";
    readonly locale: string;
    readonly selectionMode: SelectionMode;
    readonly rootId: string;
    readonly labelId: string;
    readonly controlId: string;
    readonly inputId: string;
    readonly triggerId: string;
    readonly clearTriggerId: string;
    readonly positionerId: string;
    readonly contentId: string;
    readonly monthSelectId: string;
    readonly yearSelectId: string;
    readonly weekDays: readonly WeekDay[];
    readonly weeks: readonly (readonly DateValue[])[];
    readonly format: (
        date: DateValue,
        opts?: Intl.DateTimeFormatOptions,
    ) => string;
    readonly setOpen: (open: boolean) => void;
    readonly setValue: (value: readonly DateValue[]) => void;
    readonly clearValue: () => void;
    readonly selectToday: () => void;
    readonly setTime: (time: TimeValue, index?: number) => void;
    readonly setFocusedValue: (value: DateValue) => void;
    readonly setView: (view: DateView) => void;
    readonly getOffset: (duration: {
        months?: number;
        years?: number;
    }) => DatePickerOffset;
    readonly getMonthWeeks: (
        from?: DateValue,
    ) => readonly (readonly DateValue[])[];
    readonly getWeekNumber: (week: readonly DateValue[]) => number;
    readonly getRangePresetValue: (
        preset: DateRangePreset,
    ) => readonly DateValue[];
    readonly getDayTableCellState: (
        props: DayTableCellProps,
    ) => DayTableCellState;
    readonly getMonthTableCellState: (props: TableCellProps) => TableCellState;
    readonly getYearTableCellState: (props: TableCellProps) => TableCellState;
    readonly getMonths: (props?: {
        format?: "short" | "long" | "narrow";
    }) => { value: number; label: string }[];
    readonly getYears: () => { value: number; label: string }[];
    readonly getMonthsGrid: (props?: {
        columns?: number;
        format?: "short" | "long" | "narrow";
    }) => { value: number; label: string }[][];
    readonly getYearsGrid: (props?: {
        columns?: number;
    }) => { value: number; label: string }[][];
}
