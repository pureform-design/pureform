import * as zagAccordion from "@zag-js/accordion";
import * as zagCarousel from "@zag-js/carousel";
import * as zagColorPicker from "@zag-js/color-picker";
import * as zagCombobox from "@zag-js/combobox";
import * as zagDateInput from "@zag-js/date-input";
import * as zagDatePicker from "@zag-js/date-picker";
import * as zagDialog from "@zag-js/dialog";
import * as zagFileUpload from "@zag-js/file-upload";
import * as zagListbox from "@zag-js/listbox";
import * as zagMenu from "@zag-js/menu";
import * as zagNumberInput from "@zag-js/number-input";
import * as zagPinInput from "@zag-js/pin-input";
import * as zagRatingGroup from "@zag-js/rating-group";
import * as zagSplitter from "@zag-js/splitter";
import * as zagSteps from "@zag-js/steps";
import * as zagTabs from "@zag-js/tabs";
import * as zagTagsInput from "@zag-js/tags-input";
import * as zagTooltip from "@zag-js/tooltip";
import * as zagTreeView from "@zag-js/tree-view";
import { describe, expect, it } from "vitest";

import * as machines from ".";
import * as colorPicker from "./color-picker";

describe("@pureform/machines", () => {
    it("re-exports Zag's tooltip unchanged, and its dialog with its states and transitions", () => {
        expect(machines.dialog.machine.states).toBe(zagDialog.machine.states);
        expect(machines.dialog.connect).toBe(zagDialog.connect);
        expect(machines.tooltip.machine).toBe(zagTooltip.machine);
        expect(machines.tooltip.connect).toBe(zagTooltip.connect);
    });

    it("re-exports Zag's file upload unchanged, with the parts the preset draws", () => {
        expect(machines.fileUpload.machine).toBe(zagFileUpload.machine);
        expect(machines.fileUpload.connect).toBe(zagFileUpload.connect);
        expect(machines.fileUpload.anatomy.keys()).toEqual(
            expect.arrayContaining(["root", "dropzone", "icon", "error"]),
        );
    });

    it("re-exports Zag's rating group with the fieldset rule, unrated semantics and preset parts", () => {
        expect(machines.ratingGroup.machine.states).toBe(
            zagRatingGroup.machine.states,
        );
        expect(machines.ratingGroup.machine).not.toBe(zagRatingGroup.machine);
        expect(machines.ratingGroup.connect).not.toBe(zagRatingGroup.connect);
        expect(machines.ratingGroup.anatomy.keys()).toEqual([
            "root",
            "label",
            "item",
            "control",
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

    it("re-exports Zag's splitter, measuring only when something changed, with the parts the preset draws", () => {
        expect(machines.splitter.machine.states).toBe(
            zagSplitter.machine.states,
        );
        expect(
            machines.splitter.machine.implementations?.actions?.["syncSize"],
        ).not.toBe(zagSplitter.machine.implementations?.actions?.["syncSize"]);
        expect(machines.splitter.connect).toBe(zagSplitter.connect);
        expect(machines.splitter.anatomy.keys()).toEqual([
            "root",
            "panel",
            "resizeTrigger",
            "resizeTriggerIndicator",
        ]);
    });

    it("re-exports Zag's color picker from the root and its subpath, with the fieldset rule and a valueSwatch part", () => {
        expect(machines.colorPicker.machine).toBe(colorPicker.machine);
        expect(machines.colorPicker.anatomy).toBe(colorPicker.anatomy);
        expect(colorPicker.machine.states).toBe(zagColorPicker.machine.states);
        expect(colorPicker.machine).not.toBe(zagColorPicker.machine);
        expect(colorPicker.connect).toBe(zagColorPicker.connect);
        expect(colorPicker.parse).toBe(zagColorPicker.parse);
        expect(colorPicker.anatomy.keys()).toContain("valueSwatch");
        expect(colorPicker.anatomy.keys()).toContain("areaThumb");
    });

    it("re-exports Zag's date picker and date input unchanged", () => {
        expect(machines.datePicker.machine).toBe(zagDatePicker.machine);
        expect(machines.datePicker.connect).toBe(zagDatePicker.connect);
        expect(machines.dateInput.machine).toBe(zagDateInput.machine);
        expect(machines.dateInput.connect).toBe(zagDateInput.connect);
        expect(
            machines.datePicker.toISO(machines.datePicker.parse("2026-08-17")!),
        ).toBe("2026-08-17");
    });

    it("re-exports Zag's number input (a press ending wherever the pointer is released, the fieldsets by the browser's rule) and pin input, with the parts the preset's number and code fields draw", () => {
        expect(machines.numberInput.machine.states).toBe(
            zagNumberInput.machine.states,
        );
        expect(machines.numberInput.machine).not.toBe(zagNumberInput.machine);
        expect(machines.numberInput.connect).not.toBe(zagNumberInput.connect);
        expect(machines.numberInput.anatomy.keys()).toEqual(
            expect.arrayContaining([
                "container",
                "control",
                "decrementTrigger",
                "incrementTrigger",
                "supportingText",
            ]),
        );
        expect(machines.pinInput.machine.context).toBe(
            zagPinInput.machine.context,
        );
        expect(machines.pinInput.machine).not.toBe(zagPinInput.machine);
        expect(machines.pinInput.connect).toBe(zagPinInput.connect);
        expect(machines.pinInput.anatomy.keys()).toEqual([
            "root",
            "label",
            "input",
            "control",
            "supportingText",
        ]);
    });

    it("keeps Zag's states and transitions for the machines that emit to an interaction source", () => {
        const zag = {
            accordion: zagAccordion,
            carousel: zagCarousel,
            combobox: zagCombobox,
            menu: zagMenu,
            selectionList: zagListbox,
            stepper: zagSteps,
            tabs: zagTabs,
            tagsInput: zagTagsInput,
            treeView: zagTreeView,
        };
        const named = Object.entries(zag).map(
            ([name, own]) =>
                [name, own, machines[name as keyof typeof zag]] as const,
        );
        for (const [name, own, ours] of named) {
            expect(ours.machine.on, name).toBe(own.machine.on);
            expect(ours.machine, name).not.toBe(own.machine);
            expect(ours.connect, name).not.toBe(own.connect);
            expect(ours.machine.states, name).toBe(own.machine.states);
            expect(ours.machine.context, name).toBe(own.machine.context);
        }
        expect(machines.selectionList.collection).toBe(zagListbox.collection);
    });

    it("gives every pure FSM machine PureForm's shape", () => {
        for (const name of [
            "avatar",
            "button",
            "buttonGroup",
            "checkbox",
            "clipboard",
            "navigation",
            "radioGroup",
            "ripple",
            "select",
            "skeleton",
            "snackbar",
            "switchControl",
            "table",
            "textField",
            "timePicker",
        ] as const) {
            const machine = machines[name];
            expect(typeof machine.machine.initialState, name).toBe("function");
            expect(typeof machine.createApi, name).toBe("function");
        }
    });

    it("gives every remaining Zag machine Zag's shape", () => {
        for (const name of [
            "dialog",
            "menu",
            "selectionList",
            "slider",
            "stepper",
            "tabs",
            "tooltip",
        ] as const) {
            const machine = machines[name];
            expect(typeof machine.machine.initialState, name).toBe("function");
            expect(typeof machine.connect, name).toBe("function");
            expect(typeof machine.anatomy.build, name).toBe("function");
            expect(Array.isArray(machine.props), name).toBe(true);
        }
    });
});
