import type { ReactNode } from "react";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { PureformProvider } from ".";
import { DateInput } from "./date-input";
import { DatePicker } from "./date-picker";
import { DockedDatePicker } from "./docked-date-picker";
import { animated } from "./engine";
import { reanimated } from "./engines/reanimated";
import { presetRegistry } from "./testing/registry";
import type { TestRegistry } from "./testing/registry";
import {
    byTestId,
    computed,
    interact,
    mount,
    outside,
    startClock,
    until,
} from "./testing/render";

let registry: TestRegistry;

beforeAll(async () => {
    registry = await presetRegistry([
        "datePicker",
        "dockedDatePicker",
        "dateInput",
        "calendarCell",
        "button",
        "iconButton",
        "menu",
        "scrim",
        "ripple",
    ]);
});

const render = (node: ReactNode) =>
    mount(
        <PureformProvider registry={registry} engine={animated} motion="reduce">
            <View style={{ width: 600, height: 700 }}>{node}</View>
        </PureformProvider>,
    );

const all = (selector: string) => [
    ...document.querySelectorAll<HTMLElement>(selector),
];
const weekdays = () =>
    all('[data-testid="pf-date-picker-weekday"]').map((day) =>
        day.getAttribute("aria-label"),
    );
const button = (text: string) => {
    const found = all('[role="button"]').find(
        (element) => element.textContent?.trim() === text,
    );
    if (!found) throw new Error(`no button "${text}"`);
    return found;
};
const day = (label: string) => {
    const found = document.querySelector<HTMLElement>(
        `[data-testid="pf-calendar-cell-trigger"][aria-label="${label}"]`,
    );
    if (!found) throw new Error(`no day "${label}"`);
    return found;
};

