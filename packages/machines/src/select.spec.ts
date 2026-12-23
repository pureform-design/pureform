import { createTestMachine } from "@pureform/fsm-core/testing";
import { describe, expect, it, vi } from "vitest";

import * as select from "./select";

interface Item {
    readonly value: string;
    readonly label: string;
}

const SMALL = { value: "s", label: "Small" };
const MEDIUM = { value: "m", label: "Medium" };
const MID = { value: "m", label: "Mid" };

const collection = (...items: Item[]) => select.collection<Item>({ items });

const mount = (props: Partial<select.Props<unknown>>) => {
    let current: Partial<select.Props<unknown>> = { id: "size", ...props };
    const { service } = createTestMachine(select.machine, current);
    return {
        service,
        api: () => select.createApi(service),
        update(next: Partial<select.Props<unknown>>) {
            current = { ...current, ...next };
            service.updateProps(current);
        },
        stop: () => service.stop(),
    };
};

const selected = (control: { service: select.Service }) => ({
    items: control.service.computed("selectedItems"),
    text: control.service.computed("valueAsString"),
});

describe("select.machine's selected items", () => {
    it("follow a controlled value as soon as it changes", () => {
        const control = mount({
            value: ["s"],
            collection: collection(SMALL, MEDIUM),
        });
        expect(selected(control)).toEqual({ items: [SMALL], text: "Small" });
        control.update({ value: ["m"] });
        expect(selected(control)).toEqual({ items: [MEDIUM], text: "Medium" });
        control.update({ value: [] });
        expect(selected(control)).toEqual({ items: [], text: "" });
        control.stop();
    });

    it("follow the collection as items are added, relabelled, and removed", () => {
        const control = mount({
            defaultValue: ["m"],
            collection: collection(SMALL),
        });
        expect(selected(control)).toEqual({ items: [], text: "" });
        control.update({ collection: collection(SMALL, MEDIUM) });
        expect(selected(control)).toEqual({ items: [MEDIUM], text: "Medium" });
        control.update({ collection: collection(SMALL, MID) });
        expect(selected(control)).toEqual({ items: [MID], text: "Mid" });
        control.stop();
    });

    it("keep a selected item that leaves the collection, until it's no longer selected", () => {
        const control = mount({
            defaultValue: ["m"],
            collection: collection(SMALL, MEDIUM),
        });
        control.update({ collection: collection(SMALL, MID) });
        control.update({ collection: collection(SMALL) });
        expect(selected(control)).toEqual({ items: [MID], text: "Mid" });
        control.api().setOpen(true);
        control.api().selectValue("s");
        expect(selected(control)).toEqual({ items: [SMALL], text: "Small" });
        control.api().setValue(["m"]);
        expect(selected(control)).toEqual({ items: [], text: "" });
        control.stop();
    });

    it("are reported with a chosen value, and kept for a controlled value", () => {
        const onValueChange = vi.fn();
        const control = mount({
            value: ["m"],
            collection: collection(SMALL, MEDIUM),
            onValueChange,
        });
        control.update({ collection: collection(SMALL) });
        control.api().setOpen(true);
        control.api().selectValue("s");
        expect(onValueChange).toHaveBeenCalledExactlyOnceWith({
            value: ["s"],
            items: [SMALL],
        });
        expect(selected(control)).toEqual({ items: [MEDIUM], text: "Medium" });
        control.update({ value: ["s"] });
        expect(selected(control)).toEqual({ items: [SMALL], text: "Small" });
        control.stop();
    });

    it("selects a value programmatically via selectValue while closed", () => {
        const control = mount({
            collection: collection(SMALL, MEDIUM),
        });
        expect(control.api().open).toBe(false);
        control.api().selectValue("m");
        expect(control.api().value).toEqual(["m"]);
        expect(selected(control)).toEqual({ items: [MEDIUM], text: "Medium" });
        control.stop();
    });

    it("does not mutate value on CONTENT.ENTER or CONTENT.SPACE when readOnly", () => {
        const control = mount({
            readOnly: true,
            defaultValue: ["s"],
            collection: collection(SMALL, MEDIUM),
        });
        control.service.send({ type: "CONTROLLED.OPEN" });
        control.service.send({ type: "HIGHLIGHTED_VALUE.SET", value: "m" });
        control.service.send({ type: "CONTENT.ENTER" });
        control.service.send({ type: "CONTENT.SPACE" });
        expect(control.api().value).toEqual(["s"]);
        control.stop();
    });

    it("restores trigger focus when a controlled select closes with restoreFocus", () => {
        const focus = vi.fn<() => void>();
        let current: Partial<select.Props<unknown>> = {
            id: "size",
            open: true,
            collection: collection(SMALL, MEDIUM),
        };
        const { service } = createTestMachine(select.machine, current, {
            focus: {
                focus,
                blur: vi.fn<() => void>(),
                isFocusWithin: () => false,
            },
        });
        focus.mockClear();
        service.send({ type: "CLOSE", restoreFocus: true });
        expect(focus).not.toHaveBeenCalled();
        current = { ...current, open: false };
        service.updateProps(current);
        expect(focus).toHaveBeenCalledExactlyOnceWith("trigger");
        service.stop();
    });
});
