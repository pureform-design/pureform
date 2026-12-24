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

    it("preserves branch identity and expand/collapse state for empty folders", () => {
        const emptyFolder: Node = {
            value: "empty",
            label: "empty",
            children: [],
        };
        const leaf: Node = { value: "file", label: "file.ts" };
        const col = collection<Node>({
            rootNode: { value: "", label: "", children: [emptyFolder, leaf] },
            nodeToValue: (n) => n.value,
            nodeToString: (n) => n.label,
            nodeToChildren: (n) => n.children,
            isNodeDisabled: (n) => Boolean(n.disabled),
        });

        expect(col.isBranchNode(emptyFolder)).toBe(true);
        expect(col.isBranchNode(leaf)).toBe(false);
        expect(col.getBranchValues()).toEqual(["empty"]);

        const t = createTestMachine(machine, {
            id: "empty-tree",
            collection: col,
        });

        expect(
            connect(t.service).getNodeState({
                node: emptyFolder,
                indexPath: [0],
            }),
        ).toMatchObject({ isBranch: true, expanded: false });
        expect(
            connect(t.service).getNodeState({ node: leaf, indexPath: [1] }),
        ).toMatchObject({ isBranch: false, expanded: false });

        t.service.send({ type: "NODE.FOCUS", value: "empty" });
        t.service.send({ type: "NODE.ARROW_RIGHT" });
        expect(connect(t.service).expandedValue).toEqual(["empty"]);
        expect(
            connect(t.service).getNodeState({
                node: emptyFolder,
                indexPath: [0],
            }),
        ).toMatchObject({ isBranch: true, expanded: true });

        t.service.send({ type: "NODE.ARROW_LEFT" });
        expect(connect(t.service).expandedValue).toEqual([]);
        expect(
            connect(t.service).getNodeState({
                node: emptyFolder,
                indexPath: [0],
            }),
        ).toMatchObject({ isBranch: true, expanded: false });

        t.service.stop();
    });

    it("supports Shift-based keyboard range selection in multiple mode without affecting unmodified navigation", () => {
        const t = createTestMachine(machine, {
            id: "shift-nav",
            collection: makeCollection(),
            selectionMode: "multiple",
            defaultExpandedValue: ["src"],
        });

        // Unmodified navigation moves focus without selecting
        t.service.send({ type: "NODE.FOCUS", value: "src" });
        t.service.send({ type: "NODE.ARROW_DOWN" });
        expect(connect(t.service).focusedValue).toBe("src/index.ts");
        expect(connect(t.service).selectedValue).toEqual([]);

        // Shift+ArrowDown anchors at previous focus ("src/index.ts") and extends to "src/app.ts"
        t.service.send({ type: "NODE.ARROW_DOWN", shiftKey: true });
        expect(connect(t.service).focusedValue).toBe("src/app.ts");
        expect(connect(t.service).selectedValue).toEqual([
            "src/index.ts",
            "src/app.ts",
        ]);

        // Shift+End extends from anchor ("src/index.ts") to last visible node ("readme")
        t.service.send({ type: "NODE.END", shiftKey: true });
        expect(connect(t.service).focusedValue).toBe("readme");
        expect(connect(t.service).selectedValue).toEqual([
            "src/index.ts",
            "src/app.ts",
            "readme",
        ]);

        // Shift+ArrowUp shrinks range back to "src/app.ts"
        t.service.send({ type: "NODE.ARROW_UP", shiftKey: true });
        expect(connect(t.service).focusedValue).toBe("src/app.ts");
        expect(connect(t.service).selectedValue).toEqual([
            "src/index.ts",
            "src/app.ts",
        ]);

        // Shift+Home extends from anchor ("src/index.ts") to first visible node ("src")
        t.service.send({ type: "NODE.HOME", shiftKey: true });
        expect(connect(t.service).focusedValue).toBe("src");
        expect(connect(t.service).selectedValue).toEqual([
            "src",
            "src/index.ts",
        ]);

        t.service.stop();
    });

    it("does not extend selection on Shift navigation in single selection mode", () => {
        const t = createTestMachine(machine, {
            id: "single-shift",
            collection: makeCollection(),
            selectionMode: "single",
            defaultExpandedValue: ["src"],
        });

        t.service.send({ type: "NODE.FOCUS", value: "src" });
        t.service.send({ type: "NODE.ARROW_DOWN", shiftKey: true });
        expect(connect(t.service).focusedValue).toBe("src/index.ts");
        expect(connect(t.service).selectedValue).toEqual([]);

        t.service.stop();
    });

    it("invokes onStop cleanup callback when service stops", () => {
        const onStop = vi.fn();
        const t = createTestMachine(machine, {
            id: "stop-cleanup",
            collection: makeCollection(),
        });

        t.service.refs.set("onStop", onStop);
        t.service.stop();
        expect(onStop).toHaveBeenCalledTimes(1);
    });
});