describe("DatePicker", () => {
    it("combines calendar-cell provider slots with the picker's per-cell customization", async () => {
        const pressed = vi.fn<() => void>();
        await render(
            <PureformProvider
                slotProps={{
                    datePicker: {
                        content: { style: { marginLeft: 7 } },
                        cell: { style: { marginTop: 4, marginBottom: 4 } },
                    },
                    calendarCell: {
                        root: { style: { marginTop: 3, marginRight: 3 } },
                        trigger: { style: { opacity: 0.9 }, onPress: pressed },
                    },
                }}
            >
                <DatePicker
                    locale="en-US"
                    defaultValue={["2026-08-10"]}
                    style={{ cell: { marginTop: 6 } }}
                />
            </PureformProvider>,
        );
        expect(computed("pf-date-picker-content").marginLeft).toBe("7px");
        // Every cell's, then this picker's `cell`, then the instance's, each over the one before.
        expect(computed("pf-calendar-cell-root").marginRight).toBe("3px");
        expect(computed("pf-calendar-cell-root").marginBottom).toBe("4px");
        expect(computed("pf-calendar-cell-root").marginTop).toBe("6px");
        const next = day("Tuesday, August 11, 2026");
        expect(getComputedStyle(next).opacity).toBe("0.9");
        await interact(() => userEvent.click(next));
        expect(pressed).toHaveBeenCalledTimes(1);
        expect(
            next.closest('[role="gridcell"]')?.getAttribute("aria-selected"),
        ).toBe("true");
    });

    it.each([
        {
            value: ["2026-08-10", "2026-08-10"],
            selected: ["Monday, August 10, 2026"],
            next: [],
            outside: "Tuesday, August 11, 2026",
        },
        {
            value: ["2024-02-28", "2024-03-01"],
            selected: [
                "Wednesday, February 28, 2024",
                "Thursday, February 29, 2024",
            ],
            next: ["Friday, March 1, 2024"],
            outside: "Tuesday, February 27, 2024",
        },
        {
            value: ["2026-12-31", "2027-01-02"],
            selected: ["Thursday, December 31, 2026"],
            next: ["Friday, January 1, 2027", "Saturday, January 2, 2027"],
            outside: "Wednesday, December 30, 2026",
        },
    ])(
        "includes the boundaries of range $value",
        async ({ value, selected, next, outside }) => {
            await render(
                <DatePicker
                    locale="en-US"
                    selectionMode="range"
                    defaultValue={value}
                />,
            );
            for (const label of selected) {
                expect(
                    day(label)
                        .closest('[role="gridcell"]')!
                        .getAttribute("aria-selected"),
                ).toBe("true");
            }
            expect(
                day(outside)
                    .closest('[role="gridcell"]')!
                    .getAttribute("aria-selected"),
            ).not.toBe("true");
            if (next.length > 0) {
                // Native intentionally leaves outside-month cells unselected. Verify the endpoint
                // once its own month is shown rather than changing that display policy here.
                await interact(() =>
                    userEvent.click(
                        byTestId("pf-date-picker-next").querySelector(
                            "[role=button]",
                        )!,
                    ),
                );
                for (const label of next) {
                    // oxlint-disable-next-line vitest/no-conditional-expect -- only cross-month cases navigate
                    expect(
                        day(label)
                            .closest('[role="gridcell"]')!
                            .getAttribute("aria-selected"),
                    ).toBe("true");
                }
            }
        },
    );

    it("renders the surface with the chosen date and its month", async () => {
        await render(
            <DatePicker locale="en-US" defaultValue={["2026-08-17"]} />,
        );
        expect(byTestId("pf-date-picker-headline").textContent).toBe(
            "Select date",
        );
        expect(byTestId("pf-date-picker-selected-date").textContent).toBe(
            "Mon, Aug 17",
        );
        expect(byTestId("pf-date-picker-view-trigger").textContent).toContain(
            "August 2026",
        );
        // The day's cell (a gridcell) is the selected one, as the web's.
        expect(
            day("Monday, August 17, 2026")
                .closest('[role="gridcell"]')!
                .getAttribute("aria-selected"),
        ).toBe("true");
        expect(all('[data-testid="pf-date-picker-mode-toggle"]')).toHaveLength(
            0,
        );
    });

    it("starts the week on the locale's first day, or firstDayOfWeek", async () => {
        await render(<DatePicker locale="en-US" />);
        expect(weekdays()[0]).toBe("Sunday");
        document.body.innerHTML = "";
        await render(<DatePicker locale="en-GB" />);
        expect(weekdays()[0]).toBe("Monday");
        document.body.innerHTML = "";
        await render(<DatePicker locale="en-US" firstDayOfWeek={3} />);
        expect(weekdays()[0]).toBe("Wednesday");
    });

    it("commits the draft on OK and drops it on Cancel", async () => {
        const onValueChange =
            vi.fn<(details: { readonly value: readonly string[] }) => void>();
        await render(
            <DatePicker
                trigger="Pick a date"
                locale="en-US"
                defaultValue={["2026-08-17"]}
                onValueChange={onValueChange}
            />,
        );
        await interact(() => userEvent.click(button("Pick a date")));
        await until(() => byTestId("pf-date-picker-content"));
        await interact(() => userEvent.click(day("Thursday, August 20, 2026")));
        expect(byTestId("pf-date-picker-selected-date").textContent).toBe(
            "Thu, Aug 20",
        );
        await interact(() => userEvent.click(button("Cancel")));
        expect(onValueChange).not.toHaveBeenCalled();
        await until(() =>
            expect(all('[data-testid="pf-date-picker-content"]')).toHaveLength(
                0,
            ),
        );

        await interact(() => userEvent.click(button("Pick a date")));
        await until(() => byTestId("pf-date-picker-content"));
        expect(byTestId("pf-date-picker-selected-date").textContent).toBe(
            "Mon, Aug 17",
        );
        await interact(() => userEvent.click(day("Thursday, August 20, 2026")));
        await interact(() => userEvent.click(button("OK")));
        expect(onValueChange).toHaveBeenCalledWith({ value: ["2026-08-20"] });
        await until(() =>
            expect(all('[data-testid="pf-date-picker-content"]')).toHaveLength(
                0,
            ),
        );
    });

    it("moves between months and to the year list", async () => {
        await render(
            <DatePicker locale="en-US" defaultValue={["2026-08-17"]} />,
        );
        await interact(() =>
            userEvent.click(
                byTestId("pf-date-picker-next").querySelector("[role=button]")!,
            ),
        );
        expect(byTestId("pf-date-picker-view-trigger").textContent).toContain(
            "September 2026",
        );
        await interact(() =>
            userEvent.click(byTestId("pf-date-picker-view-trigger")),
        );
        await interact(() => userEvent.click(day("2030")));
        expect(byTestId("pf-date-picker-view-trigger").textContent).toContain(
            "September 2030",
        );
    });

    it("opens its year list on the chosen year, centred, as Material's does", async () => {
        await render(
            <DatePicker locale="en-US" defaultValue={["2026-08-17"]} />,
        );
        await interact(() =>
            userEvent.click(byTestId("pf-date-picker-view-trigger")),
        );
        const list = byTestId("pf-date-picker-year-list");
        const cell = day("2026");
        await until(() => expect(list.scrollTop).toBeGreaterThan(0));
        await until(() => {
            const area = list.getBoundingClientRect();
            const box = cell.getBoundingClientRect();
            expect(box.top + box.height / 2 - area.top).toBeCloseTo(
                area.height / 2,
                -1,
            );
        });
    });

    it("takes a function of each cell, week and weekday in its style and slotProps", async () => {
        const views = new Set<string>();
        await render(
            <DatePicker
                locale="en-US"
                defaultValue={["2026-08-17"]}
                style={{
                    cell: (each) => {
                        views.add(each.view);
                        return each.selected ? { opacity: 0.5 } : undefined;
                    },
                    weekday: (label) =>
                        label.index === 0 ? { opacity: 0.25 } : undefined,
                }}
                slotProps={{
                    cell: (each) => ({ accessibilityHint: String(each.value) }),
                    week: (week) => ({
                        accessibilityHint: `week ${week.index}`,
                    }),
                }}
            />,
        );
        const cell = (label: string) =>
            day(label).closest<HTMLElement>('[role="gridcell"]')!;
        expect(getComputedStyle(cell("Monday, August 17, 2026")).opacity).toBe(
            "0.5",
        );
        expect(getComputedStyle(cell("Tuesday, August 18, 2026")).opacity).toBe(
            "1",
        );
        const labels = all('[data-testid="pf-date-picker-weekday"]');
        expect(getComputedStyle(labels[0]!).opacity).toBe("0.25");
        expect(getComputedStyle(labels[1]!).opacity).toBe("1");
        await interact(() =>
            userEvent.click(byTestId("pf-date-picker-view-trigger")),
        );
        expect(getComputedStyle(day("2026").parentElement!).opacity).toBe(
            "0.5",
        );
        expect([...views].sort()).toEqual(["day", "year"]);
    });

    it("draws a range's start, middle and end", async () => {
        await render(
            <DatePicker
                locale="en-US"
                selectionMode="range"
                defaultValue={["2026-08-10", "2026-08-12"]}
            />,
        );
        const cell = (date: number) =>
            day(
                new Intl.DateTimeFormat("en-US", {
                    weekday: "long",
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                    timeZone: "UTC",
                }).format(new Date(Date.UTC(2026, 7, date))),
            );
        const band = (date: number) =>
            getComputedStyle(cell(date).parentElement!).backgroundColor;
        const fill = (date: number) =>
            getComputedStyle(cell(date)).backgroundColor;
        expect(band(11)).not.toBe(band(13));
        expect(band(10)).not.toBe(band(13));
        expect(band(12)).not.toBe(band(13));
        expect(fill(10)).not.toBe(fill(11));
        expect(fill(12)).toBe(fill(10));
        const selected = (date: number) =>
            cell(date)
                .closest('[role="gridcell"]')!
                .getAttribute("aria-selected");
        expect(selected(11)).toBe("true");
        expect(selected(13)).toBe("false");
    });

    it("preserves range endpoint positions across input and calendar mode switches", async () => {
        await render(
            <DatePicker
                locale="en-US"
                selectionMode="range"
                defaultMode="input"
                allowModeToggle
                defaultValue={["2026-08-10", "2026-08-20"]}
            />,
        );
        const inputs = () => [
            ...document.querySelectorAll<HTMLInputElement>("input"),
        ];
        expect(inputs()).toHaveLength(6);
        expect(inputs().map((el) => el.value)).toEqual([
            "08",
            "10",
            "2026",
            "08",
            "20",
            "2026",
        ]);

        // Clear the start date segments while keeping the end date at index 1.
        for (const index of [0, 1, 2]) {
            await interact(() => userEvent.clear(inputs()[index]!));
        }
        expect(inputs().map((el) => el.value)).toEqual([
            "",
            "",
            "",
            "08",
            "20",
            "2026",
        ]);

        // Switch to calendar mode and back to input mode without selecting a day.
        const toCalendar = document.querySelector<HTMLElement>(
            '[aria-label="Switch to calendar"]',
        )!;
        await interact(() => userEvent.click(toCalendar));
        await until(() => byTestId("pf-date-picker-mode-toggle"));
        const toInput = byTestId(
            "pf-date-picker-mode-toggle",
        ).querySelector<HTMLElement>("[role=button]")!;
        await interact(() => userEvent.click(toInput));
        await until(() => expect(inputs()).toHaveLength(6));

        // End date must stay in the end field, not shift into the start field.
        expect(inputs().map((el) => el.value)).toEqual([
            "",
            "",
            "",
            "08",
            "20",
            "2026",
        ]);
    });
});

