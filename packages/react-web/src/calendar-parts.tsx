// The calendar the date pickers share, over Zag's date picker: the previous and next buttons, the
// weekday row, the grid of days and its weeks, the month and year lists, and each day, month or
// year as its own `calendarCell` component, with its own variants and indication. The modal and
// the docked date picker pass their contexts; their Roots run the machine.

import { calendarCellAnatomy } from "@pureform/anatomy";
import type { ComponentAnatomy, TestIdOverride } from "@pureform/anatomy";
import {
    CALENDAR_SLIDE_DISTANCE,
    calendarCellSelection,
    calendarYears,
    calendarCellSelectionOf,
    isCurrentCalendarPeriod,
    monthName,
    weekdayLabels,
} from "@pureform/binding-core";
import type {
    CalendarCellInstance,
    CalendarCellPart,
    CalendarCellSelection,
    CalendarInstances,
    CalendarView,
    Controllable,
    DateSelectionMode,
    MonthFormat,
    Unstyled,
} from "@pureform/binding-core";
import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import {
    monthIndex,
    scrollCellIntoList,
    slidePage,
} from "@pureform/binding-web";
import type { DatePickerWebApi } from "@pureform/binding-web";
import * as datePicker from "@pureform/machines/date-picker";
import type { InstanceTokens } from "@pureform/styling";
import {
    type ElementType,
    type ReactNode,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import { useControllable } from "./controllable";
import { useInteractionHandlers, useOwnInteractionSource } from "./interaction";
import type { PartContext } from "./part-context";
import { useComponent } from "./parts";
import type { ComponentScope, SlotPropsOf } from "./parts";
import { combinePartProps } from "./props";
import type { PartProps } from "./props";

/** What a picker's Root shares with the calendar's parts. */
export interface CalendarContext {
    readonly scope: ComponentScope<ComponentAnatomy>;
    readonly picker: DatePickerWebApi;
    /** The dates the calendar shows chosen, as ISO dates: the draft, in the modal picker. */
    readonly selected: readonly string[];
    readonly selectionMode: DateSelectionMode;
    readonly locale: string;
    readonly weekStart: number;
    /** How the month list writes a month's name; Zag's own when not given. */
    readonly monthFormat?: MonthFormat | undefined;
    /** The picker's `min` and `max` (ISO dates), which bound the year list. */
    readonly yearBounds?:
        | {
              readonly min?: string | undefined;
              readonly max?: string | undefined;
          }
        | undefined;
}

/** A calendar part's props: the element's own, and the part's `unstyled`. */
export interface CalendarPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** A ready-made picker's slot props for the calendar's repeated parts, by copy. */
export type CalendarSlots = SlotPropsOf<
    "cell" | "week" | "weekday",
    CalendarInstances
>;

/** The weekday row's props: a part's, and the ready-made's slot props for its weekdays. */
export interface CalendarWeekdaysProps extends CalendarPartProps {
    readonly slots?: CalendarSlots | undefined;
}

/** A table part's props (the grid, a year or month list): a part's, the view it shows, how
 *  many cells a row holds, which the arrow keys move by, and the ready-made's slot props for
 *  its weeks and cells. */
export interface CalendarTableProps extends CalendarPartProps {
    readonly columns?: number | undefined;
    readonly slots?: CalendarSlots | undefined;
    /** Month offset from the focused month when rendering multiple months (`numOfMonths > 1`). */
    readonly offset?: number | undefined;
}

/** A previous or next button's props: a part's, `as` to render a component instead of
 *  `<button>` (`as={IconButton}`), which takes the rest of the props, what it steps by (the
 *  shown view's page by default: a month, or the years shown), and `mirror` to flip it under `rtl`. */
export interface CalendarStepProps extends CalendarPartProps {
    readonly as?: ElementType | undefined;
    readonly unit?: "page" | "month" | "year" | undefined;
    readonly mirror?: boolean | undefined;
    readonly [prop: string]: unknown;
}

/** A cell's props: its date (an ISO date in the day view, a month 1 to 12, or a year), its view,
 *  its own tokens, test ids and `unstyled`, and an interaction source of the app's. Its children
 *  replace the label. */
export interface CalendarCellProps extends Omit<PartProps, "children"> {
    readonly value: string | number;
    /** @default "day" */
    readonly view?: CalendarView | undefined;
    /** The cells a row of its list holds, for the month and year views. */
    readonly columns?: number | undefined;
    /** Visible month range when rendering an offset month (`numOfMonths > 1`). */
    readonly visibleRange?:
        | {
              readonly start: datePicker.DateValue;
              readonly end: datePicker.DateValue;
          }
        | undefined;
    readonly tokens?: InstanceTokens<"calendarCell"> | undefined;
    readonly testId?: TestIdOverride<CalendarCellPart> | undefined;
    readonly unstyled?: Unstyled<CalendarCellPart> | undefined;
    readonly interactionSource?: MutableInteractionSource | undefined;
    readonly children?: ReactNode;
}

/** The columns of the month and year lists, unless a part says otherwise. */
export const YEAR_COLUMNS = 3;
export const MONTH_COLUMNS = 3;

type Dict = Readonly<Record<string, unknown>>;

/** An ISO date as Zag's date value. */
export const parseIso = (value: string): datePicker.DateValue =>
    datePicker.parse(value);

/** A Root's controllable `value` (ISO dates) as the props of Zag's date picker or date input,
 *  which take and give date values: `value`, `defaultValue` and `onValueChange`. A date input's
 *  value may hold an empty place, which isn't a date. */
export function useDateValue(
    component: string,
    props: Controllable<
        "value",
        readonly string[],
        { readonly value: readonly string[] }
    >,
    codec: {
        readonly parse: (value: string) => datePicker.DateValue;
        readonly format: (value: datePicker.DateValue) => string;
    } = { parse: parseIso, format: datePicker.toISO },
) {
    const value = useControllable<
        "value",
        readonly string[],
        { readonly value: readonly string[] }
    >(component, "value", props);
    const parseEntry = (entry: string): datePicker.DateValue | undefined =>
        entry === "" ? undefined : codec.parse(entry);
    const valueKey = value.value?.join(",");
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- keyed by the contents' key on purpose, not the array's identity
    const zagValue = useMemo(() => value.value?.map(parseEntry), [valueKey]);
    const [zagDefault] = useState(() => value.defaultValue?.map(parseEntry));
    return {
        value: zagValue as readonly datePicker.DateValue[] | undefined,
        defaultValue: zagDefault as readonly datePicker.DateValue[] | undefined,
        onValueChange: (details: {
            readonly value: readonly (datePicker.DateValue | undefined)[];
        }) => {
            const out = details.value.map((entry) =>
                entry ? codec.format(entry) : "",
            );
            while (out.length > 0 && out[out.length - 1] === "") out.pop();
            value.machineProps.onValueChange({ value: out });
        },
    };
}

/** A day cell as a ready-made's `cell` key sees it. */
const dayInstance = (
    picker: DatePickerWebApi,
    iso: string,
    selected: readonly string[],
    selectionMode: DateSelectionMode,
    visibleRange?: {
        readonly start: datePicker.DateValue;
        readonly end: datePicker.DateValue;
    },
): CalendarCellInstance => {
    const state = picker.getDayTableCellState({
        value: parseIso(iso),
        ...(visibleRange ? { visibleRange } : {}),
    });
    return {
        view: "day",
        value: iso,
        selected:
            calendarCellSelection(iso, selected, selectionMode) !== "none",
        today: state.today,
        outside: state.outsideRange,
        disabled: state.disabled,
    };
};

/** A month or year cell as a ready-made's `cell` key sees it. */
const listInstance = (
    picker: DatePickerWebApi,
    view: "year" | "month",
    value: number,
    columns: number,
): CalendarCellInstance => {
    const state =
        view === "year"
            ? picker.getYearTableCellState({ value, columns })
            : picker.getMonthTableCellState({ value, columns });
    return {
        view,
        value,
        selected:
            view === "year"
                ? state.value.year === picker.focusedValue.year
                : state.value.month === picker.focusedValue.month,
        today: isCurrentCalendarPeriod(
            view,
            state.value.year,
            state.value.month,
        ),
        // Month/year lists have no overflow-day cells; availability is reported by disabled.
        outside: false,
        disabled: state.disabled,
    };
};

// The ref of the page that slides in when the shown month changes, from the side the month lies
// on, over the grid's `transform` transition. The first month shown doesn't slide.
function useMonthSlide(picker: DatePickerWebApi) {
    const element = useRef<HTMLElement | null>(null);
    const shown = useRef<number | undefined>(undefined);
    const lastHeight = useRef<number | undefined>(undefined);
    const month = monthIndex(
        picker.visibleRange.start.year,
        picker.visibleRange.start.month,
    );
    useLayoutEffect(() => {
        const before = shown.current;
        shown.current = month;
        const page = element.current;
        if (!page) return;
        const fromHeight = lastHeight.current;
        if (before !== undefined && before !== month) {
            const nextHeight = slidePage(
                page,
                month > before ? 1 : -1,
                CALENDAR_SLIDE_DISTANCE,
                fromHeight,
            );
            if (nextHeight !== undefined) lastHeight.current = nextHeight;
            return;
        }
        const height = page.getBoundingClientRect().height;
        if (height > 0) lastHeight.current = height;
    }, [month]);
    return element;
}

/** Builds the calendar's parts over a picker's context. */
export function calendarParts(context: PartContext<CalendarContext>) {
    const part = (name: string) => name as never;

    function Weekdays({
        unstyled,
        slots,
        ...props
    }: CalendarWeekdaysProps): ReactNode {
        const { scope, picker, locale, weekStart } = context.use("Weekdays");
        const each = slots?.each("weekday") ?? false;
        return scope.render(part("weekdays"), {
            element: "div",
            // Zag's head, hidden from assistive technology as Zag's is: each day's name
            // already says its weekday.
            machine: {
                ...picker.getTableHeadProps({ view: "day" }),
                role: "row",
            },
            unstyled,
            props: {
                ...props,
                children:
                    props.children ??
                    weekdayLabels(locale, weekStart).map((day, index) => (
                        <Weekday
                            key={day.long}
                            aria-label={day.long}
                            {...slots?.(
                                "weekday",
                                each ? { ...day, index } : undefined,
                            )}
                        >
                            {day.narrow}
                        </Weekday>
                    )),
            },
        });
    }

    /** A weekday's label: show the narrow one, and give the long one as `aria-label`. */
    function Weekday({ unstyled, ...props }: CalendarPartProps): ReactNode {
        const { scope, picker } = context.use("Weekday");
        return scope.render(part("weekday"), {
            element: "div",
            machine: {
                ...picker.getTableHeaderProps({ view: "day" }),
                role: "columnheader",
            },
            unstyled,
            props,
        });
    }

    function Grid({
        unstyled,
        columns,
        slots,
        offset,
        ...props
    }: CalendarTableProps) {
        const { scope, picker, selected, selectionMode } = context.use("Grid");
        const slide = useMonthSlide(picker);
        const eachWeek = slots?.each("week") ?? false;
        const eachCell = slots?.each("cell") ?? false;
        const offsetData = offset
            ? picker.getOffset({ months: offset })
            : undefined;
        const weeks = offsetData ? offsetData.weeks : picker.weeks;
        const visibleRange = offsetData?.visibleRange;
        return scope.render(part("grid"), {
            element: "div",
            ref: slide,
            machine: picker.getTableProps({ view: "day", columns }),
            unstyled,
            props: {
                ...props,
                children:
                    props.children ??
                    weeks.map((week, index) => (
                        <Week
                            key={week[0]!.toString()}
                            {...slots?.(
                                "week",
                                eachWeek ? { index } : undefined,
                            )}
                        >
                            {week.map((day) => {
                                const iso = datePicker.toISO(day);
                                return (
                                    <Cell
                                        key={day.toString()}
                                        {...slots?.(
                                            "cell",
                                            eachCell
                                                ? dayInstance(
                                                      picker,
                                                      iso,
                                                      selected,
                                                      selectionMode,
                                                      visibleRange,
                                                  )
                                                : undefined,
                                        )}
                                        value={iso}
                                        visibleRange={visibleRange}
                                    />
                                );
                            })}
                        </Week>
                    )),
            },
        });
    }

    function Week({ unstyled, ...props }: CalendarPartProps): ReactNode {
        const { scope, picker } = context.use("Week");
        return scope.render(part("week"), {
            element: "div",
            machine: {
                ...picker.getTableRowProps({ view: "day" }),
                role: "row",
            },
            unstyled,
            props,
        });
    }

    const list = (
        slot: "yearList" | "monthList",
        view: "year" | "month",
        name: string,
        fallback: number,
    ) =>
        function List({
            unstyled,
            columns = fallback,
            slots,
            ...props
        }: CalendarTableProps): ReactNode {
            const { scope, picker, yearBounds, locale, monthFormat } =
                context.use(name);
            const each = slots?.each("cell") ?? false;
            // The years are one scrollable list, as Material's, anchored on the chosen date's
            // year (or this one) so it stays put as it is used.
            const focusedYear = picker.focusedValue.year;
            const rows =
                view === "year"
                    ? [
                          calendarYears(
                              picker.value[0]?.year ?? new Date().getFullYear(),
                              yearBounds ?? {},
                              focusedYear,
                          ).map((year) => ({
                              value: year,
                              label: String(year),
                          })),
                      ]
                    : picker
                          .getMonthsGrid({ columns, format: "short" })
                          .map((row) =>
                              row.map((month) => ({
                                  ...month,
                                  label: monthFormat
                                      ? monthName(
                                            locale,
                                            month.value,
                                            monthFormat,
                                        )
                                      : month.label,
                              })),
                          );
            const opened = useRef(true);
            useEffect(() => {
                if (view !== "year") return;
                const id = picker.getYearTableCellTriggerProps({
                    value: focusedYear,
                    columns,
                }).id as string;
                const cell = document.getElementById(id);
                const list = cell?.closest<HTMLElement>('[role="grid"]');
                if (cell && list)
                    scrollCellIntoList(list, cell, opened.current);
                opened.current = false;
                // oxlint-disable-next-line react-hooks/exhaustive-deps -- follows the focused year; the picker object is new each render
            }, [focusedYear]);
            return scope.render(part(slot), {
                element: "div",
                machine: picker.getTableProps({ view, columns }),
                unstyled,
                props: {
                    ...props,
                    children:
                        props.children ??
                        rows.flat().map((cell) => (
                            <Cell
                                key={cell.value}
                                {...slots?.(
                                    "cell",
                                    each
                                        ? listInstance(
                                              picker,
                                              view,
                                              cell.value,
                                              columns,
                                          )
                                        : undefined,
                                )}
                                view={view}
                                value={cell.value}
                                columns={columns}
                            >
                                {cell.label}
                            </Cell>
                        )),
                },
            });
        };

    /** The years, three a row, each a cell; choosing one goes back to the days. */
    const YearList = list("yearList", "year", "YearList", YEAR_COLUMNS);
    /** The months, each a cell; choosing one goes back to the days. */
    const MonthList = list("monthList", "month", "MonthList", MONTH_COLUMNS);

    const step = (slot: "prev" | "next", name: string, by: 1 | -1) =>
        function Step({
            unstyled,
            as,
            unit = "page",
            mirror,
            ...props
        }: CalendarStepProps): ReactNode {
            const { scope, picker } = context.use(name);
            const stepView = unit === "month" ? "day" : picker.view;
            const machine: Dict =
                unit === "year"
                    ? {
                          type: "button",
                          "aria-label": by < 0 ? "Previous year" : "Next year",
                          onClick: () =>
                              picker.setFocusedValue(
                                  picker.focusedValue.add({ years: by }),
                              ),
                      }
                    : by < 0
                      ? picker.getPrevTriggerProps({ view: stepView })
                      : picker.getNextTriggerProps({ view: stepView });
            return scope.render(part(slot), {
                element: "button",
                as,
                machine,
                states: { mirrored: mirror },
                unstyled,
                props,
            });
        };

    /** Shows the previous page of the view (a month, or the years shown), the previous month
     *  with `unit="month"`, or year with `unit="year"`. */
    const Prev = step("prev", "Prev", -1);
    /** Shows the next page of the view, month with `unit="month"`, or year with
     *  `unit="year"`. */
    const Next = step("next", "Next", 1);

    function Cell({
        value,
        view = "day",
        columns,
        visibleRange,
        tokens,
        testId,
        unstyled,
        interactionSource,
        children,
        ...props
    }: CalendarCellProps): ReactNode {
        const {
            scope: owner,
            picker,
            selected,
            selectionMode,
        } = context.use("Cell");
        let root: Dict;
        let trigger: Dict;
        let label: ReactNode;
        let selection: CalendarCellSelection;
        let today = false;
        let outside = false;
        let disabled: boolean;
        if (view === "day") {
            const iso = String(value);
            const date = parseIso(iso);
            const cellArg = {
                value: date,
                ...(visibleRange ? { visibleRange } : {}),
            };
            const state = picker.getDayTableCellState(cellArg);
            root = picker.getDayTableCellProps(cellArg);
            trigger = picker.getDayTableCellTriggerProps(cellArg);
            label = date.day;
            selection = calendarCellSelection(iso, selected, selectionMode);
            today = state.today;
            outside = state.outsideRange;
            disabled = state.disabled;
        } else {
            const cell = { value: Number(value), columns };
            const state =
                view === "year"
                    ? picker.getYearTableCellState(cell)
                    : picker.getMonthTableCellState(cell);
            root =
                view === "year"
                    ? picker.getYearTableCellProps(cell)
                    : picker.getMonthTableCellProps(cell);
            trigger = combinePartProps([
                view === "year"
                    ? picker.getYearTableCellTriggerProps(cell)
                    : picker.getMonthTableCellTriggerProps(cell),
                // Choosing a year goes back to the days, as choosing a month does.
                view === "year"
                    ? { onClick: () => picker.setView("day") }
                    : undefined,
            ]);
            label = state.valueText;
            // The lists mark the year and month being shown (the focused ones), as Material's
            // do, not only those holding a chosen date.
            selection = (
                view === "year"
                    ? state.value.year === picker.focusedValue.year
                    : state.value.month === picker.focusedValue.month
            )
                ? "selected"
                : "none";
            today = isCurrentCalendarPeriod(
                view,
                state.value.year,
                state.value.month,
            );
            disabled = state.disabled;
        }
        const source = useOwnInteractionSource(interactionSource);
        const handlers = useInteractionHandlers(source, disabled);
        const scope = useComponent(calendarCellAnatomy, {
            selection: calendarCellSelectionOf({
                view,
                selection,
                today,
                outside,
                tokens,
            }),
            testId,
            unstyled,
            interactionSource: source,
        });
        return scope.render("root", {
            element: "div",
            machine: root,
            // The picker's own `cell` props from the provider come with the calendar cell's, and
            // an instance's `cell` key, which is `props`, wins over both.
            owner: { component: owner.anatomy.name, part: "cell" },
            props: {
                ...props,
                children: scope.render("trigger", {
                    element: "div",
                    machine: combinePartProps([trigger, handlers]),
                    props: { children: children ?? label },
                }),
            },
        });
    }

    return {
        Weekdays,
        Weekday,
        Grid,
        Week,
        Cell,
        YearList,
        MonthList,
        Prev,
        Next,
    };
}
