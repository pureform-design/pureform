import { createInteractionSource } from "@pureform/binding-core/interaction";
import { createTestMachine } from "@pureform/fsm-core/testing";
import { describe, expect, it, vi } from "vitest";

import * as combobox from "./index";

interface Option {
    readonly value: string;
    readonly label: string;
    readonly disabled?: boolean;
}

const OPTIONS: Option[] = [
    { value: "apple", label: "Apple" },
    { value: "banana", label: "Banana", disabled: true },
    { value: "cherry", label: "Cherry" },
];

const makeCollection = (items: Option[] = OPTIONS) =>
    combobox.collection<Option>({
        items,
        itemToValue: (item) => item.value,
        itemToString: (item) => item.label,
        isItemDisabled: (item) => Boolean(item.disabled),
    });

describe("combobox machine (pure FSM)", () => {
    it("opens on input change, navigates skipping disabled items, and selects an item", () => {
        const onValueChange = vi.fn();
        const onInputValueChange = vi.fn();
        const onSelect = vi.fn();
        const t = createTestMachine(combobox.machine, {
            id: "cb",
            collection: makeCollection(),
            onValueChange,
            onInputValueChange,
            onSelect,
        });
        const api = () => combobox.createApi(t.service);

        expect(api().open).toBe(false);

        t.service.send({ type: "INPUT.CHANGE", value: "a" });
        expect(api().open).toBe(true);
        expect(api().inputValue).toBe("a");
        expect(onInputValueChange).toHaveBeenCalledWith({
            inputValue: "a",
            reason: "input-change",
        });

        t.service.send({ type: "HIGHLIGHT.NEXT" });
        expect(api().highlightedValue).toBe("apple");
        t.service.send({ type: "HIGHLIGHT.NEXT" });
        // Skips disabled "banana"
        expect(api().highlightedValue).toBe("cherry");

        api().selectValue("cherry");
        expect(api().value).toEqual(["cherry"]);
        expect(api().inputValue).toBe("Cherry");
        expect(api().open).toBe(false);
        expect(onSelect).toHaveBeenCalledWith({
            value: ["cherry"],
            itemValue: "cherry",
        });
        expect(onValueChange).toHaveBeenCalledWith({
            value: ["cherry"],
            items: [OPTIONS[2]],
        });

        t.service.stop();
    });

    it("preserves typed text under selectionBehavior='preserve' when controlled value is rejected", () => {
        const onValueChange = vi.fn();
        const props: combobox.Props = {
            id: "cb-ctrl",
            collection: makeCollection(),
            value: [],
            selectionBehavior: "preserve",
            onValueChange,
        };
        const t = createTestMachine(combobox.machine, props);
        const api = () => combobox.createApi(t.service);

        t.service.send({ type: "INPUT.CHANGE", value: "ch" });
        expect(api().inputValue).toBe("ch");

        // Owner does not update `value`, so inputValue stays "ch"
        api().selectValue("cherry");
        expect(onValueChange).toHaveBeenCalledWith({
            value: ["cherry"],
            items: [OPTIONS[2]],
        });
        expect(api().inputValue).toBe("ch");

        // Once owner updates `value` prop, inputValue syncs to label
        t.service.updateProps({ ...props, value: ["cherry"] });
        expect(api().inputValue).toBe("Cherry");

        t.service.stop();
    });

    it("reverts inputValue on blur when allowCustomValue is false", () => {
        const t = createTestMachine(combobox.machine, {
            id: "cb-blur",
            collection: makeCollection(),
            defaultValue: ["apple"],
            defaultInputValue: "Apple",
            allowCustomValue: false,
        });
        const api = () => combobox.createApi(t.service);

        t.service.send({ type: "INPUT.CHANGE", value: "not-an-option" });
        expect(api().inputValue).toBe("not-an-option");

        t.service.send({ type: "INPUT.BLUR" });
        expect(api().inputValue).toBe("Apple");

        t.service.stop();
    });

    it("syncs hover interaction sources on highlight and clears on typing, close, or disable", () => {
        const appleSource = createInteractionSource();
        const events: string[] = [];
        appleSource.subscribe((interaction) => events.push(interaction.type));

        const props: combobox.Props = {
            id: "cb-hover",
            collection: makeCollection(),
            defaultOpen: true,
            itemInteractionSource: (v) =>
                v === "apple" ? appleSource : undefined,
        };
        const t = createTestMachine(combobox.machine, props);

        t.service.send({ type: "HIGHLIGHT.FIRST" });
        expect(events).toEqual(["hoverEnter"]);

        // Typing clears highlight and exits hover
        t.service.send({ type: "INPUT.CHANGE", value: "a" });
        expect(events).toEqual(["hoverEnter", "hoverExit"]);
        expect(combobox.createApi(t.service).highlightedValue).toBeNull();

        t.service.send({ type: "HIGHLIGHT.FIRST" });
        expect(events).toEqual(["hoverEnter", "hoverExit", "hoverEnter"]);

        t.service.updateProps({ ...props, disabled: true });
        expect(events).toEqual([
            "hoverEnter",
            "hoverExit",
            "hoverEnter",
            "hoverExit",
        ]);
        expect(combobox.createApi(t.service).open).toBe(false);

        t.service.stop();
    });

    it("wraps highlight across ends when loopFocus is true and clamps when false", () => {
        const looping = createTestMachine(combobox.machine, {
            id: "cb-loop",
            collection: makeCollection(),
            defaultOpen: true,
            loopFocus: true,
        });
        looping.service.send({ type: "HIGHLIGHT.LAST" });
        expect(combobox.createApi(looping.service).highlightedValue).toBe(
            "cherry",
        );
        looping.service.send({ type: "HIGHLIGHT.NEXT" });
        expect(combobox.createApi(looping.service).highlightedValue).toBe(
            "apple",
        );
        looping.service.send({ type: "HIGHLIGHT.PREV" });
        expect(combobox.createApi(looping.service).highlightedValue).toBe(
            "cherry",
        );
        looping.service.stop();

        const nonLooping = createTestMachine(combobox.machine, {
            id: "cb-noloop",
            collection: makeCollection(),
            defaultOpen: true,
            loopFocus: false,
        });
        nonLooping.service.send({ type: "HIGHLIGHT.LAST" });
        nonLooping.service.send({ type: "HIGHLIGHT.NEXT" });
        expect(combobox.createApi(nonLooping.service).highlightedValue).toBe(
            "cherry",
        );
        nonLooping.service.send({ type: "HIGHLIGHT.FIRST" });
        nonLooping.service.send({ type: "HIGHLIGHT.PREV" });
        expect(combobox.createApi(nonLooping.service).highlightedValue).toBe(
            "apple",
        );
        nonLooping.service.stop();
    });

    it("rejects missing items in ITEM.SELECT and clears highlight when collection removes it", () => {
        const onSelect = vi.fn();
        const t = createTestMachine(combobox.machine, {
            id: "cb-missing",
            collection: makeCollection(),
            defaultOpen: true,
            onSelect,
        });
        t.service.send({ type: "HIGHLIGHT.SET", value: "cherry" });
        expect(combobox.createApi(t.service).highlightedValue).toBe("cherry");

        const smaller = makeCollection([{ value: "apple", label: "Apple" }]);
        t.service.updateProps({
            id: "cb-missing",
            collection: smaller,
            defaultOpen: true,
            onSelect,
        });
        expect(combobox.createApi(t.service).highlightedValue).toBeNull();

        t.service.send({ type: "ITEM.SELECT", value: "cherry" });
        expect(onSelect).not.toHaveBeenCalled();
        expect(combobox.createApi(t.service).open).toBe(true);
        t.service.stop();
    });

    it("syncs hover from controlled highlightedValue owner updates and ignores rejected highlights", () => {
        const sources = new Map<
            string,
            ReturnType<typeof createInteractionSource>
        >();
        const sourceFor = (v: string) => {
            if (!sources.has(v)) sources.set(v, createInteractionSource());
            return sources.get(v)!;
        };
        const t = createTestMachine(combobox.machine, {
            id: "cb-ctrl-hl",
            collection: makeCollection(),
            defaultOpen: true,
            highlightedValue: null,
            itemInteractionSource: sourceFor,
        });

        t.service.send({ type: "HIGHLIGHT.SET", value: "apple" });
        expect(combobox.createApi(t.service).highlightedValue).toBeNull();
        expect(sourceFor("apple").state.hovered).toBe(false);

        t.service.updateProps({
            id: "cb-ctrl-hl",
            collection: makeCollection(),
            defaultOpen: true,
            highlightedValue: "cherry",
            itemInteractionSource: sourceFor,
        });
        expect(sourceFor("cherry").state.hovered).toBe(true);

        t.service.stop();
        expect(sourceFor("cherry").state.hovered).toBe(false);
    });

    it("syncs async label on collection arrival without clobbering user typing", () => {
        const empty = makeCollection([]);
        const t1 = createTestMachine(combobox.machine, {
            id: "cb-async-1",
            collection: empty,
            value: ["cherry"],
        });
        expect(combobox.createApi(t1.service).inputValue).toBe("");
        t1.service.updateProps({
            id: "cb-async-1",
            collection: makeCollection(),
            value: ["cherry"],
        });
        expect(combobox.createApi(t1.service).inputValue).toBe("Cherry");
        t1.service.stop();

        const t2 = createTestMachine(combobox.machine, {
            id: "cb-async-2",
            collection: empty,
            value: ["cherry"],
        });
        t2.service.send({ type: "INPUT.CHANGE", value: "ch" });
        t2.service.updateProps({
            id: "cb-async-2",
            collection: makeCollection(),
            value: ["cherry"],
        });
        expect(combobox.createApi(t2.service).inputValue).toBe("ch");
        t2.service.stop();
    });

    it("supports inputBehavior autohighlight and autocomplete", () => {
        const autoHl = createTestMachine(combobox.machine, {
            id: "cb-autohl",
            collection: makeCollection(),
            inputBehavior: "autohighlight",
        });
        autoHl.service.send({ type: "INPUT.CHANGE", value: "a" });
        expect(combobox.createApi(autoHl.service).highlightedValue).toBe(
            "apple",
        );
        expect(combobox.createApi(autoHl.service).inputValue).toBe("a");
        autoHl.service.stop();

        const autoComp = createTestMachine(combobox.machine, {
            id: "cb-autocomp",
            collection: makeCollection(),
            inputBehavior: "autocomplete",
            defaultOpen: true,
        });
        autoComp.service.send({ type: "HIGHLIGHT.FIRST" });
        expect(combobox.createApi(autoComp.service).highlightedValue).toBe(
            "apple",
        );
        expect(combobox.createApi(autoComp.service).inputValue).toBe("Apple");

        autoComp.service.send({ type: "HIGHLIGHT.NEXT" });
        expect(combobox.createApi(autoComp.service).highlightedValue).toBe(
            "cherry",
        );
        expect(combobox.createApi(autoComp.service).inputValue).toBe("Cherry");
        autoComp.service.stop();
    });

    it("supports openOnChange predicate, API properties, syncSelectedItems, reposition, and single-item clearValue", () => {
        const collection = makeCollection();
        const t = createTestMachine(combobox.machine, {
            id: "cb-parity",
            collection,
            multiple: true,
            loading: true,
            defaultValue: ["apple", "cherry"],
            openOnChange: ({ inputValue }) => inputValue.length >= 2,
        });
        const api = () => combobox.createApi(t.service);

        expect(api().loading).toBe(true);
        expect(api().multiple).toBe(true);
        expect(api().hasSelectedItems).toBe(true);
        expect(api().collection).toBe(collection);
        expect(api().focused).toBe(false);

        t.service.send({ type: "INPUT.FOCUS" });
        expect(api().focused).toBe(true);

        // openOnChange predicate: 1 char stays closed, 2 chars opens
        t.service.send({ type: "INPUT.CHANGE", value: "a" });
        expect(api().open).toBe(false);
        t.service.send({ type: "INPUT.CHANGE", value: "ap" });
        expect(api().open).toBe(true);

        // single-item clearValue removes only "apple"
        api().clearValue("apple");
        expect(api().value).toEqual(["cherry"]);
        expect(api().hasSelectedItems).toBe(true);

        // syncSelectedItems restores inputValue from selected items
        api().setInputValue("typed");
        api().syncSelectedItems();
        expect(api().inputValue).toBe("Cherry");

        // reposition updates currentPlacement
        api().reposition({ placement: "top-start" });
        expect(api().currentPlacement).toBe("top-start");

        // full clearValue clears everything
        api().clearValue();
        expect(api().value).toEqual([]);
        expect(api().hasSelectedItems).toBe(false);

        t.service.send({ type: "INPUT.BLUR" });
        expect(api().focused).toBe(false);
        t.service.stop();
    });
});
