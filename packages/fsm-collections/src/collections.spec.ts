import { describe, expect, it } from "vitest";

import {
    createListCollection,
    createSelectionMemory,
    gridCollection,
    isGridCollection,
} from "./index";

describe("ListCollection & SelectionMemory", () => {
    const items = [
        { value: "apple", label: "Apple" },
        { value: "apricot", label: "Apricot", disabled: true },
        { value: "banana", label: "Banana" },
        { value: "cherry", label: "Cherry" },
    ];

    it("navigates skipping disabled items and supports typeahead", () => {
        const col = createListCollection({ items });
        expect(col.firstValue).toBe("apple");
        expect(col.lastValue).toBe("cherry");
        expect(col.getNextValue("apple")).toBe("banana");
        expect(col.getPreviousValue("banana")).toBe("apple");
        expect(col.getByTypeahead("b", null)).toBe("banana");
        expect(col.getByTypeahead("c", "apple")).toBe("cherry");
    });

    it("retains selected items across filtered collections", () => {
        const full = createListCollection({ items });
        const memory = createSelectionMemory<(typeof items)[number]>();
        memory.remember(full, ["apple", "cherry"]);

        const filtered = full.filter((label) => label.startsWith("B"));
        expect(filtered.size).toBe(1);
        expect(memory.resolve(filtered, ["apple", "cherry"])).toEqual([
            items[0],
            items[3],
        ]);
    });

    it("supports GridCollection 2D row/column navigation, disabled skipping, looping, and type guard", () => {
        const list = createListCollection({ items });
        expect(isGridCollection(list)).toBe(false);

        const gridItems = [
            { value: "0", label: "Zero" },
            { value: "1", label: "One" },
            { value: "2", label: "Two" },
            { value: "3", label: "Three", disabled: true },
            { value: "4", label: "Four" },
            { value: "5", label: "Five" },
            { value: "6", label: "Six" },
        ];
        const grid = gridCollection({ items: gridItems, columnCount: 3 });

        expect(isGridCollection(grid)).toBe(true);
        expect(grid.columnCount).toBe(3);
        expect(grid.getRowCount()).toBe(3);
        expect(grid.firstValue).toBe("0");
        expect(grid.lastValue).toBe("6");

        // Next row skips disabled "3" and lands on "6"
        expect(grid.getNextRowValue("0")).toBe("6");
        expect(grid.getNextRowValue("1")).toBe("4");
        expect(grid.getNextRowValue("4")).toBeNull();
        expect(grid.getNextRowValue("4", true)).toBe("1");

        // Previous row skips disabled "3" and lands on "0"
        expect(grid.getPreviousRowValue("6")).toBe("0");
        expect(grid.getPreviousRowValue("1")).toBeNull();
        expect(grid.getPreviousRowValue("1", true)).toBe("4");

        // First / last in row
        expect(grid.getFirstInRow("4")).toBe("4"); // "3" is disabled
        expect(grid.getLastInRow("4")).toBe("5");
        expect(grid.getFirstInRow("2")).toBe("0");
        expect(grid.getLastInRow("0")).toBe("2");

        // Filtered grid stays a GridCollection
        const filtered = grid.filter((label) => label !== "One");
        expect(isGridCollection(filtered)).toBe(true);
        expect(filtered.columnCount).toBe(3);
    });
});
