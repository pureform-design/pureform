import { describe, expect, it } from "vitest";

import * as machines from ".";
import * as colorPicker from "./color-picker";

describe("@pureform/machines", () => {
    it("exports file upload's preset parts", () => {
        expect(machines.fileUpload.anatomy.keys()).toEqual(
            expect.arrayContaining(["root", "dropzone", "icon", "error"]),
        );
    });

    it("exports rating group's preset parts", () => {
        expect(machines.ratingGroup.anatomy.keys()).toEqual([
            "root",
            "label",
            "control",
            "item",
            "icon",
            "fill",
            "halfFill",
        ]);
    });

    it("exports avatar's preset parts", () => {
        expect(machines.avatar.anatomy.keys()).toEqual([
            "root",
            "image",
            "fallback",
        ]);
    });

    it("exports splitter's preset parts", () => {
        expect(machines.splitter.anatomy.keys()).toEqual([
            "root",
            "panel",
            "resizeTrigger",
            "resizeTriggerIndicator",
        ]);
    });

    it("exports color picker from the root and its subpath with valueSwatch and areaThumb parts", () => {
        expect(machines.colorPicker.machine).toBe(colorPicker.machine);
        expect(machines.colorPicker.anatomy).toBe(colorPicker.anatomy);
        expect(colorPicker.anatomy.keys()).toContain("valueSwatch");
        expect(colorPicker.anatomy.keys()).toContain("areaThumb");
    });

    it("exports date picker and date input with ISO date conversion", () => {
        expect(
            machines.datePicker.toISO(machines.datePicker.parse("2026-08-17")!),
        ).toBe("2026-08-17");
        expect(machines.dateInput.anatomy.keys()).toEqual(
            expect.arrayContaining(["root", "label", "control", "segment"]),
        );
    });

    it("exports number input's and pin input's preset parts", () => {
        expect(machines.numberInput.anatomy.keys()).toEqual(
            expect.arrayContaining([
                "container",
                "control",
                "decrementTrigger",
                "incrementTrigger",
                "supportingText",
            ]),
        );
        expect(machines.pinInput.anatomy.keys()).toEqual([
            "root",
            "label",
            "input",
            "control",
            "supportingText",
        ]);
    });

    it("gives every pure FSM machine PureForm's shape", () => {
        for (const name of [
            "accordion",
            "avatar",
            "button",
            "buttonGroup",
            "carousel",
            "checkbox",
            "clipboard",
            "colorPicker",
            "combobox",
            "dateInput",
            "datePicker",
            "dialog",
            "fileUpload",
            "menu",
            "navigation",
            "numberInput",
            "paginator",
            "pinInput",
            "popover",
            "presence",
            "radioGroup",
            "ratingGroup",
            "ripple",
            "select",
            "selectionList",
            "skeleton",
            "slider",
            "snackbar",
            "splitter",
            "stepper",
            "switchControl",
            "table",
            "tabs",
            "tagsInput",
            "textField",
            "timePicker",
            "toast",
            "tooltip",
            "treeView",
        ] as const) {
            const machine = machines[name];
            expect(typeof machine.machine.initialState, name).toBe("function");
            expect(typeof machine.createApi, name).toBe("function");
        }
    });
});