describe("DockedDatePicker", () => {
    it("renders optional actions reactively through their existing part", async () => {
        const actions = outside<ReactNode>(null);
        const onPress = vi.fn<() => void>();
        await render(
            <actions.Holder>
                {(content) => (
                    <DockedDatePicker
                        defaultOpen
                        actions={content}
                        style={{ actions: { padding: 7 } }}
                        slotProps={{
                            actions: { accessibilityLabel: "Calendar actions" },
                        }}
                    />
                )}
            </actions.Holder>,
        );
        await until(() => byTestId("pf-docked-date-picker-content"));
        expect(
            document.querySelector(
                '[data-testid="pf-docked-date-picker-actions"]',
            ),
        ).toBeNull();
        await actions.set(
            <Pressable role="button" onPress={onPress}>
                <Text>Custom action</Text>
            </Pressable>,
        );
        expect(
            byTestId("pf-docked-date-picker-actions").getAttribute(
                "aria-label",
            ),
        ).toBe("Calendar actions");
        expect(computed("pf-docked-date-picker-actions").paddingTop).toBe(
            "7px",
        );
        await interact(() => userEvent.click(button("Custom action")));
        expect(onPress).toHaveBeenCalledTimes(1);
        expect(byTestId("pf-docked-date-picker-content")).toBeTruthy();
        await actions.set(false);
        expect(
            document.querySelector(
                '[data-testid="pf-docked-date-picker-actions"]',
            ),
        ).toBeNull();
    });

    it.each([true, false])(
        "keeps selection semantics and trigger wiring with closeOnSelect=%s",
        async (closeOnSelect) => {
            const onPress = vi.fn<() => void>();
            const onValueChange =
                vi.fn<
                    (details: { readonly value: readonly string[] }) => void
                >();
            await render(
                <DockedDatePicker
                    testId="custom"
                    label="Date"
                    locale="en-US"
                    defaultValue={["2026-08-17"]}
                    closeOnSelect={closeOnSelect}
                    actions={<Text>Calendar actions</Text>}
                    onValueChange={onValueChange}
                    style={{ trigger: { opacity: 0.8 } }}
                    slotProps={{
                        trigger: {
                            accessibilityHint: "Choose a date",
                            onPress,
                        },
                    }}
                />,
            );
            const trigger = byTestId("custom-trigger");
            expect(computed("custom-trigger").opacity).toBe("0.8");
            expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
            await interact(() => userEvent.click(trigger));
            expect(onPress).toHaveBeenCalledTimes(1);
            await until(() => byTestId("custom-content"));
            expect(byTestId("custom-actions").textContent).toBe(
                "Calendar actions",
            );
            await interact(() =>
                userEvent.click(day("Friday, August 21, 2026")),
            );
            expect(onValueChange).toHaveBeenLastCalledWith({
                value: ["2026-08-21"],
            });
            await until(() =>
                expect(
                    document.querySelector('[data-testid="custom-content"]') ===
                        null,
                ).toBe(closeOnSelect),
            );
        },
    );

    it("exposes the current month to cell styling", async () => {
        const now = new Date();
        const seen = new Map<number | string, boolean>();
        await render(
            <DockedDatePicker
                locale="en-US"
                defaultValue={[`${now.getFullYear()}-01-15`]}
                style={{
                    cell: (cell) => {
                        if (cell.view === "month")
                            seen.set(cell.value, cell.today);
                        return undefined;
                    },
                }}
            />,
        );
        await interact(() =>
            userEvent.click(byTestId("pf-docked-date-picker-trigger")),
        );
        await until(() => byTestId("pf-docked-date-picker-month-button"));
        await interact(() =>
            userEvent.click(byTestId("pf-docked-date-picker-month-button")),
        );
        expect(seen.get(now.getMonth() + 1)).toBe(true);
        expect([...seen.values()].filter(Boolean)).toHaveLength(1);
    });

    it.each([
        [undefined, "Aug", "Sep"],
        ["long", "August", "September"],
        ["narrow", "A", "S"],
    ] as const)(
        "writes month names as monthFormat %s says, in the button and the list",
        async (monthFormat, button, september) => {
            await render(
                <DockedDatePicker
                    locale="en-US"
                    monthFormat={monthFormat}
                    defaultValue={["2026-08-17"]}
                />,
            );
            await interact(() =>
                userEvent.click(byTestId("pf-docked-date-picker-trigger")),
            );
            await until(() => byTestId("pf-docked-date-picker-month-button"));
            expect(
                byTestId("pf-docked-date-picker-month-button").textContent,
            ).toContain(button);
            await interact(() =>
                userEvent.click(byTestId("pf-docked-date-picker-month-button")),
            );
            const months = [
                ...document.querySelectorAll(
                    "[data-testid='pf-calendar-cell-trigger']",
                ),
            ].map((cell) => cell.textContent);
            expect(months[8]).toBe(september);
        },
    );

    it("shows the format hint in the input with the label lifted above it", async () => {
        await render(<DockedDatePicker label="Date" locale="en-US" />);
        const input = byTestId(
            "pf-docked-date-picker-input",
        ) as HTMLInputElement;
        expect(input.placeholder).toBe("mm/dd/yyyy");
        const label = byTestId(
            "pf-docked-date-picker-label",
        ).getBoundingClientRect();
        // Outlined lifted label straddles the container's top border above the input text.
        expect(label.top).toBeLessThan(input.getBoundingClientRect().top);
    });

    it("reads typed text on blur", async () => {
        const onValueChange =
            vi.fn<(details: { readonly value: readonly string[] }) => void>();
        await render(
            <DockedDatePicker
                label="Date"
                locale="en-US"
                onValueChange={onValueChange}
            />,
        );
        expect(
            byTestId("pf-docked-date-picker-supporting-text").textContent,
        ).toBe("mm/dd/yyyy");
        const input = byTestId("pf-docked-date-picker-input");
        await interact(() => userEvent.fill(input, "08/17/2026"));
        await interact(() => input.blur());
        expect(onValueChange).toHaveBeenCalledWith({ value: ["2026-08-17"] });
    });

    it("reverts invalid typed text on blur to the last committed date or empty", async () => {
        const onValueChange =
            vi.fn<(details: { readonly value: readonly string[] }) => void>();
        await render(
            <DockedDatePicker
                label="Date"
                locale="en-US"
                onValueChange={onValueChange}
            />,
        );
        const input = byTestId(
            "pf-docked-date-picker-input",
        ) as HTMLInputElement;
        await interact(() => userEvent.fill(input, "not-a-date"));
        await interact(() => input.blur());
        expect(input.value).toBe("");
        expect(onValueChange).not.toHaveBeenCalled();

        await interact(() => userEvent.fill(input, "08/17/2026"));
        await interact(() => input.blur());
        expect(input.value).toBe("08/17/2026");

        await interact(() => userEvent.fill(input, "99/99/9999"));
        await interact(() => input.blur());
        expect(input.value).toBe("08/17/2026");
        expect(onValueChange).toHaveBeenCalledTimes(1);
    });

    it("preserves invalid typed text and reports onInvalidInput and onInputValueChange when configured", async () => {
        const onInvalidInput = vi.fn();
        const onInputValueChange = vi.fn();
        await render(
            <DockedDatePicker
                label="Date"
                locale="en-US"
                preserveInvalidInput
                onInvalidInput={onInvalidInput}
                onInputValueChange={onInputValueChange}
            />,
        );
        const input = byTestId(
            "pf-docked-date-picker-input",
        ) as HTMLInputElement;
        await interact(() => userEvent.fill(input, "not-a-date"));
        await interact(() => input.blur());
        expect(input.value).toBe("not-a-date");
        expect(onInvalidInput).toHaveBeenCalledWith({
            inputValue: "not-a-date",
            reason: "format",
        });
        expect(onInputValueChange).toHaveBeenLastCalledWith({
            inputValue: "not-a-date",
        });
    });

    it("opens the calendar and closes on a chosen day", async () => {
        const onValueChange =
            vi.fn<(details: { readonly value: readonly string[] }) => void>();
        await render(
            <DockedDatePicker
                label="Date"
                locale="en-US"
                defaultValue={["2026-08-17"]}
                onValueChange={onValueChange}
            />,
        );
        expect(
            (byTestId("pf-docked-date-picker-input") as HTMLInputElement).value,
        ).toBe("08/17/2026");
        await interact(() =>
            userEvent.click(byTestId("pf-docked-date-picker-trigger")),
        );
        await until(() => byTestId("pf-docked-date-picker-content"));
        await interact(() => userEvent.click(day("Friday, August 21, 2026")));
        expect(onValueChange).toHaveBeenCalledWith({ value: ["2026-08-21"] });
        await until(() =>
            expect(
                all('[data-testid="pf-docked-date-picker-content"]'),
            ).toHaveLength(0),
        );
        expect(
            (byTestId("pf-docked-date-picker-input") as HTMLInputElement).value,
        ).toBe("08/21/2026");
    });

    it("syncs the text field when a controlled value changes externally, including while disabled", async () => {
        let setOutside: (value: readonly string[]) => void = () => {};
        let setDisabled: (next: boolean) => void = () => {};
        const onInputValueChange = vi.fn();
        function Controlled() {
            const [value, setValue] = useState<readonly string[]>([
                "2026-08-17",
            ]);
            const [disabled, updateDisabled] = useState(false);
            setOutside = setValue;
            setDisabled = updateDisabled;
            return (
                <DockedDatePicker
                    label="Date"
                    locale="en-US"
                    disabled={disabled}
                    value={value}
                    onValueChange={(details) => setValue(details.value)}
                    onInputValueChange={onInputValueChange}
                />
            );
        }
        await render(<Controlled />);
        const input = () =>
            byTestId("pf-docked-date-picker-input") as HTMLInputElement;
        expect(input().value).toBe("08/17/2026");
        await interact(() => setOutside(["2027-03-09"]));
        expect(input().value).toBe("03/09/2027");
        await interact(() => setDisabled(true));
        await interact(() => setOutside(["2028-11-02"]));
        expect(input().value).toBe("11/02/2028");
        await interact(() => setDisabled(false));
        expect(input().value).toBe("11/02/2028");
        await interact(() => setOutside([]));
        expect(input().value).toBe("");
        expect(onInputValueChange).not.toHaveBeenCalled();
    });

    it("does not re-render calendar cells during placement when opening", async () => {
        const cellRenders = vi.fn<() => undefined>(() => undefined);
        await mount(
            <PureformProvider registry={registry} engine={animated}>
                <View style={{ width: 600, height: 700 }}>
                    <DockedDatePicker
                        label="Date"
                        locale="en-US"
                        defaultValue={["2026-08-17"]}
                        style={{ cell: cellRenders }}
                    />
                </View>
            </PureformProvider>,
        );
        await interact(() =>
            userEvent.click(byTestId("pf-docked-date-picker-trigger")),
        );
        await until(() => {
            const content = byTestId("pf-docked-date-picker-content");
            const moving = content.parentElement!;
            expect(Number(getComputedStyle(moving).opacity)).toBeGreaterThan(
                0.95,
            );
        });
        const renderedCells = all('[data-testid="pf-calendar-cell-root"]');
        expect(renderedCells.length).toBeGreaterThan(0);
        // Opening mounts each cell once without extra re-renders from placement or initial height measurement.
        expect(cellRenders).toHaveBeenCalledTimes(renderedCells.length);
    });
});

