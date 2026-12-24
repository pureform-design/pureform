import type { CalendarDate, DateValue } from "@internationalized/date";
import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export type { CalendarDate, DateValue };

export type DateSegmentType = "month" | "day" | "year" | "literal";

export type EditableSegmentType = "month" | "day" | "year";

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

export interface PartialDateFields {
    readonly month?: number | undefined;
    readonly day?: number | undefined;
    readonly year?: number | undefined;
}

export type ValueChangeDetails = {
    readonly value: readonly DateValue[];
    readonly valueAsString: readonly string[];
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
    readonly locale?: string | undefined;
    readonly timeZone?: string | undefined;
    readonly startOfWeek?: number | undefined;
    readonly selectionMode?: "single" | "range" | "multiple" | undefined;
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
};

export type DateInputContext = {
    value: readonly (DateValue | undefined)[];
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
    | { type: "SEGMENT.FOCUS"; index: number; segmentType: EditableSegmentType }
    | { type: "SEGMENT.BLUR" }
    | {
          type: "SEGMENT.TYPE_DIGIT";
          index: number;
          segmentType: EditableSegmentType;
          digit: string;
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
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly required: boolean;
    readonly invalid: boolean;
    readonly dir: "ltr" | "rtl";
    readonly locale: string;
    readonly rootId: string;
    readonly labelId: string;
    readonly controlId: string;
    readonly getSegments: (props?: SegmentGroupProps) => readonly DateSegment[];
    readonly setValue: (value: readonly (DateValue | undefined)[]) => void;
    readonly clearValue: () => void;
}
