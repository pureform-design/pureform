import {
    connectDateInputWeb,
    connectDatePickerWeb,
} from "@pureform/binding-web";
import { createService } from "@pureform/fsm-core";
import * as dateInput from "@pureform/machines/date-input";
import * as datePicker from "@pureform/machines/date-picker";
import type { Meta, StoryObj } from "@storybook/html-vite";
import { expect, fireEvent, waitFor } from "storybook/test";

import {
    createMachineStory,
    h,
    identityNormalize,
    nextStoryId,
    STORY_STYLES,
} from "./machine-story-utils";

export default {
    title: "Machines/Date",
} satisfies Meta;

export const DateInputTimeGranularity = {
    render: () =>
        createMachineStory((render, onTeardown) => {
            const id = nextStoryId("date-input");
            let draw = () => {};

            const service = createService(dateInput.machine, {
                props: {
                    id,
                    locale: "en-US",
                    granularity: "minute",
                    hourCycle: 12,
                },
                onChange: () => draw(),
            });
            service.start();
            onTeardown(() => service.stop());

            draw = () => {
                render((cleanups) => {
                    const api = connectDateInputWeb(service, identityNormalize);
                    const segments = api.getSegments({ index: 0 });
                    const displayValue = api.displayValues[0];
                    const formatted = displayValue
                        ? api.format(displayValue)
                        : "—";

                    return h(
                        "div",
                        {
                            ...api.getRootProps(),
                            style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: "10px",
                            },
                        },
                        [
                            h(
                                "label",
                                {
                                    ...api.getLabelProps(),
                                    style: STORY_STYLES.heading,
                                },
                                [
                                    "Meeting date & time (12-hour, minute granularity)",
                                ],
                                cleanups,
                            ),
                            h(
                                "div",
                                {
                                    ...api.getControlProps(),
                                    style: STORY_STYLES.row,
                                },
                                [
                                    h(
                                        "div",
                                        {
                                            ...api.getSegmentGroupProps({
                                                index: 0,
                                            }),
                                            style: {
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: "2px",
                                                padding: "6px 10px",
                                                border: "1px solid #9ca3af",
                                                borderRadius: "6px",
                                                backgroundColor: "#f9fafb",
                                                fontVariantNumeric:
                                                    "tabular-nums",
                                            },
                                        },
                                        segments.map((segment) =>
                                            h(
                                                "span",
                                                {
                                                    ...api.getSegmentProps({
                                                        segment,
                                                        index: 0,
                                                    }),
                                                    ...(segment.isEditable
                                                        ? {
                                                              "data-focus-key": `seg-${segment.type}`,
                                                          }
                                                        : {}),
                                                    style: segment.isEditable
                                                        ? {
                                                              padding:
                                                                  "2px 4px",
                                                              borderRadius:
                                                                  "4px",
                                                              minWidth: "18px",
                                                              textAlign:
                                                                  "center",
                                                              color: segment.isPlaceholder
                                                                  ? "#4b5563"
                                                                  : "#111827",
                                                              backgroundColor:
                                                                  "#ffffff",
                                                              border: "1px solid #d1d5db",
                                                              outlineOffset:
                                                                  "1px",
                                                          }
                                                        : {
                                                              padding: "0 2px",
                                                              color: "#4b5563",
                                                          },
                                                },
                                                [segment.text],
                                                cleanups,
                                            ),
                                        ),
                                        cleanups,
                                    ),
                                    h(
                                        "button",
                                        {
                                            type: "button",
                                            style: STORY_STYLES.button,
                                            onClick: () => api.clearValue(),
                                        },
                                        ["Clear"],
                                        cleanups,
                                    ),
                                ],
                                cleanups,
                            ),
                            h(
                                "div",
                                {
                                    "data-testid": "formatted-output",
                                    style: STORY_STYLES.muted,
                                },
                                [
                                    `Live formatted: ${formatted} · ISO value: ${api.valueAsString[0] || "(incomplete)"}`,
                                ],
                            ),
                        ],
                        cleanups,
                    );
                });
            };

            draw();
        }),
    play: async ({ canvasElement }) => {
        const getHour = () =>
            canvasElement.querySelector<HTMLElement>(
                '[data-part="segment"][data-type="hour"]',
            );
        const getMinute = () =>
            canvasElement.querySelector<HTMLElement>(
                '[data-part="segment"][data-type="minute"]',
            );
        const dayPeriodSeg = canvasElement.querySelector<HTMLElement>(
            '[data-part="segment"][data-type="dayPeriod"]',
        );
        await expect(getHour()).not.toBeNull();
        await expect(getMinute()).not.toBeNull();
        await expect(dayPeriodSeg).not.toBeNull();

        getHour()!.focus();
        await fireEvent.keyDown(getHour()!, { key: "ArrowUp" });

        await waitFor(() => {
            expect(
                getHour()?.getAttribute("data-placeholder-shown"),
            ).toBeNull();
        });

        const prevMinute = getMinute()?.textContent;
        getMinute()!.focus();
        await fireEvent.keyDown(getMinute()!, { key: "ArrowUp" });

        await waitFor(() => {
            expect(
                getMinute()?.getAttribute("data-placeholder-shown"),
            ).toBeNull();
            expect(getMinute()?.textContent).not.toBe(prevMinute);
            const output = canvasElement.querySelector(
                '[data-testid="formatted-output"]',
            );
            expect(output?.textContent).toContain("Live formatted:");
        });
    },
} satisfies StoryObj;

