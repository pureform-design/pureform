import type {
    CalendarDate,
    CalendarDateTime,
    DateValue,
    ZonedDateTime,
} from "@internationalized/date";
import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export type { CalendarDate, CalendarDateTime, DateValue, ZonedDateTime };

export type DateInputGranularity = "day" | "hour" | "minute" | "second";

export type DateSegmentType =
    | "month"
    | "day"
    | "year"
    | "hour"
    | "minute"
    | "second"
    | "dayPeriod"
    | "timeZoneName"
    | "literal";

export type EditableSegmentType =
    | "month"
    | "day"
    | "year"
    | "hour"
    | "minute"
    | "second"
    | "dayPeriod";

export interface DateSegment {
    readonly type: DateSegmentType;
    readonly text: string;
    readonly value?: number | undefined;
    readonly minValue?: number | undefined;
    readonly maxValue?: number | undefined;
    readonly placeholder: string;
    readonly isPlaceholder: boolean;
    readonly isEditable: boolean;
}

export interface SegmentState {
    readonly editable: boolean;
    readonly focused: boolean;
    readonly placeholder: boolean;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly invalid: boolean;
    readonly type: DateSegmentType;
    readonly value?: number | undefined;
    readonly text: string;
}

export interface PartialDateFields {
    readonly month?: number | undefined;
    readonly day?: number | undefined;
    readonly year?: number | undefined;
    readonly hour?: number | undefined;
    readonly minute?: number | undefined;
    readonly second?: number | undefined;
    readonly dayPeriod?: "AM" | "PM" | undefined;
    readonly timeZone?: string | undefined;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly label?: string | undefined;
    readonly control?: string | undefined;
    readonly segmentGroup?: string | ((index: number) => string) | undefined;
    readonly segment?:
        | string
        | ((type: DateSegmentType, index: number) => string)
        | undefined;
    readonly hiddenInput?: string | ((index: number) => string) | undefined;
}

export interface IntlTranslations {
    readonly placeholder?:
        | Partial<Record<EditableSegmentType, string>>
        | ((locale: string) => Partial<Record<EditableSegmentType, string>>)
        | undefined;
    readonly segmentLabel?:
        | Partial<Record<EditableSegmentType, string>>
        | ((type: EditableSegmentType) => string)
        | undefined;
    readonly emptyValueText?: string | undefined;
}

export type ValueChangeDetails = {
    readonly value: readonly DateValue[];
    readonly valueAsString: readonly string[];
};

export type PlaceholderChangeDetails = {
    readonly placeholderValue: DateValue;
};

export type FocusChangeDetails = {
    readonly focused: boolean;
    readonly activeSegment: string | null;
};

export type SegmentGroupProps = {
    readonly index?: number | undefined;
};

export type SegmentProps = {
    readonly segment: DateSegment;
    readonly index?: number | undefined;
};

export type HiddenInputProps = {
    readonly index?: number | undefined;
    readonly name?: string | undefined;
};

export type DateInputProps = {
    readonly id: string;
    readonly dir?: "ltr" | "rtl" | undefined;
    readonly ids?: ElementIds | undefined;
    readonly translations?: IntlTranslations | undefined;
    readonly locale?: string | undefined;
    readonly timeZone?: string | undefined;
    readonly startOfWeek?: number | undefined;
    readonly selectionMode?: "single" | "range" | "multiple" | undefined;
    readonly granularity?: DateInputGranularity | undefined;
    readonly hourCycle?: 12 | 24 | undefined;
    readonly hideTimeZone?: boolean | undefined;
    readonly shouldForceLeadingZeros?: boolean | undefined;
    readonly placeholderValue?: DateValue | undefined;
    readonly defaultPlaceholderValue?: DateValue | undefined;
    readonly name?: string | undefined;
    readonly form?: string | undefined;
    readonly min?: DateValue | undefined;
    readonly max?: DateValue | undefined;
    readonly isDateUnavailable?: ((date: DateValue) => boolean) | undefined;
    readonly value?: readonly (DateValue | undefined)[] | undefined;
    readonly defaultValue?: readonly (DateValue | undefined)[] | undefined;
    readonly disabled?: boolean | undefined;
    readonly readOnly?: boolean | undefined;
    readonly required?: boolean | undefined;
    readonly invalid?: boolean | undefined;
    readonly onValueChange?:
        | ((details: ValueChangeDetails) => void)
        | undefined;
    readonly onPlaceholderChange?:
        | ((details: PlaceholderChangeDetails) => void)
        | undefined;
    readonly onFocusChange?:
        | ((details: FocusChangeDetails) => void)
        | undefined;
};

