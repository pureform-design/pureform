import { createTestMachine } from "@pureform/fsm-core/testing";
import { describe, expect, it, vi } from "vitest";

import { collection, connect, machine } from ".";

interface Node {
    readonly value: string;
    readonly label: string;
    readonly disabled?: boolean;
    readonly children?: Node[];
}

const ITEMS: Node[] = [
    {
        value: "src",
        label: "src",
        children: [
            { value: "src/index.ts", label: "index.ts" },
            { value: "src/disabled.ts", label: "disabled.ts", disabled: true },
            { value: "src/app.ts", label: "app.ts" },
        ],
    },
    { value: "readme", label: "README.md" },
];

const makeCollection = () =>
    collection<Node>({
        rootNode: { value: "", label: "", children: ITEMS },
        nodeToValue: (n) => n.value,
        nodeToString: (n) => n.label,
        nodeToChildren: (n) => n.children,
        isNodeDisabled: (n) => Boolean(n.disabled),
    });

describe("tree-view machine", () => {
    it("expands, navigates visible non-disabled nodes, and collapses via APG arrows", () => {
        const onExpandedChange = vi.fn();
        const onSelectionChange = vi.fn();
        const t = createTestMachine(machine, {
            id: "tree",
            collection: makeCollection(),
            onExpandedChange,
            onSelectionChange,
        });

        t.service.send({ type: "NODE.FOCUS", value: "src" });
        expect(connect(t.service).focusedValue).toBe("src");

        // ArrowRight on collapsed branch expands it
        t.service.send({ type: "NODE.ARROW_RIGHT" });
        expect(connect(t.service).expandedValue).toEqual(["src"]);
        expect(onExpandedChange).toHaveBeenCalledTimes(1);

        // ArrowRight on expanded branch focuses first child
        t.service.send({ type: "NODE.ARROW_RIGHT" });
        expect(connect(t.service).focusedValue).toBe("src/index.ts");

        // ArrowDown skips disabled child and focuses app.ts
        t.service.send({ type: "NODE.ARROW_DOWN" });
        expect(connect(t.service).focusedValue).toBe("src/app.ts");

        // ArrowLeft on leaf focuses parent branch
        t.service.send({ type: "NODE.ARROW_LEFT" });
        expect(connect(t.service).focusedValue).toBe("src");

        // ArrowLeft on expanded branch collapses it
        t.service.send({ type: "NODE.ARROW_LEFT" });
        expect(connect(t.service).expandedValue).toEqual([]);

        // Click selects and toggles expansion
        t.service.send({ type: "NODE.CLICK", value: "src", isBranch: true });
        expect(connect(t.service).selectedValue).toEqual(["src"]);
        expect(connect(t.service).expandedValue).toEqual(["src"]);
        expect(onSelectionChange).toHaveBeenCalledTimes(1);

        t.service.stop();
    });

    it("supports multiple selection with toggle and range", () => {
        const t = createTestMachine(machine, {
            id: "multi",
            collection: makeCollection(),
            selectionMode: "multiple",
            defaultExpandedValue: ["src"],
        });

        t.service.send({ type: "NODE.CLICK", value: "src", isBranch: false });
        t.service.send({
            type: "NODE.CLICK",
            value: "readme",
            isBranch: false,
            shiftKey: true,
        });
        expect(connect(t.service).selectedValue).toEqual([
            "src",
            "src/index.ts",
            "src/app.ts",
            "readme",
        ]);

        t.service.stop();
    });
});
