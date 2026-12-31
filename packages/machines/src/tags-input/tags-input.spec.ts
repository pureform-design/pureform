import {
    createService,
    type Machine,
    type MachineProps,
    type MachineSchema,
} from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as tagsInput from ".";

function createTestService<S extends MachineSchema>(
    machine: Machine<S>,
    initialProps: MachineProps<S>,
) {
    let currentProps = initialProps;
    const service = createService(machine, { props: currentProps });
    service.start();
    return {
        service,
        send: service.send,
        state: () => service.state.get(),
        context: <K extends keyof S["context"] & string>(key: K) =>
            service.context.get(key),
        updateProps: (next: MachineProps<S>) => {
            currentProps = { ...currentProps, ...next };
            service.updateProps(currentProps);
        },
        stop: () => service.stop(),
    };
}

describe("tags-input machine (headless)", () => {
    it("adds typed tags on Enter and via delimiter", () => {
        const onValueChange = vi.fn();
        const t = createTestService(tagsInput.machine, {
            id: "tags",
            defaultValue: ["red"],
            onValueChange,
        });
        const api = () => tagsInput.createApi(t.service);

        t.send({ type: "INPUT.FOCUS" });
        t.send({ type: "INPUT.CHANGE", value: "blue" });
        expect(api().inputValue).toBe("blue");

        t.send({ type: "INPUT.ENTER" });
        expect(api().value).toEqual(["red", "blue"]);
        expect(api().valueAsString).toBe("red, blue");
        expect(api().inputValue).toBe("");
        expect(onValueChange).toHaveBeenLastCalledWith({
            value: ["red", "blue"],
        });

        // Delimiter splits into tags and leaves trailing text
        t.send({ type: "INPUT.CHANGE", value: "green,yel" });
        expect(api().value).toEqual(["red", "blue", "green"]);
        expect(api().inputValue).toBe("yel");
        t.stop();
    });

    it("highlights and removes tags with Backspace and Arrow keys", () => {
        const t = createTestService(tagsInput.machine, {
            id: "tags",
            defaultValue: ["red", "blue"],
        });
        const api = () => tagsInput.createApi(t.service);

        t.send({ type: "INPUT.FOCUS" });
        t.send({ type: "INPUT.BACKSPACE" });
        expect(t.state()).toBe("navigating:tag");
        expect(api().highlightedTagId).toBe("tags-input:tags:tag:blue:1");

        t.send({ type: "INPUT.ARROW_LEFT" });
        expect(api().highlightedTagId).toBe("tags-input:tags:tag:red:0");

        t.send({ type: "INPUT.ARROW_RIGHT" });
        expect(api().highlightedTagId).toBe("tags-input:tags:tag:blue:1");

        // ArrowRight from last tag returns to focused:input
        t.send({ type: "INPUT.ARROW_RIGHT" });
        expect(t.state()).toBe("focused:input");
        expect(api().highlightedTagId).toBeNull();

        // Backspace twice removes last tag
        t.send({ type: "INPUT.BACKSPACE" });
        t.send({ type: "INPUT.BACKSPACE" });
        expect(api().value).toEqual(["red"]);
        expect(api().highlightedTagId).toBe("tags-input:tags:tag:red:0");
        t.stop();
    });

    it("does not edit in place unless editable is true", () => {
        const t = createTestService(tagsInput.machine, {
            id: "tags",
            defaultValue: ["red"],
        });
        const api = () => tagsInput.createApi(t.service);
        const id = api().getItemState({ index: 0, value: "red" }).id;

        t.send({ type: "TAG.DBLCLICK", id, value: "red" });
        expect(api().getItemState({ index: 0, value: "red" }).editing).toBe(
            false,
        );

        t.updateProps({ editable: true });
        t.send({ type: "TAG.DBLCLICK", id, value: "red" });
        expect(api().getItemState({ index: 0, value: "red" }).editing).toBe(
            true,
        );
        t.send({ type: "TAG.INPUT.CHANGE", value: "crimson" });
        t.send({ type: "TAG.INPUT.COMMIT" });
        expect(api().value).toEqual(["crimson"]);
        t.stop();
    });

    it("enforces max, allowDuplicates, validate, and blurBehavior", () => {
        const onValueInvalid = vi.fn();
        const t = createTestService(tagsInput.machine, {
            id: "tags",
            defaultValue: ["a"],
            max: 2,
            blurBehavior: "add",
            onValueInvalid,
        });
        const api = () => tagsInput.createApi(t.service);

        t.send({ type: "INPUT.FOCUS" });
        // Duplicate rejected
        t.send({ type: "INPUT.CHANGE", value: "a" });
        t.send({ type: "INPUT.ENTER" });
        expect(api().value).toEqual(["a"]);
        expect(onValueInvalid).toHaveBeenCalledWith({ reason: "invalidTag" });

        // Blur adds valid input
        t.send({ type: "INPUT.CHANGE", value: "b" });
        t.send({ type: "ROOT.BLUR" });
        expect(api().value).toEqual(["a", "b"]);
        expect(api().inputValue).toBe("");

        // Exceeding max rejected
        t.send({ type: "VALUE.ADD", value: "c" });
        expect(api().value).toEqual(["a", "b"]);
        expect(onValueInvalid).toHaveBeenCalledWith({
            reason: "rangeOverflow",
        });
        t.stop();
    });

    it("deletes a tag by index via TAG.DELETE", () => {
        const t = createTestService(tagsInput.machine, {
            id: "tags",
            defaultValue: ["red", "blue"],
        });
        t.send({ type: "TAG.DELETE", index: 0, value: "red" });
        expect(tagsInput.createApi(t.service).value).toEqual(["blue"]);
        t.stop();
    });

    it("reconciles highlightedTagId on VALUE.SET and VALUE.UPDATE", () => {
        const t = createTestService(tagsInput.machine, {
            id: "tags",
            defaultValue: ["red", "blue"],
        });
        const api = () => tagsInput.createApi(t.service);

        t.send({ type: "INPUT.FOCUS" });
        t.send({ type: "INPUT.ARROW_LEFT" });
        expect(api().highlightedTagId).toBe(
            api().getItemState({ index: 1, value: "blue" }).id,
        );

        // Updating the highlighted tag keeps highlight pointing to its new ID
        api().setValueAtIndex(1, "green");
        expect(api().value).toEqual(["red", "green"]);
        expect(api().highlightedTagId).toBe(
            api().getItemState({ index: 1, value: "green" }).id,
        );

        // Replacing values without the highlighted tag clears highlight
        api().setValue(["yellow"]);
        expect(api().highlightedTagId).toBeNull();
        t.stop();
    });

    it("retains rejected delimiter tokens in inputValue instead of dropping them", () => {
        const t = createTestService(tagsInput.machine, {
            id: "tags",
            defaultValue: ["red"],
            allowDuplicates: false,
        });
        const api = () => tagsInput.createApi(t.service);

        t.send({ type: "INPUT.FOCUS" });
        t.send({ type: "INPUT.CHANGE", value: "red," });
        expect(api().value).toEqual(["red"]);
        expect(api().inputValue).toBe("red");
        t.stop();
    });

    it("preserves highlight when controlled owner rejects TAG.DELETE and exits navigating:tag when accepted value drops highlight", () => {
        const t = createTestService(tagsInput.machine, {
            id: "tags-ctrl",
            value: ["red", "blue"],
        });
        const api = () => tagsInput.createApi(t.service);

        t.send({ type: "INPUT.FOCUS" });
        t.send({ type: "INPUT.BACKSPACE" });
        const blueId = api().getItemState({ index: 1, value: "blue" }).id;
        expect(t.state()).toBe("navigating:tag");
        expect(api().highlightedTagId).toBe(blueId);

        // Controlled owner ignores deletion proposal -> highlight remains valid
        t.send({ type: "TAG.DELETE", index: 0 });
        expect(api().highlightedTagId).toBe(blueId);
        expect(t.state()).toBe("navigating:tag");

        // Controlled owner later replaces value without highlighted tag -> clears highlight and returns to focused:input
        t.service.updateProps({
            id: "tags-ctrl",
            value: ["yellow"],
        });
        expect(api().highlightedTagId).toBeNull();
        expect(t.state()).toBe("focused:input");
        t.stop();
    });

    it("supports atMax, allowOverflow, sanitizeValue, focus(), single-tag clearValue(id), and form/fieldset tracking", () => {
        const t = createTestService(tagsInput.machine, {
            id: "tags-parity",
            defaultValue: ["alpha", "beta"],
            max: 2,
            allowOverflow: true,
            sanitizeValue: (v) => v.trim().toLowerCase(),
        });
        const api = () => tagsInput.createApi(t.service);

        expect(api().atMax).toBe(true);

        // focus() transitions to focused:input
        api().focus();
        expect(api().focused).toBe(true);
        expect(t.state()).toBe("focused:input");

        // allowOverflow permits adding past max; sanitizeValue normalizes tag
        api().addValue("  GAMMA  ");
        expect(api().value).toEqual(["alpha", "beta", "gamma"]);
        expect(api().atMax).toBe(true);

        // single-tag clearValue(id) removes only the targeted tag
        const betaId = api().getItemState({ index: 1, value: "beta" }).id;
        api().clearValue(betaId);
        expect(api().value).toEqual(["alpha", "gamma"]);

        // clearValue() without id clears all tags
        api().clearValue();
        expect(api().value).toEqual([]);
        expect(api().atMax).toBe(false);

        // FORM.RESET restores initial defaultValue
        t.send({ type: "FORM.RESET" });
        expect(api().value).toEqual(["alpha", "beta"]);

        // FIELDSET.DISABLED_CHANGE disables interactions
        t.send({ type: "FIELDSET.DISABLED_CHANGE", disabled: true });
        expect(api().disabled).toBe(true);
        api().addValue("delta");
        expect(api().value).toEqual(["alpha", "beta"]);

        t.stop();
    });
});