export type DateInputContext = {
    value: readonly (DateValue | undefined)[];
    placeholderValue: DateValue;
    partials: readonly PartialDateFields[];
    digitBuffer: string;
    activeSegment: string | null;
    fieldsetDisabled: boolean;
};

export type DateInputRefs = {
    initialValue: readonly (DateValue | undefined)[];
    lastClearedKey: string | null;
};

export type DateInputState = "idle" | "focused";

export type DateInputEvent =
    | { type: "FOCUS"; index?: number | undefined }
    | { type: "SEGMENT.FOCUS"; index: number; segmentType: EditableSegmentType }
    | { type: "SEGMENT.BLUR" }
    | {
          type: "SEGMENT.TYPE_DIGIT";
          index: number;
          segmentType: EditableSegmentType;
          digit: string;
      }
    | {
          type: "SEGMENT.SET_DAY_PERIOD";
          index: number;
          dayPeriod: "AM" | "PM";
      }
    | {
          type: "SEGMENT.STEP";
          index: number;
          segmentType: EditableSegmentType;
          delta: number;
      }
    | {
          type: "SEGMENT.SET_BOUND";
          index: number;
          segmentType: EditableSegmentType;
          bound: "min" | "max";
      }
    | {
          type: "SEGMENT.CLEAR";
          index: number;
          segmentType: EditableSegmentType;
      }
    | { type: "VALUE.SET"; value: readonly (DateValue | undefined)[] }
    | { type: "PLACEHOLDER.SET"; value: DateValue }
    | { type: "FIELDSET.DISABLED_CHANGE"; disabled: boolean }
    | { type: "FORM.RESET" };

export interface DateInputSchema extends MachineSchema {
    state: DateInputState;
    props: DateInputProps;
    context: DateInputContext;
    refs: DateInputRefs;
    event: DateInputEvent;
    action: string;
    guard: string;
    effect: string;
}

export type DateInputMachine = Machine<DateInputSchema>;
export type DateInputService = Service<DateInputSchema>;

export interface DateInputApi {
    readonly value: readonly DateValue[];
    readonly valueAsString: readonly string[];
    readonly valueAsDate: readonly (Date | undefined)[];
    readonly placeholderValue: DateValue;
    readonly displayValues: readonly (DateValue | undefined)[];
    readonly focused: boolean;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly required: boolean;
    readonly invalid: boolean;
    readonly dir: "ltr" | "rtl";
    readonly locale: string;
    readonly granularity: DateInputGranularity;
    readonly hourCycle: 12 | 24;
    readonly formatter: Intl.DateTimeFormat;
    readonly allSegments: readonly (readonly DateSegment[])[];
    readonly rootId: string;
    readonly labelId: string;
    readonly controlId: string;
    readonly format: (
        date: DateValue,
        opts?: Intl.DateTimeFormatOptions,
    ) => string;
    readonly getSegments: (props?: SegmentGroupProps) => readonly DateSegment[];
    readonly getSegmentState: (props: SegmentProps) => SegmentState;
    readonly setValue: (value: readonly (DateValue | undefined)[]) => void;
    readonly clearValue: () => void;
    readonly setPlaceholderValue: (value: DateValue) => void;
    readonly focus: (index?: number) => void;
}
