import {
    createService,
    type Machine,
    type MachineProps,
    type MachineSchema,
} from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as selectionList from "./selection-list";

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

const ITEMS = [
    { value: "inbox", label: "Inbox" },
    { value: "starred", label: "Starred" },
    { value: "sent", label: "Sent", disabled: true },
    { value: "archive", label: "Archive" },
];

const make = (overrides: Partial<selectionList.Props<unknown>> = {}) => {
    const collection = selectionList.collection({ items: ITEMS });
    return createTestService(selectionList.machine, {
        id: "mail",
        collection,
        ...overrides,
    });
};

describe("selection-list machine (headless)", () => {
    it("highlights first enabled item on focus and clears on blur", () => {
        const t = make();
        expect(t.context("focused")).toBe(false);
        expect(t.context("highlightedValue")).toBeNull();

        t.send({ type: "CONTENT.FOCUS" });
        expect(t.context("focused")).toBe(true);
        expect(t.context("highlightedValue")).toBe("inbox");

        t.send({ type: "CONTENT.BLUR" });
        expect(t.context("focused")).toBe(false);
        expect(t.context("highlightedValue")).toBeNull();
        t.stop();
    });

    it("highlights the selected option when focus returns", () => {
        const t = make({ defaultValue: ["starred"] });
        t.send({ type: "CONTENT.FOCUS" });
        expect(t.context("highlightedValue")).toBe("starred");
        t.stop();
    });

    it("skips disabled items when navigating and respects loopFocus", () => {
        const t = make({ loopFocus: true });
        t.send({ type: "CONTENT.FOCUS" });
        expect(t.context("highlightedValue")).toBe("inbox");

        t.send({ type: "HIGHLIGHT.NEXT" });
        expect(t.context("highlightedValue")).toBe("starred");

        // Skips disabled "sent"
        t.send({ type: "HIGHLIGHT.NEXT" });
        expect(t.context("highlightedValue")).toBe("archive");

        // Loops back to "inbox"
        t.send({ type: "HIGHLIGHT.NEXT" });
        expect(t.context("highlightedValue")).toBe("inbox");

        // Loops backward to "archive"
        t.send({ type: "HIGHLIGHT.PREV" });
        expect(t.context("highlightedValue")).toBe("archive");
        t.stop();
    });

    it("supports single selection with optional deselectable", () => {
        const onValueChange = vi.fn();
        const t = make({ onValueChange });
        const api = () => selectionList.createApi(t.service);

        api().selectValue("inbox");
        expect(api().value).toEqual(["inbox"]);
        expect(onValueChange).toHaveBeenLastCalledWith({
            value: ["inbox"],
            items: [ITEMS[0]],
        });

        // Not deselectable by default in single mode
        api().selectValue("inbox");
        expect(api().value).toEqual(["inbox"]);

        // Disabled item cannot be selected
        api().selectValue("sent");
        expect(api().value).toEqual(["inbox"]);

        t.updateProps({ deselectable: true });
        api().selectValue("inbox");
        expect(api().value).toEqual([]);
        t.stop();
    });

    it("supports multiple selection and selectAll", () => {
        const t = make({ selectionMode: "multiple" });
        const api = () => selectionList.createApi(t.service);

        t.send({ type: "ITEM.CLICK", value: "inbox" });
        t.send({ type: "ITEM.CLICK", value: "starred" });
        t.send({ type: "ITEM.CLICK", value: "sent" });
        expect(api().value).toEqual(["inbox", "starred"]);

        // Toggle off
        t.send({ type: "ITEM.CLICK", value: "inbox" });
        expect(api().value).toEqual(["starred"]);

        api().selectAll();
        expect(api().value).toEqual(["starred", "inbox", "archive"]);
        t.stop();
    });

    it("supports typeahead highlight", () => {
        const t = make();
        t.send({ type: "CONTENT.FOCUS" });
        t.send({ type: "HIGHLIGHT.TYPEAHEAD", query: "a" });
        expect(t.context("highlightedValue")).toBe("archive");
        t.stop();
    });

    it("ignores interactions when disabled", () => {
        const t = make({ disabled: true });
        t.send({ type: "CONTENT.FOCUS" });
        t.send({ type: "ITEM.CLICK", value: "inbox" });
        expect(t.context("focused")).toBe(false);
        expect(t.context("value")).toEqual([]);
        t.stop();
    });

    it("clears highlightedValue when the highlighted item is removed from collection", () => {
        const t = make();
        t.send({ type: "CONTENT.FOCUS" });
        t.send({ type: "HIGHLIGHT.SET", value: "archive" });
        expect(t.context("highlightedValue")).toBe("archive");

        const nextCollection = selectionList.collection({
            items: [{ value: "inbox", label: "Inbox" }],
        });
        t.service.updateProps({ id: "list", collection: nextCollection });
        expect(t.context("highlightedValue")).toBeNull();
        t.stop();
    });

    it("applies selectOnHighlight on focus and HIGHLIGHT.SET", () => {
        const t = make({ selectOnHighlight: true });
        t.send({ type: "CONTENT.FOCUS" });
        expect(t.context("value")).toEqual(["inbox"]);

        t.send({ type: "HIGHLIGHT.SET", value: "archive" });
        expect(t.context("value")).toEqual(["archive"]);
        t.stop();
    });

    it("supports extended selection mode with plain, ctrl/meta, and shift clicks", () => {
        const t = make({ selectionMode: "extended" });
        // Plain click replaces selection
        t.send({ type: "ITEM.CLICK", value: "inbox" });
        expect(t.context("value")).toEqual(["inbox"]);
        t.send({ type: "ITEM.CLICK", value: "archive" });
        expect(t.context("value")).toEqual(["archive"]);

        // Ctrl+click toggles individual items
        t.send({ type: "ITEM.CLICK", value: "inbox", ctrlKey: true });
        expect(t.context("value")).toEqual(["archive", "inbox"]);
        t.send({ type: "ITEM.CLICK", value: "archive", metaKey: true });
        expect(t.context("value")).toEqual(["inbox"]);

        // Shift+click selects enabled range (skipping disabled "sent")
        t.send({ type: "ITEM.CLICK", value: "archive", shiftKey: true });
        expect(t.context("value")).toEqual(["inbox", "starred", "archive"]);

        // Plain click on an already-selected item replaces selection with just that item
        t.send({ type: "ITEM.CLICK", value: "inbox" });
        expect(t.context("value")).toEqual(["inbox"]);
        t.send({ type: "ITEM.CLICK", value: "inbox" });
        expect(t.context("value")).toEqual(["inbox"]);

        // Programmatic / keyboard ITEM.SELECT replaces selection in extended mode
        t.send({ type: "ITEM.SELECT", value: "starred" });
        expect(t.context("value")).toEqual(["starred"]);
        t.stop();
    });
});
