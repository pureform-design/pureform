import { createService } from "@pureform/fsm-core";
import { createTestMachine } from "@pureform/fsm-core/testing";
import * as datePicker from "@pureform/machines/date-picker";
import { describe, expect, it } from "vitest";

import { connectDatePickerWeb } from "./date-picker";

const normalize = (props: Record<string, unknown>) => props;

describe("connectDatePickerWeb", () => {
    it("wires clearTrigger, presetTrigger, hover range attrs, live region, and translations", () => {
        const t = createTestMachine(datePicker.machine, {
            id: "web-dp",
            locale: "en-US",
            inline: true,
            selectionMode: "range",
            defaultFocusedValue: datePicker.parse("2026-08-17"),
            translations: {
                clearTrigger: "Reset dates",
                trigger: (open) => (open ? "Hide" : "Show"),
                monthSelect: "Choose month",
                yearSelect: "Choose year",
            },
        });

        let api = connectDatePickerWeb(t.service, normalize);
        expect(api.getClearTriggerProps().hidden).toBe(true);
        expect(api.getClearTriggerProps()["aria-label"]).toBe("Reset dates");
        expect(api.getTriggerProps()["aria-label"]).toBe("Hide");
        expect(api.getLiveRegionProps().role).toBe("status");
        expect(api.getLiveRegionProps()["aria-live"]).toBe("polite");

        // Preset trigger sets range value
        const presetProps = api.getPresetTriggerProps({
            value: [
                datePicker.parse("2026-08-10"),
                datePicker.parse("2026-08-15"),
            ],
        });
        (presetProps.onClick as () => void)();

        api = connectDatePickerWeb(t.service, normalize);
        expect(api.value.map(datePicker.toISO)).toEqual([
            "2026-08-10",
            "2026-08-15",
        ]);
        expect(api.getClearTriggerProps().hidden).toBe(false);

        // Clear trigger clears selection
        (api.getClearTriggerProps().onClick as () => void)();
        expect(connectDatePickerWeb(t.service, normalize).value).toEqual([]);

        // Range hover data attributes & pointer leave clearing
        t.service.send({
            type: "DAY.SELECT",
            value: datePicker.parse("2026-08-10"),
        });
        t.service.send({
            type: "HOVER.SET",
            value: datePicker.parse("2026-08-14"),
        });
        api = connectDatePickerWeb(t.service, normalize);
        const midTrigger = api.getDayTableCellTriggerProps({
            value: datePicker.parse("2026-08-12"),
        });
        expect(midTrigger["data-in-hover-range"]).toBe("");

        (api.getTableProps().onPointerLeave as () => void)();
        expect(
            connectDatePickerWeb(t.service, normalize).hoveredValue,
        ).toBeNull();
        t.service.stop();
    });

    it("wires monthSelect, yearSelect, minView/maxView view trigger, and multi-input index", () => {
        const t = createTestMachine(datePicker.machine, {
            id: "web-dp-s8",
            locale: "en-US",
            inline: true,
            selectionMode: "range",
            minView: "day",
            maxView: "month",
            defaultFocusedValue: datePicker.parse("2026-08-17"),
        });

        let api = connectDatePickerWeb(t.service, normalize);
        const monthSelect = api.getMonthSelectProps();
        expect(monthSelect.value).toBe(8);
        (monthSelect.onChange as (e: Event) => void)({
            currentTarget: { value: "11" },
        } as unknown as Event);
        expect(
            connectDatePickerWeb(t.service, normalize).focusedValue.month,
        ).toBe(11);

        const yearSelect = connectDatePickerWeb(
            t.service,
            normalize,
        ).getYearSelectProps();
        (yearSelect.onChange as (e: Event) => void)({
            currentTarget: { value: "2028" },
        } as unknown as Event);
        expect(
            connectDatePickerWeb(t.service, normalize).focusedValue.year,
        ).toBe(2028);

        // View trigger respects maxView: "month" (day -> month -> day)
        api = connectDatePickerWeb(t.service, normalize);
        (api.getViewTriggerProps().onClick as () => void)();
        expect(connectDatePickerWeb(t.service, normalize).view).toBe("month");
        (
            connectDatePickerWeb(t.service, normalize).getViewTriggerProps()
                .onClick as () => void
        )();
        expect(connectDatePickerWeb(t.service, normalize).view).toBe("day");

        // Multi-input index props
        const input0 = connectDatePickerWeb(t.service, normalize).getInputProps(
            { index: 0 },
        );
        const input1 = connectDatePickerWeb(t.service, normalize).getInputProps(
            { index: 1 },
        );
        expect(input0.id).toBe("date-picker:web-dp-s8:input");
        expect(input1.id).toBe("date-picker:web-dp-s8:input:1");
        expect(input1["data-index"]).toBe(1);
        t.service.stop();
    });

    it("syncs reordered range inputs and rejects multi-date presets in single mode", () => {
        const rangeMachine = createTestMachine(datePicker.machine, {
            id: "web-dp-range-sync",
            locale: "en-US",
            inline: true,
            selectionMode: "range",
            defaultValue: [
                datePicker.parse("2026-08-10"),
                datePicker.parse("2026-08-20"),
            ],
        });

        const input0 = document.createElement("input");
        const input1 = document.createElement("input");
        const api0 = connectDatePickerWeb(rangeMachine.service, normalize);
        const p0 = api0.getInputProps({ index: 0 });
        const p1 = api0.getInputProps({ index: 1 });
        (p0.ref as (el: unknown) => void)(input0);
        (p1.ref as (el: unknown) => void)(input1);
        input0.value = "08/10/2026";
        input1.value = "08/05/2026";

        (p1.onBlur as (e: Event) => void)({
            currentTarget: input1,
        } as unknown as Event);

        expect(
            connectDatePickerWeb(rangeMachine.service, normalize).value.map(
                datePicker.toISO,
            ),
        ).toEqual(["2026-08-05", "2026-08-10"]);
        expect(input0.value).toBe("08/05/2026");
        expect(input1.value).toBe("08/10/2026");
        rangeMachine.service.stop();

        const singleMachine = createTestMachine(datePicker.machine, {
            id: "web-dp-single-preset",
            locale: "en-US",
            inline: true,
            selectionMode: "single",
        });
        const singleApi = connectDatePickerWeb(
            singleMachine.service,
            normalize,
        );
        (
            singleApi.getPresetTriggerProps({
                value: [
                    datePicker.parse("2026-08-10"),
                    datePicker.parse("2026-08-15"),
                ],
            }).onClick as () => void
        )();
        expect(
            connectDatePickerWeb(singleMachine.service, normalize).value,
        ).toEqual([]);
        singleMachine.service.stop();
    });

    it("syncs registered inputs after clear, preset, and controlled value updates", () => {
        const t = createTestMachine(datePicker.machine, {
            id: "web-dp-clear-preset-sync",
            locale: "en-US",
            inline: true,
            selectionMode: "range",
            defaultValue: [
                datePicker.parse("2026-08-10"),
                datePicker.parse("2026-08-20"),
            ],
        });

        const input0 = document.createElement("input");
        const input1 = document.createElement("input");
        const api = connectDatePickerWeb(t.service, normalize);
        (api.getInputProps({ index: 0 }).ref as (el: unknown) => void)(input0);
        (api.getInputProps({ index: 1 }).ref as (el: unknown) => void)(input1);
        input0.value = "08/10/2026";
        input1.value = "08/20/2026";

        (api.getClearTriggerProps().onClick as () => void)();
        expect(input0.value).toBe("");
        expect(input1.value).toBe("");

        (
            connectDatePickerWeb(t.service, normalize).getPresetTriggerProps({
                value: [
                    datePicker.parse("2026-09-01"),
                    datePicker.parse("2026-09-05"),
                ],
            }).onClick as () => void
        )();
        expect(input0.value).toBe("09/01/2026");
        expect(input1.value).toBe("09/05/2026");
        t.service.stop();

        let controlledValue = [
            datePicker.parse("2026-08-10"),
            datePicker.parse("2026-08-20"),
        ];
        const controlledService = createService(datePicker.machine, {
            getProps: () =>
                datePicker.machine.props!({
                    props: {
                        id: "web-dp-controlled-sync",
                        locale: "en-US",
                        inline: true,
                        selectionMode: "range",
                        value: controlledValue,
                    },
                }),
        });
        controlledService.start();
        const c0 = document.createElement("input");
        const c1 = document.createElement("input");
        const cApi = connectDatePickerWeb(controlledService, normalize);
        (cApi.getInputProps({ index: 0 }).ref as (el: unknown) => void)(c0);
        (cApi.getInputProps({ index: 1 }).ref as (el: unknown) => void)(c1);
        c0.value = "08/10/2026";
        c1.value = "08/20/2026";

        controlledValue = [
            datePicker.parse("2026-08-05"),
            datePicker.parse("2026-08-10"),
        ];
        connectDatePickerWeb(controlledService, normalize);
        expect(c0.value).toBe("08/05/2026");
        expect(c1.value).toBe("08/10/2026");
        controlledService.stop();
    });
});
