import { createTestMachine } from "@pureform/fsm-core/testing";
import { describe, expect, it, vi } from "vitest";

import * as selectionList from "./index";

interface Option {
    readonly value: string;
    readonly label: string;
    readonly disabled?: boolean;
}

const OPTIONS: Option[] = [
    { value: "inbox", label: "Inbox" },
    { value: "starred", label: "Starred" },
    { value: "sent", label: "Sent", disabled: true },
    { value: "archive", label: "Archive" },
];

const makeCollection = (items: Option[] = OPTIONS) =>
    selectionList.collection<Option>({
        items,
        itemToValue: (item) => item.value,
        itemToString: (item) => item.label,
        isItemDisabled: (item) => Boolean(item.disabled),
    });

describe("selection-list machine parity", () => {
    it("exposes hasSelectedItems, valueAsString, onSelect, and single-item clearValue", () => {
        const onSelect = vi.fn();
        const t = createTestMachine(selectionList.machine, {
            id: "sl-parity",
            collection: makeCollection(),
            selectionMode: "multiple",
            onSelect,
        });
        const api = () => selectionList.createApi(t.service);

        expect(api().hasSelectedItems).toBe(false);
        expect(api().valueAsString).toBe("");

        api().selectValue("inbox");
        expect(onSelect).toHaveBeenCalledWith({
            value: "inbox",
            item: OPTIONS[0],
        });
        api().selectValue("archive");
        expect(api().hasSelectedItems).toBe(true);
        expect(api().valueAsString).toBe("Inbox, Archive");

        // Deselecting in multiple mode should not fire onSelect
        onSelect.mockClear();
        api().selectValue("inbox");
        expect(onSelect).not.toHaveBeenCalled();
        expect(api().value).toEqual(["archive"]);

        // Re-add inbox, then remove only archive with clearValue("archive")
        api().selectValue("inbox");
        api().clearValue("archive");
        expect(api().value).toEqual(["inbox"]);
        expect(api().valueAsString).toBe("Inbox");

        // Full clearValue() clears remaining items
        api().clearValue();
        expect(api().value).toEqual([]);
        expect(api().hasSelectedItems).toBe(false);
        t.service.stop();
    });

    it("provides highlightFirst, highlightLast, highlightNext, and highlightPrevious", () => {
        const t = createTestMachine(selectionList.machine, {
            id: "sl-hl",
            collection: makeCollection(),
        });
        const api = () => selectionList.createApi(t.service);

        api().highlightFirst();
        expect(api().highlightedValue).toBe("inbox");

        api().highlightNext();
        expect(api().highlightedValue).toBe("starred");

        // Skips disabled "sent"
        api().highlightNext();
        expect(api().highlightedValue).toBe("archive");

        api().highlightPrevious();
        expect(api().highlightedValue).toBe("starred");

        api().highlightLast();
        expect(api().highlightedValue).toBe("archive");
        t.service.stop();
    });

    it("supports 2D grid navigation when backed by a GridCollection", () => {
        const gridItems: Option[] = [
            { value: "r0c0", label: "0,0" },
            { value: "r0c1", label: "0,1" },
            { value: "r0c2", label: "0,2" },
            { value: "r1c0", label: "1,0" },
            { value: "r1c1", label: "1,1", disabled: true },
            { value: "r1c2", label: "1,2" },
            { value: "r2c0", label: "2,0" },
            { value: "r2c1", label: "2,1" },
        ];
        const grid = selectionList.gridCollection<Option>({
            items: gridItems,
            columnCount: 3,
            itemToValue: (item) => item.value,
            itemToString: (item) => item.label,
            isItemDisabled: (item) => Boolean(item.disabled),
        });
        const t = createTestMachine(selectionList.machine, {
            id: "sl-grid",
            collection: grid,
            loopFocus: true,
        });
        const api = () => selectionList.createApi(t.service);

        api().highlightFirst();
        expect(api().highlightedValue).toBe("r0c0");

        api().highlightNextRow();
        expect(api().highlightedValue).toBe("r1c0");

        api().highlightNext(); // skips disabled r1c1 -> r1c2
        expect(api().highlightedValue).toBe("r1c2");

        api().highlightPreviousRow();
        expect(api().highlightedValue).toBe("r0c2");

        api().highlightValue("r0c1");
        api().highlightNextRow(); // skips disabled r1c1 -> r2c1
        expect(api().highlightedValue).toBe("r2c1");

        api().highlightNextRow(); // loops back to r0c1
        expect(api().highlightedValue).toBe("r0c1");

        t.service.stop();
    });
});
