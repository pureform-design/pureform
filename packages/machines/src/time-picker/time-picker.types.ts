import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

import type {
    DialLabel,
    HourCycle,
    Period,
    Time,
    TimeView,
} from "./time-picker.time";

export interface ValueChangeDetails {
    /** The time as `HH:mm`, as a native time input gives it. */
    readonly value: string;
    readonly time: Time;
}

export interface ViewChangeDetails {
    readonly view: TimeView;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly headline?: string | undefined;
    readonly dial?: string | undefined;
    readonly hourInput?: string | undefined;
    readonly minuteInput?: string | undefined;
}

/** The words the time picker and time input say, for a locale other than English. */
export interface TimeTranslations {
    /** The hour selector's, field's and dial's name. @default "Hour" */
    readonly hour: string;
    /** @default "Minute" */
    readonly minute: string;
    /** The period selector's name. @default "Period" */
    readonly period: string;
}

export type TimePickerProps = {
    readonly id?: string | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    /** The ids of the elements in the time picker. Useful for composition. */
    readonly ids?: ElementIds | undefined;
    /** The controlled time, as `HH:mm` (24-hour, as a native time input's value). */
    readonly value?: string | undefined;
    /** The time it starts at when `value` isn't controlled. @default "00:00" */
    readonly defaultValue?: string | undefined;
    /** Called when the user changes the time. */
    readonly onValueChange?:
        | ((details: ValueChangeDetails) => void)
        | undefined;
    /** The controlled view: what the dial sets, the hour or the minute. */
    readonly view?: TimeView | undefined;
    /** @default "hour" */
    readonly defaultView?: TimeView | undefined;
    readonly onViewChange?: ((details: ViewChangeDetails) => void) | undefined;
    /** The clock: 12 hours with a period, or 24. Defaults to the locale's. */
    readonly hourCycle?: HourCycle | undefined;
    /** The locale the hour cycle, the period names and the spoken time follow; the browser's by
     *  default. */
    readonly locale?: string | undefined;
    /** Words for another language. */
    readonly translations?:
        | { readonly [K in keyof TimeTranslations]?: string | undefined }
        | undefined;
    readonly disabled?: boolean | undefined;
    readonly readOnly?: boolean | undefined;
    /** The name the time submits under, as `HH:mm`, in a hidden input. */
    readonly name?: string | undefined;
    /** The id of the form the hidden input belongs to, for a picker outside it. */
    readonly form?: string | undefined;
};

export type ResolvedTimePickerProps = TimePickerProps & {
    readonly id: string;
    readonly defaultValue: string;
    readonly defaultView: TimeView;
};

export interface DialPoint {
    readonly x: number;
    readonly y: number;
}

export type TimePickerEvent =
    | { readonly type: "VALUE.SET"; readonly time: Time }
    | { readonly type: "VIEW.SET"; readonly view: TimeView }
    | { readonly type: "PERIOD.SET"; readonly period: Period }
    | {
          readonly type: "FIELD.TYPE";
          readonly view: TimeView;
          readonly text: string;
      }
    | { readonly type: "FIELD.BLUR"; readonly view: TimeView }
    | { readonly type: "DIAL.POINTER_DOWN"; readonly point: DialPoint }
    | { readonly type: "DIAL.POINTER_MOVE"; readonly point: DialPoint }
    | {
          readonly type: "DIAL.POINTER_UP";
          readonly point?: DialPoint | undefined;
      }
    | { readonly type: "DIAL.POINTER_CANCEL" };

export type TimePickerContext = {
    value: Time;
    view: TimeView;
    /** What the user is typing in the time input's fields, until it's a time. */
    hourText: string | null;
    minuteText: string | null;
    /** The turn of the pointer dragging the dial, once it has moved; `null` otherwise. */
    dragTurn: number | null;
    /** Where the hand points, in turns, not wrapped: each move takes the short way round. */
    handTurn: number;
};

export type TimePickerComputed = {
    readonly hourCycle: HourCycle;
    readonly periods: Record<Period, string>;
    readonly translations: TimeTranslations;
    readonly interactive: boolean;
};

export type TimePickerAction =
    | "setValue"
    | "setDragTurn"
    | "turnHandToValue"
    | "clearDragTurn"
    | "cancelDrag"
    | "cleanupDrag"
    | "setView"
    | "moveToMinutes"
    | "setPeriod"
    | "typeField"
    | "clearField";

export interface TimePickerSchema extends MachineSchema {
    readonly state: "idle" | "dragging";
    readonly part: "root";
    readonly action: TimePickerAction;
    readonly effect: never;
    readonly props: ResolvedTimePickerProps;
    readonly context: TimePickerContext;
    readonly refs: {
        dragCleanup: (() => void) | null;
    };
    readonly computed: TimePickerComputed;
    readonly event: TimePickerEvent;
    readonly host: Record<string, never>;
}

export type TimePickerService = Service<TimePickerSchema>;
export type TimePickerMachine = Machine<TimePickerSchema>;

/** One of the dial's labels, with whether it's selected. */
export interface DialLabelState extends DialLabel {
    readonly selected: boolean;
}

/** One of a scroll field's values: the one before the current, the current, or the one after. */
export interface ScrollItemState {
    readonly value: number;
    readonly text: string;
    /** -1 before, 0 the current one, 1 after. */
    readonly offset: -1 | 0 | 1;
}

export interface TimePickerApi {
    /** The time. */
    readonly time: Time;
    /** The time as `HH:mm`. */
    readonly value: string;
    readonly view: TimeView;
    readonly hourCycle: HourCycle;
    readonly period: Period;
    /** The locale's names for the periods, such as `AM` and `PM`. */
    readonly periodNames: Record<Period, string>;
    /** The names of the hour, the minute and the period selector. */
    readonly translations: TimeTranslations;
    /** The time as the locale says it, such as `9:30 AM`. */
    readonly spokenValue: string;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly interactive: boolean;
    readonly dragging: boolean;
    /** The dial's labels for the view, each placed and marked selected. */
    readonly dialLabels: readonly DialLabelState[];
    /** The values a scroll field shows around the current one. */
    readonly scrollItems: (view: TimeView) => readonly ScrollItemState[];
    readonly setTime: (time: Time) => void;
    readonly setValue: (value: string) => void;
    readonly setView: (view: TimeView) => void;
    readonly setPeriod: (period: Period) => void;
}
