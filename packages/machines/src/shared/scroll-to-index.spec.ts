import { createListCollection } from "@pureform/fsm-collections";
import { createTestMachine } from "@pureform/fsm-core/testing";
import { describe, expect, it, vi } from "vitest";

import * as combobox from "../combobox";
import * as select from "../select";
import * as selectionList from "../selection-list";
import * as treeView from "../tree-view";

const items = [
    { value: "a", label: "Alpha" },
    { value: "b", label: "Beta" },
    { value: "c", label: "Gamma" },
];

describe("scrollToIndexFn virtualization callback", () => {
    it("invokes scrollToIndexFn on select highlight changes", () => {
        const scrollToIndexFn = vi.fn();
        const collection = createListCollection({ items });
        const { service } = createTestMachine(select.machine, {
            id: "sel",
            collection,
            scrollToIndexFn,
        });

        service.send({ type: "OPEN" });
        service.send({ type: "CONTENT.END" });

        expect(scrollToIndexFn).toHaveBeenCalledWith({ index: 2 });
        service.stop();
    });

    it("invokes scrollToIndexFn on combobox highlight changes", () => {
        const scrollToIndexFn = vi.fn();
        const collection = createListCollection({ items });
        const { service } = createTestMachine(combobox.machine, {
            id: "cb",
            collection,
            scrollToIndexFn,
        });

        service.send({ type: "HIGHLIGHT.SET", value: "b" });

        expect(scrollToIndexFn).toHaveBeenCalledWith({ index: 1 });
        service.stop();
    });

    it("invokes scrollToIndexFn on selection-list highlight changes", () => {
        const scrollToIndexFn = vi.fn();
        const collection = createListCollection({ items });
        const { service } = createTestMachine(selectionList.machine, {
            id: "sl",
            collection,
            scrollToIndexFn,
        });

        service.send({ type: "HIGHLIGHT.SET", value: "c" });

        expect(scrollToIndexFn).toHaveBeenCalledWith({ index: 2 });
        service.stop();
    });

    it("invokes scrollToIndexFn with visible index on tree-view focus changes", () => {
        const scrollToIndexFn = vi.fn();
        const collection = new treeView.TreeCollection({
            rootNode: {
                id: "root",
                name: "Root",
                children: [
                    {
                        id: "docs",
                        name: "Docs",
                        children: [{ id: "readme", name: "README" }],
                    },
                    { id: "pkg", name: "package.json" },
                ],
            },
            nodeToValue: (n: { id: string }) => n.id,
            nodeToString: (n: { name: string }) => n.name,
        });

        const { service } = createTestMachine(treeView.machine, {
            id: "tv",
            collection,
            defaultExpandedValue: ["docs"],
            scrollToIndexFn,
        });

        service.send({ type: "FOCUSED.SET", value: "pkg" });

        // Visible order: docs (0), readme (1), pkg (2)
        expect(scrollToIndexFn).toHaveBeenCalledWith({ index: 2 });
        service.stop();
    });
});