export const DatePickerMultiMonthPresets = {
    render: () =>
        createMachineStory((render, onTeardown) => {
            const id = nextStoryId("date-picker");
            let draw = () => {};

            const service = createService(datePicker.machine, {
                props: {
                    id,
                    locale: "en-US",
                    inline: true,
                    numOfMonths: 2,
                    selectionMode: "range",
                    showWeekNumbers: true,
                    defaultFocusedValue: datePicker.parse("2026-06-01"),
                },
                onChange: () => draw(),
            });
            service.start();
            onTeardown(() => service.stop());

            const renderMonthTable = (
                api: ReturnType<typeof connectDatePickerWeb>,
                monthOffset: number,
                cleanups: (() => void)[],
            ) => {
                const offset =
                    monthOffset === 0
                        ? {
                              weeks: api.weeks,
                              visibleRange: api.visibleRange,
                          }
                        : api.getOffset({ months: monthOffset });
                const monthTitle = api.format(offset.visibleRange.start, {
                    month: "long",
                    year: "numeric",
                });

                return h(
                    "div",
                    {
                        style: {
                            display: "flex",
                            flexDirection: "column",
                            gap: "6px",
                        },
                    },
                    [
                        h(
                            "div",
                            {
                                style: {
                                    fontWeight: "600",
                                    fontSize: "13px",
                                    textAlign: "center",
                                    color: "#111827",
                                },
                            },
                            [monthTitle],
                        ),
                        h(
                            "table",
                            {
                                ...api.getTableProps({
                                    view: "day",
                                    id: `${id}-m${monthOffset}`,
                                }),
                                style: {
                                    borderCollapse: "collapse",
                                    fontSize: "12px",
                                },
                            },
                            [
                                h(
                                    "thead",
                                    api.getTableHeadProps({ view: "day" }),
                                    [
                                        h(
                                            "tr",
                                            api.getTableRowProps({
                                                view: "day",
                                            }),
                                            [
                                                h(
                                                    "th",
                                                    {
                                                        scope: "col",
                                                        style: {
                                                            padding: "4px 6px",
                                                            color: "#4b5563",
                                                            fontWeight: "600",
                                                        },
                                                    },
                                                    ["Wk"],
                                                ),
                                                ...api.weekDays.map((day) =>
                                                    h(
                                                        "th",
                                                        {
                                                            ...api.getTableHeaderProps(
                                                                { view: "day" },
                                                            ),
                                                            scope: "col",
                                                            style: {
                                                                padding:
                                                                    "4px 6px",
                                                                color: "#4b5563",
                                                                fontWeight:
                                                                    "600",
                                                            },
                                                        },
                                                        [day.narrow],
                                                        cleanups,
                                                    ),
                                                ),
                                            ],
                                            cleanups,
                                        ),
                                    ],
                                    cleanups,
                                ),
                                h(
                                    "tbody",
                                    {},
                                    offset.weeks.map((week) => {
                                        const weekNum =
                                            datePicker.getISOWeekNumber(
                                                week[0]!,
                                            );
                                        return h(
                                            "tr",
                                            api.getTableRowProps({
                                                view: "day",
                                            }),
                                            [
                                                h(
                                                    "th",
                                                    {
                                                        scope: "row",
                                                        "data-part":
                                                            "week-number",
                                                        style: {
                                                            padding: "4px 6px",
                                                            color: "#4b5563",
                                                            fontWeight: "500",
                                                        },
                                                    },
                                                    [String(weekNum)],
                                                ),
                                                ...week.map((day) => {
                                                    const cellProps = {
                                                        value: day,
                                                        visibleRange:
                                                            offset.visibleRange,
                                                    };
                                                    const state =
                                                        api.getDayTableCellState(
                                                            cellProps,
                                                        );
                                                    const isSelected =
                                                        state.selected ||
                                                        state.firstInRange ||
                                                        state.lastInRange;
                                                    const isInRange =
                                                        state.inRange ||
                                                        state.inHoveredRange;
                                                    if (state.outsideRange) {
                                                        return h(
                                                            "td",
                                                            api.getDayTableCellProps(
                                                                cellProps,
                                                            ),
                                                            [
                                                                h(
                                                                    "span",
                                                                    {
                                                                        "aria-hidden":
                                                                            "true",
                                                                        style: {
                                                                            display:
                                                                                "inline-flex",
                                                                            alignItems:
                                                                                "center",
                                                                            justifyContent:
                                                                                "center",
                                                                            width: "30px",
                                                                            height: "28px",
                                                                            fontSize:
                                                                                "12px",
                                                                            color: "#6b7280",
                                                                        },
                                                                    },
                                                                    [
                                                                        String(
                                                                            day.day,
                                                                        ),
                                                                    ],
                                                                ),
                                                            ],
                                                            cleanups,
                                                        );
                                                    }
                                                    return h(
                                                        "td",
                                                        api.getDayTableCellProps(
                                                            cellProps,
                                                        ),
                                                        [
                                                            h(
                                                                "button",
                                                                {
                                                                    ...api.getDayTableCellTriggerProps(
                                                                        cellProps,
                                                                    ),
                                                                    type: "button",
                                                                    style: {
                                                                        width: "30px",
                                                                        height: "28px",
                                                                        border: "none",
                                                                        borderRadius:
                                                                            "6px",
                                                                        cursor: "pointer",
                                                                        fontSize:
                                                                            "12px",
                                                                        backgroundColor:
                                                                            isSelected
                                                                                ? "#1d4ed8"
                                                                                : isInRange
                                                                                  ? "#dbeafe"
                                                                                  : "transparent",
                                                                        color: isSelected
                                                                            ? "#ffffff"
                                                                            : "#111827",
                                                                        fontWeight:
                                                                            isSelected
                                                                                ? "600"
                                                                                : "400",
                                                                    },
                                                                },
                                                                [
                                                                    String(
                                                                        day.day,
                                                                    ),
                                                                ],
                                                                cleanups,
                                                            ),
                                                        ],
                                                        cleanups,
                                                    );
                                                }),
                                            ],
                                            cleanups,
                                        );
                                    }),
                                    cleanups,
                                ),
                            ],
                            cleanups,
                        ),
                    ],
                );
            };

            draw = () => {
                render((cleanups) => {
                    const api = connectDatePickerWeb(
                        service,
                        identityNormalize,
                    );
                    const rangeText =
                        api.valueAsString.length > 0
                            ? api.valueAsString.join(" → ")
                            : "No range selected";

                    return h(
                        "div",
                        {
                            ...api.getRootProps(),
                            style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: "12px",
                            },
                        },
                        [
                            h("div", { style: STORY_STYLES.row }, [
                                h(
                                    "span",
                                    {
                                        ...api.getLabelProps(),
                                        style: STORY_STYLES.heading,
                                    },
                                    ["Multi-month range picker"],
                                    cleanups,
                                ),
                                h(
                                    "span",
                                    {
                                        "data-testid": "range-summary",
                                        style: STORY_STYLES.badge,
                                    },
                                    [rangeText],
                                ),
                            ]),
                            h(
                                "div",
                                { style: STORY_STYLES.row },
                                [
                                    h(
                                        "button",
                                        {
                                            ...api.getPresetTriggerProps({
                                                value: "last7Days",
                                            }),
                                            "aria-label": undefined,
                                            style: STORY_STYLES.button,
                                        },
                                        ["Last 7 days"],
                                        cleanups,
                                    ),
                                    h(
                                        "button",
                                        {
                                            ...api.getPresetTriggerProps({
                                                value: "thisMonth",
                                            }),
                                            "aria-label": undefined,
                                            style: STORY_STYLES.button,
                                        },
                                        ["This month"],
                                        cleanups,
                                    ),
                                    h(
                                        "button",
                                        {
                                            ...api.getClearTriggerProps(),
                                            "aria-label": undefined,
                                            style: STORY_STYLES.button,
                                        },
                                        ["Clear"],
                                        cleanups,
                                    ),
                                    h(
                                        "button",
                                        {
                                            ...api.getPrevTriggerProps({
                                                view: "day",
                                            }),
                                            "aria-label": undefined,
                                            style: STORY_STYLES.button,
                                        },
                                        ["Previous month"],
                                        cleanups,
                                    ),
                                    h(
                                        "button",
                                        {
                                            ...api.getNextTriggerProps({
                                                view: "day",
                                            }),
                                            "aria-label": undefined,
                                            style: STORY_STYLES.button,
                                        },
                                        ["Next month"],
                                        cleanups,
                                    ),
                                ],
                                cleanups,
                            ),
                            h(
                                "div",
                                {
                                    ...api.getContentProps(),
                                    style: {
                                        display: "flex",
                                        flexWrap: "wrap",
                                        gap: "20px",
                                    },
                                },
                                [
                                    renderMonthTable(api, 0, cleanups),
                                    renderMonthTable(api, 1, cleanups),
                                ],
                                cleanups,
                            ),
                        ],
                        cleanups,
                    );
                });
            };

            draw();
        }),
    play: async ({ canvasElement }) => {
        const tables = canvasElement.querySelectorAll(
            'table[data-part="table"]',
        );
        await expect(tables.length).toBe(2);

        const weekNumbers = canvasElement.querySelectorAll(
            '[data-part="week-number"]',
        );
        await expect(weekNumbers.length).toBeGreaterThan(0);

        const last7Btn = canvasElement.querySelector<HTMLButtonElement>(
            '[data-part="preset-trigger"][data-value="last7Days"]',
        );
        await expect(last7Btn).not.toBeNull();
        await fireEvent.click(last7Btn!);

        await waitFor(() => {
            const summary = canvasElement.querySelector(
                '[data-testid="range-summary"]',
            );
            expect(summary?.textContent).toContain("→");
        });

        const clearBtn = canvasElement.querySelector<HTMLButtonElement>(
            '[data-part="clear-trigger"]',
        );
        await expect(clearBtn).not.toBeNull();
        await expect(clearBtn!.hidden).toBe(false);
        await fireEvent.click(clearBtn!);

        await waitFor(() => {
            const summary = canvasElement.querySelector(
                '[data-testid="range-summary"]',
            );
            expect(summary?.textContent).toBe("No range selected");
        });
    },
} satisfies StoryObj;
