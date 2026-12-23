// Pure headless unit tests for the select state machine (zero DOM, zero Zag).

import { createInteractionSource } from "@pureform/binding-core/interaction";
import { createTestMachine } from "@pureform/fsm-host/testing";
import { describe, expect, it, vi } from "vitest";

import * as select from ".";

interface Fruit {
    readonly value: string;
    readonly label: string;
    readonly disabled?: boolean;
}

const FRUITS: Fruit[] = [
    { value: "apple", label: "Apple" },
    { value: "banana", label: "Banana" },
    { value: "cherry", label: "Cherry", disabled: true },
    { value: "date", label: "Date" },
];

function makeCollection(items: Fruit[] = FRUITS) {
    return select.collection<Fruit>({
        items,
        itemToValue: (item) => item.value,
        itemToString: (item) => item.label,
        isItemDisabled: (item) => Boolean(item.disabled),
    });
}

function setup(initialProps: Partial<select.Props<unknown>> = {}) {
    let currentProps: Partial<select.Props<unknown>> = {
        id: "fruit",
        collection: makeCollection(),
        ...initialProps,
    };
    const { service, host, parts } = createTestMachine(
        select.machine,
        currentProps,
    );
    return {
        service,
        host,
        parts,
        get state() {
            return service.state.get();
        },
        send: service.send,
        setProps(next: Partial<select.Props<unknown>>) {
            currentProps = { ...currentProps, ...next };
            service.updateProps(currentProps);
        },
        stop: () => service.stop(),
    };
}

describe("select machine (headless)", () => {
    it("opens on trigger click, selects an item, and closes with focus restore", () => {
        const onValueChange = vi.fn();
        const onOpenChange = vi.fn();
        const harness = setup({ onValueChange, onOpenChange });

        expect(select.createApi(harness.service).open).toBe(false);
        harness.send({ type: "TRIGGER.CLICK" });
        expect(harness.state).toBe("open");
        expect(select.createApi(harness.service).open).toBe(true);
        expect(select.createApi(harness.service).highlightedValue).toBeNull();
        expect(onOpenChange).toHaveBeenCalledWith({ open: true });

        harness.send({ type: "ITEM.CLICK", value: "banana" });
        const api = select.createApi(harness.service);
        expect(api.open).toBe(false);
        expect(api.value).toEqual(["banana"]);
        expect(api.valueAsString).toBe("Banana");
        expect(onValueChange).toHaveBeenCalledWith({
            value: ["banana"],
            items: [FRUITS[1]],
        });
        expect(harness.host.focus.focused).toContain("trigger");
        harness.stop();
    });

    it("skips disabled items during keyboard navigation", () => {
        const harness = setup();
        harness.send({ type: "TRIGGER.FOCUS" });
        harness.send({ type: "TRIGGER.ARROW_DOWN" });
        expect(select.createApi(harness.service).highlightedValue).toBe(
            "apple",
        );

        harness.send({ type: "CONTENT.ARROW_DOWN" });
        expect(select.createApi(harness.service).highlightedValue).toBe(
            "banana",
        );

        // cherry is disabled -> skips to date
        harness.send({ type: "CONTENT.ARROW_DOWN" });
        expect(select.createApi(harness.service).highlightedValue).toBe("date");

        harness.send({ type: "CONTENT.ENTER" });
        expect(select.createApi(harness.service).value).toEqual(["date"]);
        expect(select.createApi(harness.service).open).toBe(false);
        harness.stop();
    });

    it("supports multiple selection without closing on select", () => {
        const harness = setup({ multiple: true });
        harness.send({ type: "TRIGGER.CLICK" });
        harness.send({ type: "ITEM.CLICK", value: "apple" });
        harness.send({ type: "ITEM.CLICK", value: "date" });

        let api = select.createApi(harness.service);
        expect(api.open).toBe(true);
        expect(api.value).toEqual(["apple", "date"]);
        expect(api.valueAsString).toBe("Apple, Date");

        // Clicking again deselects
        harness.send({ type: "ITEM.CLICK", value: "apple" });
        api = select.createApi(harness.service);
        expect(api.value).toEqual(["date"]);
        harness.stop();
    });

    it("opens on typeahead while focused and highlights the matching item", () => {
        const harness = setup();
        harness.send({ type: "TRIGGER.FOCUS" });
        harness.send({ type: "TRIGGER.TYPEAHEAD", key: "d" });

        const api = select.createApi(harness.service);
        expect(api.open).toBe(true);
        expect(api.highlightedValue).toBe("date");
        expect(api.value).toEqual([]);
        harness.stop();
    });

    it("steps closed selection with sideways arrows, honoring dir=rtl", () => {
        const harness = setup({ dir: "rtl", defaultValue: ["banana"] });
        harness.send({ type: "TRIGGER.FOCUS" });
        // In RTL, ArrowLeft moves forward -> date (skipping disabled cherry)
        harness.send({ type: "TRIGGER.ARROW_LEFT" });
        expect(select.createApi(harness.service).value).toEqual(["date"]);
        expect(select.createApi(harness.service).open).toBe(false);
        harness.stop();
    });

    it("dismisses via Escape and outside interaction through dismissLayer host", () => {
        const harness = setup();
        harness.send({ type: "TRIGGER.CLICK" });
        expect(select.createApi(harness.service).open).toBe(true);

        harness.host.dismissLayer.triggerEscape();
        expect(select.createApi(harness.service).open).toBe(false);
        expect(harness.host.focus.focused).toContain("trigger");

        harness.send({ type: "TRIGGER.CLICK" });
        harness.host.dismissLayer.triggerInteractOutside();
        expect(select.createApi(harness.service).open).toBe(false);
        expect(select.createApi(harness.service).focused).toBe(false);
        harness.stop();
    });

    it("remembers selected item labels after the item leaves the collection", () => {
        const harness = setup({ defaultValue: ["banana"] });
        expect(select.createApi(harness.service).valueAsString).toBe("Banana");

        harness.setProps({
            collection: makeCollection([FRUITS[0]!, FRUITS[3]!]),
        });
        expect(select.createApi(harness.service).valueAsString).toBe("Banana");
        harness.stop();
    });

    it("emits hoverEnter/hoverExit to per-item interaction sources as highlight moves", () => {
        const appleSource = createInteractionSource();
        const bananaSource = createInteractionSource();
        const sources: Record<string, typeof appleSource> = {
            apple: appleSource,
            banana: bananaSource,
        };
        const harness = setup({
            itemInteractionSource: (v) => sources[v],
        });

        harness.send({ type: "TRIGGER.CLICK" });
        expect(appleSource.state.hovered).toBe(false);
        expect(bananaSource.state.hovered).toBe(false);

        harness.send({ type: "CONTENT.ARROW_DOWN" });
        expect(appleSource.state.hovered).toBe(true);
        expect(bananaSource.state.hovered).toBe(false);

        harness.send({ type: "CONTENT.ARROW_DOWN" });
        expect(appleSource.state.hovered).toBe(false);
        expect(bananaSource.state.hovered).toBe(true);

        harness.send({ type: "CLOSE" });
        expect(bananaSource.state.hovered).toBe(false);
        harness.stop();
    });

    it("tracks fieldsetDisabled through formControl host and closes when disabled", () => {
        const harness = setup();
        harness.send({ type: "TRIGGER.CLICK" });
        expect(select.createApi(harness.service).open).toBe(true);

        harness.host.formControl.setFieldsetDisabled(true);
        expect(select.createApi(harness.service).disabled).toBe(true);
        expect(select.createApi(harness.service).open).toBe(false);
        harness.stop();
    });
});
