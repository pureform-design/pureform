import { describe, expect, it } from "vitest";

import { createListCollection, createSelectionMemory } from "./index";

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
});
