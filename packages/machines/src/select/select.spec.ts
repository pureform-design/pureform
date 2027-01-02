// Pure headless unit tests for the select state machine (zero DOM, zero Zag).

import { createInteractionSource } from "@pureform/binding-core/interaction";
import { createService } from "@pureform/fsm-core";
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
        expect(onOpenChange).toHaveBeenCalledWith({ open: true, value: [] });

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

    it("synthesizes item press/release for keyboard and virtual clicks while deduplicating pointer clicks", () => {
        const appleSource = createInteractionSource();
        const events: string[] = [];
        appleSource.subscribe((event) => {
            if (event.type === "press" || event.type === "release") {
                events.push(
                    event.type === "press"
                        ? `press:${event.pointer}`
                        : "release",
                );
            }
        });

        const harness = setup({
            closeOnSelect: false,
            itemInteractionSource: (v) =>
                v === "apple" ? appleSource : undefined,
        });
        harness.send({ type: "TRIGGER.CLICK" });
        harness.send({ type: "CONTENT.ARROW_DOWN" });

        // Enter emits a keyboard press/release pair
        harness.send({ type: "CONTENT.ENTER" });
        expect(events).toEqual(["press:keyboard", "release"]);

        // Space emits a keyboard press/release pair
        events.length = 0;
        harness.send({ type: "CONTENT.SPACE" });
        expect(events).toEqual(["press:keyboard", "release"]);

        // Click without preceding pointer press emits a virtual press/release pair
        events.length = 0;
        harness.send({ type: "ITEM.CLICK", value: "apple" });
        expect(events).toEqual(["press:virtual", "release"]);

        // Physical pointer press -> release -> click emits only one pair
        events.length = 0;
        harness.send({
            type: "ITEM.PRESS.START",
            value: "apple",
            origin: { x: 0.5, y: 0.5 },
            pointer: "mouse",
        });
        harness.send({ type: "ITEM.PRESS.END" });
        harness.send({ type: "ITEM.CLICK", value: "apple" });
        expect(events).toEqual(["press:mouse", "release"]);

        harness.stop();
    });

    it("clears pending pointer-click deduplication without a timer host", async () => {
        const appleSource = createInteractionSource();
        const events: string[] = [];
        appleSource.subscribe((event) => {
            if (event.type === "press" || event.type === "release") {
                events.push(
                    event.type === "press"
                        ? `press:${event.pointer}`
                        : "release",
                );
            }
        });

        const service = createService(select.machine, {
            props: {
                id: "select-no-timer",
                collection: makeCollection(),
                closeOnSelect: false,
                itemInteractionSource: (v) =>
                    v === "apple" ? appleSource : undefined,
            },
            host: {},
        });
        service.start();
        service.send({ type: "TRIGGER.CLICK" });

        // Release without a subsequent click (e.g. pointerup outside the item)
        service.send({
            type: "ITEM.PRESS.START",
            value: "apple",
            origin: { x: 0.5, y: 0.5 },
            pointer: "mouse",
        });
        service.send({ type: "ITEM.PRESS.END" });
        expect(events).toEqual(["press:mouse", "release"]);

        // Flush macrotask queue so the timerless fallback clears pending state
        await new Promise((resolve) => setTimeout(resolve, 0));

        // A later click-only activation must still synthesize virtual press/release
        events.length = 0;
        service.send({ type: "ITEM.CLICK", value: "apple" });
        expect(events).toEqual(["press:virtual", "release"]);

        // Pointer press -> release -> microtask checkpoint -> click still deduplicates without a timer
        events.length = 0;
        service.send({
            type: "ITEM.PRESS.START",
            value: "apple",
            origin: { x: 0.5, y: 0.5 },
            pointer: "mouse",
        });
        service.send({ type: "ITEM.PRESS.END" });
        await Promise.resolve();
        service.send({ type: "ITEM.CLICK", value: "apple" });
        expect(events).toEqual(["press:mouse", "release"]);

        service.stop();
    });

    it("preserves falsy items such as 0 during pointer move and collection updates", () => {
        const zeroSource = createInteractionSource();
        const makeNumeric = (items: number[]) =>
            select.collection<unknown>({
                items,
                itemToValue: (item) => String(item),
                itemToString: (item) => String(item),
            });

        const harness = setup({
            id: "select-numeric",
            collection: makeNumeric([0, 1]),
            itemInteractionSource: (v) => (v === "0" ? zeroSource : undefined),
        });

        harness.send({ type: "TRIGGER.CLICK" });
        harness.send({ type: "ITEM.POINTER_MOVE", value: "0" });
        expect(select.createApi(harness.service).highlightedValue).toBe("0");

        harness.send({
            type: "ITEM.PRESS.START",
            value: "0",
            origin: { x: 0.5, y: 0.5 },
            pointer: "mouse",
        });
        expect(zeroSource.state.pressed).toBe(true);

        // Updating the collection while keeping 0 must not cancel highlight, hover, or press.
        harness.setProps({
            collection: makeNumeric([0, 1, 2]),
        });
        expect(select.createApi(harness.service).highlightedValue).toBe("0");
        expect(zeroSource.state.pressed).toBe(true);

        harness.stop();
    });

    it("blocks ITEM.CLICK and ITEM.PRESS.START when an open select becomes readOnly", () => {
        const onValueChange = vi.fn();
        const itemSource = createInteractionSource();
        const harness = setup({
            id: "select-readonly",
            onValueChange,
            itemInteractionSource: (v) =>
                v === "banana" ? itemSource : undefined,
        });

        harness.send({ type: "TRIGGER.CLICK" });
        expect(select.createApi(harness.service).open).toBe(true);

        harness.setProps({ readOnly: true });
        harness.send({
            type: "ITEM.PRESS.START",
            value: "banana",
            origin: "center",
            pointer: "mouse",
        });
        harness.send({ type: "ITEM.CLICK", value: "banana" });

        expect(itemSource.state.pressed).toBe(false);
        expect(select.createApi(harness.service).value).toEqual([]);
        expect(onValueChange).not.toHaveBeenCalled();
        harness.stop();
    });

    it("honors positioning.strategy in trackPositioning", () => {
        const harness = setup({
            id: "select-strategy",
            positioning: { strategy: "absolute", placement: "top-start" },
        });

        harness.send({ type: "TRIGGER.CLICK" });
        expect(harness.host.position.activeTrackers).toHaveLength(1);
        expect(harness.host.position.activeTrackers[0]?.strategy).toBe(
            "absolute",
        );

        harness.host.position.activeTrackers[0]?.onUpdate?.({
            x: 12,
            y: 34,
            placement: "top-start",
            anchorWidth: 120,
        });
        const style = select.createApi(harness.service).positionStyle;
        expect(style.position).toBe("absolute");
        expect(style.left).toBe("12px");
        expect(style.top).toBe("34px");
        harness.stop();
    });

    it("supports deselectable single-select, onSelect, selectAll, single-item clearValue, reposition, and OpenChangeDetails.value", () => {
        const onSelect = vi.fn();
        const onOpenChange = vi.fn();
        const harness = setup({
            id: "select-parity",
            deselectable: true,
            closeOnSelect: false,
            onSelect,
            onOpenChange,
        });

        harness.send({ type: "TRIGGER.CLICK" });
        expect(onOpenChange).toHaveBeenLastCalledWith({
            open: true,
            value: [],
        });

        harness.send({ type: "ITEM.CLICK", value: "apple" });
        expect(select.createApi(harness.service).value).toEqual(["apple"]);
        expect(onSelect).toHaveBeenCalledWith({
            value: "apple",
            item: FRUITS[0],
        });

        // Clicking selected item again deselects when deselectable: true
        onSelect.mockClear();
        harness.send({ type: "ITEM.CLICK", value: "apple" });
        expect(select.createApi(harness.service).value).toEqual([]);
        expect(onSelect).not.toHaveBeenCalled();

        // selectAll selects all enabled items (skipping disabled cherry)
        select.createApi(harness.service).selectAll();
        expect(select.createApi(harness.service).value).toEqual([
            "apple",
            "banana",
            "date",
        ]);

        // Single-item clearValue removes only that value
        select.createApi(harness.service).clearValue("banana");
        expect(select.createApi(harness.service).value).toEqual([
            "apple",
            "date",
        ]);

        // clearValue() with no args clears all
        select.createApi(harness.service).clearValue();
        expect(select.createApi(harness.service).value).toEqual([]);

        // reposition updates placement
        select.createApi(harness.service).reposition({ placement: "top-end" });
        expect(select.createApi(harness.service).currentPlacement).toBe(
            "top-end",
        );

        select.createApi(harness.service).setValue(["date"]);
        harness.send({ type: "CLOSE", restoreFocus: false });
        expect(onOpenChange).toHaveBeenLastCalledWith({
            open: false,
            value: ["date"],
        });
        harness.stop();
    });

    it("respects InteractOutsideHandlers preventDefault on dismiss", () => {
        const onPointerDownOutside = vi.fn((e) => e.preventDefault());
        const onInteractOutside = vi.fn();
        const harness = setup({
            id: "select-outside",
            onPointerDownOutside,
            onInteractOutside,
        });

        harness.send({ type: "TRIGGER.CLICK" });
        expect(select.createApi(harness.service).open).toBe(true);

        harness.host.dismissLayer.triggerInteractOutside();
        expect(onPointerDownOutside).toHaveBeenCalledTimes(1);
        expect(onInteractOutside).not.toHaveBeenCalled();
        expect(select.createApi(harness.service).open).toBe(true);
        harness.stop();
    });

    it("forwards fitViewport and surfaces --available-height and --pf-same-width in positionStyle", () => {
        const harness = setup({
            id: "select-fit-viewport",
            positioning: {
                placement: "bottom-start",
                sameWidth: true,
                fitViewport: true,
                overflowPadding: 12,
            },
        });

        harness.send({ type: "TRIGGER.CLICK" });
        expect(harness.host.position.activeTrackers).toHaveLength(1);
        expect(harness.host.position.activeTrackers[0]?.fitViewport).toBe(true);
        expect(harness.host.position.activeTrackers[0]?.overflowPadding).toBe(
            12,
        );
        expect(harness.host.position.activeTrackers[0]?.sameWidth).toBe(true);

        harness.host.position.activeTrackers[0]?.onUpdate?.({
            x: 16,
            y: 200,
            placement: "bottom-start",
            anchorWidth: 360,
            availableWidth: 366,
            availableHeight: 240,
        });

        const style = select.createApi(harness.service).positionStyle;
        expect(style["--available-height"]).toBe("240px");
        expect(style["--available-width"]).toBe("366px");
        expect(style["--reference-width"]).toBe("360px");
        expect(style["--pf-same-width"]).toBe("360px");
        expect(style.width).toBe("360px");
        expect(style.minWidth).toBe("360px");
        harness.stop();
    });
});
