import {
    CalendarDate,
    CalendarDateTime,
    getLocalTimeZone,
    toZoned,
} from "@internationalized/date";

import {
    computeSegments,
    createDateFormatter,
    formatValueAsString,
    hasTime,
    hasZone,
    resolveCurrentFields,
    resolveHourCycle,
} from "./date-input.machine";
import type {
    DateInputApi,
    DateInputService,
    DateSegment,
    DateValue,
    PartialDateFields,
    SegmentGroupProps,
    SegmentProps,
    SegmentState,
} from "./date-input.types";

const toUtcJsDate = (date: DateValue): Date => {
    if (hasZone(date)) return date.toDate();
    const d = new Date(0);
    d.setUTCFullYear(date.year, date.month - 1, date.day);
    if (hasTime(date)) {
        d.setUTCHours(date.hour, date.minute, date.second, date.millisecond);
    } else {
        d.setUTCHours(0, 0, 0, 0);
    }
    return d;
};

const applyPartialToPlaceholder = (
    placeholder: DateValue,
    partial: PartialDateFields | undefined,
): DateValue => {
    if (!partial) return placeholder;
    const year = partial.year ?? placeholder.year;
    const month = partial.month ?? placeholder.month;
    const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const day = Math.min(partial.day ?? placeholder.day, maxDay);
    const tz =
        partial.timeZone ??
        (hasZone(placeholder) ? placeholder.timeZone : undefined);
    const needsTime =
        hasTime(placeholder) ||
        tz !== undefined ||
        partial.hour !== undefined ||
        partial.minute !== undefined ||
        partial.second !== undefined;
    if (needsTime) {
        const hour =
            partial.hour ?? (hasTime(placeholder) ? placeholder.hour : 0);
        const minute =
            partial.minute ?? (hasTime(placeholder) ? placeholder.minute : 0);
        const second =
            partial.second ?? (hasTime(placeholder) ? placeholder.second : 0);
        const dt = new CalendarDateTime(year, month, day, hour, minute, second);
        if (tz) {
            return toZoned(dt, tz);
        }
        return dt;
    }
    return new CalendarDate(year, month, day);
};

export function connect(service: DateInputService): DateInputApi {
    const { context, prop, send } = service;
    const id = prop("id");
    const ids = prop("ids");
    const locale = prop("locale") ?? "en-US";
    const granularity = prop("granularity") ?? "day";
    const hourCycle = resolveHourCycle(locale, prop("hourCycle"));
    const hideTimeZone = Boolean(prop("hideTimeZone"));
    const shouldForceLeadingZeros = prop("shouldForceLeadingZeros");
    const selectionMode = prop("selectionMode") ?? "single";
    const value = context.get("value");
    const placeholderValue = context.get("placeholderValue");
    const partials = context.get("partials");
    const activeSegment = context.get("activeSegment");
    const disabled =
        Boolean(prop("disabled")) || context.get("fieldsetDisabled");
    const readOnly = Boolean(prop("readOnly"));
    const invalid = Boolean(prop("invalid"));
    const focused = service.state.get() === "focused";
    const timeZone = prop("timeZone") ?? getLocalTimeZone();

    const firstZoned = value.find((v): v is DateValue =>
        Boolean(v && hasZone(v)),
    );
    const displayTz =
        (firstZoned && hasZone(firstZoned) ? firstZoned.timeZone : undefined) ??
        (hasZone(placeholderValue) ? placeholderValue.timeZone : undefined);
    const showTimeZone = Boolean(
        displayTz && !hideTimeZone && granularity !== "day",
    );

    const formatter = createDateFormatter({
        locale,
        granularity,
        hourCycle,
        hideTimeZone,
        shouldForceLeadingZeros,
        timeZone: displayTz ?? "UTC",
        showTimeZone,
    });

    const getSegments = (props?: SegmentGroupProps): readonly DateSegment[] => {
        const index = props?.index ?? 0;
        return computeSegments(
            locale,
            value[index],
            partials[index],
            {
                index,
                activeSegment,
                digitBuffer: context.get("digitBuffer"),
            },
            {
                granularity,
                hourCycle,
                hideTimeZone,
                shouldForceLeadingZeros,
                timeZone: prop("timeZone"),
                placeholderValue,
                translations: prop("translations"),
            },
        );
    };

    const groupCount =
        selectionMode === "range"
            ? Math.max(2, value.length, partials.length)
            : Math.max(1, value.length, partials.length);

    const allSegments = Array.from({ length: groupCount }, (_, index) =>
        getSegments({ index }),
    );

    const displayValues: readonly (DateValue | undefined)[] = Array.from(
        { length: groupCount },
        (_, index) => {
            const committed = value[index];
            const partial = partials[index];
            if (committed && (granularity === "day" || hasTime(committed))) {
                return committed;
            }
            if (committed && !partial) {
                return committed;
            }
            const resolved = resolveCurrentFields(
                committed,
                partial,
                granularity,
            );
            return applyPartialToPlaceholder(placeholderValue, resolved);
        },
    );

    const valueAsDate: readonly (Date | undefined)[] = value.map((v) => {
        if (!v) return undefined;
        return hasZone(v) ? v.toDate() : v.toDate(timeZone);
    });

    return {
        value: value as readonly DateValue[],
        valueAsString: value.map((v) => formatValueAsString(v)),
        valueAsDate,
        placeholderValue,
        displayValues,
        focused,
        disabled,
        readOnly,
        required: Boolean(prop("required")),
        invalid,
        dir: prop("dir") ?? "ltr",
        locale,
        granularity,
        hourCycle,
        formatter,
        allSegments,
        rootId: ids?.root ?? `date-input:${id}`,
        labelId: ids?.label ?? `date-input:${id}:label`,
        controlId: ids?.control ?? `date-input:${id}:control`,
        format(date: DateValue, opts?: Intl.DateTimeFormatOptions): string {
            const targetTz = hasZone(date) ? date.timeZone : "UTC";
            const jsDate = toUtcJsDate(date);
            if (opts) {
                const fmt = new Intl.DateTimeFormat(locale, {
                    calendar: "gregory",
                    timeZone: targetTz,
                    ...opts,
                });
                return fmt.format(jsDate);
            }
            const dateShowTz = Boolean(
                hasZone(date) && !hideTimeZone && granularity !== "day",
            );
            if (
                targetTz === (displayTz ?? "UTC") &&
                dateShowTz === showTimeZone
            ) {
                return formatter.format(jsDate);
            }
            return createDateFormatter({
                locale,
                granularity,
                hourCycle,
                hideTimeZone,
                shouldForceLeadingZeros,
                timeZone: targetTz,
                showTimeZone: dateShowTz,
            }).format(jsDate);
        },
        getSegments,
        getSegmentState(props: SegmentProps): SegmentState {
            const index = props.index ?? 0;
            const seg = props.segment;
            return {
                editable: seg.isEditable,
                focused: activeSegment === `${index}:${seg.type}`,
                placeholder: seg.isPlaceholder,
                disabled,
                readOnly,
                invalid,
                type: seg.type,
                value: seg.value,
                text: seg.text,
            };
        },
        setValue(next) {
            send({ type: "VALUE.SET", value: next });
        },
        clearValue() {
            send({ type: "VALUE.SET", value: [] });
        },
        setPlaceholderValue(next) {
            send({ type: "PLACEHOLDER.SET", value: next });
        },
        focus(index?: number) {
            send({ type: "FOCUS", index });
        },
    };
}