const segments = () =>
    all('[data-testid="pf-date-input-segment"]') as HTMLInputElement[];

describe("DateInput", () => {
    it("draws its input as the locale's segments, each a spin button with its placeholder", async () => {
        await render(
            <DateInput locale="en-GB" defaultValue={["2026-08-17"]} />,
        );
        const input = byTestId("pf-date-input-input");
        expect(input.getAttribute("role")).toBe("group");
        expect(
            segments().map((segment) => [
                segment.getAttribute("role"),
                segment.getAttribute("aria-label"),
                segment.value,
            ]),
        ).toEqual([
            ["spinbutton", "day", "17"],
            ["spinbutton", "month", "08"],
            ["spinbutton", "year", "2026"],
        ]);
        document.body.innerHTML = "";
        await render(<DateInput locale="en-US" />);
        expect(segments().map((segment) => segment.placeholder)).toEqual([
            "mm",
            "dd",
            "yyyy",
        ]);
        // The label stays floated over the placeholders, as the web's.
        const label = byTestId("pf-date-input-label").getBoundingClientRect();
        expect(label.bottom).toBeLessThanOrEqual(
            segments()[0]!.getBoundingClientRect().top + 1,
        );
    });

    it("spaces its separators as the web's: each takes a segment's padding", async () => {
        await render(<DateInput locale="en-US" />);
        const input = byTestId("pf-date-input-input");
        const separators = [
            ...input.querySelectorAll<HTMLElement>('[aria-hidden="true"]'),
        ].filter((element) => element.textContent === "/");
        expect(separators).toHaveLength(2);
        const [month, day] = segments();
        const look = getComputedStyle(month!);
        for (const separator of separators) {
            const own = getComputedStyle(separator);
            expect(own.paddingLeft).toBe(look.paddingLeft);
            expect(own.paddingRight).toBe(look.paddingRight);
            expect(own.fontSize).toBe(look.fontSize);
        }
        // The separator fills the space between the segments around it, its padding included.
        const between =
            day!.getBoundingClientRect().left -
            month!.getBoundingClientRect().right;
        expect(between).toBeCloseTo(
            separators[0]!.getBoundingClientRect().width,
            0,
        );
        expect(parseFloat(look.paddingLeft)).toBeGreaterThan(0);
    });

    it("leaves its separators as they were while a segment has focus", async () => {
        await render(<DateInput locale="en-US" />);
        const separator = () =>
            [
                ...byTestId(
                    "pf-date-input-input",
                ).querySelectorAll<HTMLElement>('[aria-hidden="true"]'),
            ].find((element) => element.textContent === "/")!;
        const resting = getComputedStyle(separator()).backgroundColor;
        await interact(() => userEvent.click(segments()[0]!));
        expect(getComputedStyle(segments()[0]!).backgroundColor).not.toBe(
            resting,
        );
        expect(getComputedStyle(separator()).backgroundColor).toBe(resting);
    });

    it("moves on from a full segment, back from an empty one, and along the row and up and down with the arrow keys", async () => {
        const onValueChange =
            vi.fn<(details: { readonly value: readonly string[] }) => void>();
        await render(
            <DateInput locale="en-US" onValueChange={onValueChange} />,
        );
        const [month, day, year] = segments();
        await interact(() => userEvent.click(month!));
        await interact(() => userEvent.keyboard("12"));
        expect(document.activeElement).toBe(day);
        await interact(() => userEvent.keyboard("{Backspace}"));
        expect(document.activeElement).toBe(month);
        await interact(() => userEvent.keyboard("{ArrowUp}"));
        expect(month!.value).toBe("01");
        await interact(() => userEvent.keyboard("{ArrowRight}{ArrowRight}"));
        expect(document.activeElement).toBe(year);
        await interact(() => userEvent.keyboard("2026{ArrowLeft}{ArrowDown}"));
        expect(day!.value).toBe("31");
        expect(onValueChange).toHaveBeenLastCalledWith({
            value: ["2026-01-31"],
        });
    });

    it("draws the icons and affixes only when given", async () => {
        await render(
            <DateInput
                locale="en-US"
                leadingIcon="L"
                prefixText="$"
                suffixText="USD"
            />,
        );
        expect(byTestId("pf-date-input-leading-icon").textContent).toBe("L");
        expect(byTestId("pf-date-input-prefix-text").textContent).toBe("$");
        expect(byTestId("pf-date-input-suffix-text").textContent).toBe("USD");
        expect(
            document.querySelector(
                '[data-testid="pf-date-input-trailing-icon"]',
            ),
        ).toBeNull();
    });

    const iconsUnder = async (dir: "ltr" | "rtl", mirror: boolean) => {
        await mount(
            <PureformProvider
                registry={registry}
                engine={animated}
                motion="reduce"
                dir={dir}
            >
                <View style={{ width: 600, height: 700 }}>
                    <DateInput
                        locale="en-US"
                        leadingIcon="L"
                        trailingIcon="T"
                        mirrorLeadingIcon={mirror}
                    />
                </View>
            </PureformProvider>,
        );
        return {
            leading: computed("pf-date-input-leading-icon").transform,
            trailing: computed("pf-date-input-trailing-icon").transform,
        };
    };

    it("flips only the marked icon under rtl", async () => {
        const marked = await iconsUnder("rtl", true);
        expect(new DOMMatrix(marked.leading).a).toBe(-1);
        expect(new DOMMatrix(marked.trailing).a).toBe(1);
    });

    it("leaves the icons alone under rtl unless marked", async () => {
        const unmarked = await iconsUnder("rtl", false);
        expect(new DOMMatrix(unmarked.leading).a).toBe(1);
        expect(new DOMMatrix(unmarked.trailing).a).toBe(1);
    });

    it("leaves the icons alone under ltr even when marked", async () => {
        const ltr = await iconsUnder("ltr", true);
        expect(new DOMMatrix(ltr.leading).a).toBe(1);
        expect(new DOMMatrix(ltr.trailing).a).toBe(1);
    });

    it("confirms the typed date", async () => {
        const onConfirm = vi.fn<(value: readonly string[]) => void>();
        const onCancel = vi.fn<() => void>();
        await render(
            <DateInput
                locale="en-US"
                onConfirm={onConfirm}
                onCancel={onCancel}
            />,
        );
        expect(byTestId("pf-date-input-selected-date").textContent).toBe(
            "Enter date",
        );
        expect(byTestId("pf-date-input-label").textContent).toBe("Date");
        await interact(() => userEvent.click(segments()[0]!));
        await interact(() => userEvent.keyboard("08172026"));
        expect(byTestId("pf-date-input-selected-date").textContent).toBe(
            "Mon, Aug 17",
        );
        await interact(() => userEvent.click(button("OK")));
        expect(onConfirm).toHaveBeenCalledWith(["2026-08-17"]);
        await interact(() => userEvent.click(button("Cancel")));
        expect(onCancel).toHaveBeenCalled();
    });

    it("draws its placeholders in the segment's color, the focused empty one on the focus color", async () => {
        await render(<DateInput locale="en-US" />);
        const [month, day] = segments();
        const placeholder = (segment: HTMLElement) =>
            getComputedStyle(segment, "::placeholder").color;
        expect(placeholder(month!)).toBe(getComputedStyle(month!).color);
        await interact(() => userEvent.click(month!));
        expect(placeholder(month!)).toBe(getComputedStyle(month!).color);
        // Readable on the focus color: not the resting placeholder's.
        expect(placeholder(month!)).not.toBe(placeholder(day!));
        expect(getComputedStyle(month!).backgroundColor).not.toBe(
            "rgba(0, 0, 0, 0)",
        );
    });

    it("has no date while the text isn't a whole one", async () => {
        const onConfirm = vi.fn<(value: readonly string[]) => void>();
        await render(<DateInput locale="en-US" onConfirm={onConfirm} />);
        await interact(() => userEvent.click(segments()[0]!));
        await interact(() => userEvent.keyboard("0817"));
        await interact(() => userEvent.click(button("OK")));
        expect(onConfirm).toHaveBeenCalledWith([]);
    });

    it("follows a controlled value changed later, keeping focus and the digits it typed", async () => {
        let setOutside: (value: readonly string[]) => void = () => {};
        const onValueChange = vi.fn();
        function Controlled() {
            const [value, setValue] = useState<readonly string[]>([]);
            setOutside = setValue;
            return (
                <DateInput
                    locale="en-US"
                    value={value}
                    onValueChange={(details) => {
                        onValueChange(details);
                        setValue(details.value);
                    }}
                />
            );
        }
        await render(<Controlled />);
        const digits = () => segments().map((segment) => segment.value);
        await interact(() => userEvent.click(segments()[0]!));
        // Typed through the value: the digits stay as typed (a partial year included).
        await interact(() => userEvent.keyboard("0817202"));
        expect(digits()).toEqual(["08", "17", "202"]);
        await interact(() => userEvent.keyboard("6"));
        expect(digits()).toEqual(["08", "17", "2026"]);
        await interact(() => userEvent.click(segments()[1]!));
        onValueChange.mockClear();
        // Set from outside mid-typing: the segments show it, focus stays on the day, and onValueChange is not echoed.
        await interact(() => setOutside(["2027-03-09"]));
        expect(digits()).toEqual(["03", "09", "2027"]);
        expect(document.activeElement).toBe(segments()[1]);
        expect(onValueChange).not.toHaveBeenCalled();
        await interact(() => setOutside([]));
        expect(digits()).toEqual(["", "", ""]);
        expect(onValueChange).not.toHaveBeenCalled();
    });

    it("replaces a populated segment when typing over selected text and clears a leading zero with Backspace", async () => {
        await render(
            <DateInput locale="en-US" defaultValue={["2026-08-17"]} />,
        );
        const year = segments()[2]!;
        await interact(() => userEvent.click(year));
        year.setSelectionRange(0, year.value.length);
        await interact(() => userEvent.keyboard("2027"));
        expect(year.value).toBe("2027");

        const month = segments()[0]!;
        await interact(() => userEvent.click(month));
        month.setSelectionRange(0, month.value.length);
        await interact(() => userEvent.keyboard("0"));
        expect(month.value).toBe("0");
        await interact(() => userEvent.keyboard("{Backspace}"));
        expect(month.value).toBe("");
    });
});

