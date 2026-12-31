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
});