describe.each([animated, reanimated])(
    "DatePicker, month slide with $name",
    (engine) => {
        const open = (
            motion: "full" | "reduce",
            dir: "ltr" | "rtl" = "ltr",
            defaultValue: string[] = ["2026-08-17"],
        ) =>
            mount(
                <PureformProvider
                    registry={registry}
                    engine={engine}
                    motion={motion}
                    dir={dir}
                >
                    <View style={{ width: 600, height: 700 }}>
                        <DatePicker
                            locale="en-US"
                            defaultValue={defaultValue}
                        />
                    </View>
                </PureformProvider>,
            );
        const page = () => byTestId("pf-date-picker-grid").parentElement!;
        const next = () =>
            byTestId("pf-date-picker-next").querySelector<HTMLElement>(
                "[role=button]",
            )!;

        const prev = () =>
            byTestId("pf-date-picker-prev").querySelector<HTMLElement>(
                "[role=button]",
            )!;
        // Animated moves the view by its transform, which says which way it starts; Reanimated
        // runs a CSS animation, whose keyframes aren't on the element.
        const offset = () =>
            Number(
                /translateX\((-?[\d.]+)px\)/.exec(page().style.transform)?.[1],
            );

        it.runIf(engine.name === "animated")(
            "starts the days toward the month's side, flipped under rtl",
            async () => {
                await open("full");
                await until(() => byTestId("pf-date-picker-grid"));
                startClock();
                await interact(() => userEvent.click(next()));
                expect(offset()).toBeGreaterThan(0);
                await interact(() => userEvent.click(prev()));
                expect(offset()).toBeLessThan(0);
            },
        );

        it.runIf(engine.name === "animated")(
            "flips the side under rtl",
            async () => {
                await open("full", "rtl");
                await until(() => byTestId("pf-date-picker-grid"));
                startClock();
                await interact(() => userEvent.click(next()));
                expect(offset()).toBeLessThan(0);
            },
        );

        it("slides the days in from the side the next month lies on", async () => {
            await open("full");
            await until(() => byTestId("pf-date-picker-grid"));
            expect(page().style.transform).not.toContain("32");
            await interact(() => userEvent.click(next()));
            // Animated moves the view by its transform; Reanimated runs a CSS animation on it.
            const { transform, animationDuration } = page().style;
            expect(
                transform.includes("translateX") ||
                    (animationDuration !== "" && animationDuration !== "0ms"),
            ).toBe(true);
        });

        it("doesn't slide when motion is reduced", async () => {
            await open("reduce");
            await until(() => byTestId("pf-date-picker-grid"));
            await interact(() => userEvent.click(next()));
            expect(["", "translateX(0px)"]).toContain(page().style.transform);
        });

        it("locks the initial grid height before the first transition to a taller month", async () => {
            // July 2026 has 5 weeks; August 2026 has 6 weeks.
            await open("full", "ltr", ["2026-07-15"]);
            const grid = byTestId("pf-date-picker-grid");
            const container = grid.parentElement!.parentElement!;
            await until(() => {
                expect(container.style.overflow).toBe("hidden");
            });
            const initialHeight = parseFloat(container.style.height);
            expect(initialHeight).toBeGreaterThan(0);

            await interact(() => userEvent.click(next()));
            await until(() => {
                expect(parseFloat(container.style.height)).toBeGreaterThan(
                    initialHeight,
                );
            });
        });
    },
);

describe("DatePicker, view trigger", () => {
    it("names the trigger by what a press does, and calls the slot's onPress", async () => {
        const onPress = vi.fn<() => void>();
        await render(
            <DatePicker
                locale="en-US"
                defaultValue={["2026-08-17"]}
                slotProps={{ viewTrigger: { onPress } }}
            />,
        );
        const trigger = byTestId("pf-date-picker-view-trigger").querySelector(
            "[role=button]",
        )!;
        expect(trigger.getAttribute("aria-label")).toBe(
            "August 2026, choose year",
        );
        await interact(() => userEvent.click(trigger));
        expect(onPress).toHaveBeenCalled();
    });
});
