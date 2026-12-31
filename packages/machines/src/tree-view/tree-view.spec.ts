import { createService } from "@pureform/fsm-core";
import { createTestMachine } from "@pureform/fsm-core/testing";
import { describe, expect, it, vi } from "vitest";

import { collection, connect, machine, type TreeViewAbortSignal } from ".";

interface Node {
    readonly value: string;
    readonly label: string;
    readonly disabled?: boolean;
    readonly children?: Node[];
    readonly childrenCount?: number;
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

    describe("S3 — core ergonomics", () => {
        it("supports focus(), selectParent(), expandParent(), getVisibleNodes(), and translations", () => {
            const deepItems: Node[] = [
                {
                    value: "a",
                    label: "A",
                    children: [
                        {
                            value: "a/b",
                            label: "B",
                            children: [{ value: "a/b/c", label: "C" }],
                        },
                    ],
                },
                { value: "d", label: "D", disabled: true },
            ];
            const col = collection<Node>({
                rootNode: { value: "", label: "", children: deepItems },
                nodeToValue: (n) => n.value,
                nodeToString: (n) => n.label,
                nodeToChildren: (n) => n.children,
                isNodeDisabled: (n) => Boolean(n.disabled),
            });

            const translations = { treeLabel: "Project files" };
            const t = createTestMachine(machine, {
                id: "s3",
                collection: col,
                translations,
            });

            expect(connect(t.service).translations).toEqual(translations);
            expect(
                connect(t.service)
                    .getVisibleNodes()
                    .map((n) => n.value),
            ).toEqual(["a", "d"]);

            // focus() with no args focuses first non-disabled visible node
            connect(t.service).focus();
            expect(connect(t.service).focusedValue).toBe("a");

            // focus(disabled) is ignored
            connect(t.service).focus("d");
            expect(connect(t.service).focusedValue).toBe("a");

            // expandParent("a/b/c") expands all ancestors ("a" and "a/b")
            connect(t.service).expandParent("a/b/c");
            expect(connect(t.service).expandedValue).toEqual(
                expect.arrayContaining(["a", "a/b"]),
            );
            expect(
                connect(t.service)
                    .getVisibleNodes()
                    .map((n) => n.value),
            ).toEqual(["a", "a/b", "a/b/c", "d"]);

            // focus("a/b/c") focuses specific node
            connect(t.service).focus("a/b/c");
            expect(connect(t.service).focusedValue).toBe("a/b/c");

            // selectParent("a/b/c") selects "a/b"
            connect(t.service).selectParent("a/b/c");
            expect(connect(t.service).selectedValue).toEqual(["a/b"]);

            // selectParent on top-level node is a no-op
            connect(t.service).selectParent("a");
            expect(connect(t.service).selectedValue).toEqual(["a/b"]);

            t.service.stop();
        });
    });

    describe("S4 — async lazy loading", () => {
        const makeAsyncCollection = () =>
            collection<Node>({
                rootNode: {
                    value: "",
                    label: "",
                    children: [
                        { value: "remote", label: "Remote", children: [] },
                        { value: "local", label: "Local" },
                    ],
                },
                nodeToValue: (n) => n.value,
                nodeToString: (n) => n.label,
                nodeToChildren: (n) => n.children,
                isNodeDisabled: (n) => Boolean(n.disabled),
            });

        const deferred = <T>() => {
            let resolve!: (value: T) => void;
            let reject!: (reason?: unknown) => void;
            const promise = new Promise<T>((res, rej) => {
                resolve = res;
                reject = rej;
            });
            return { promise, resolve, reject };
        };

        it("loads children on expand, updates loading state, and resolves children into collection", async () => {
            const def = deferred<Node[]>();
            let receivedSignal: TreeViewAbortSignal | undefined;
            const loadChildren = vi.fn((details) => {
                receivedSignal = details.signal;
                return def.promise;
            });
            const onLoadChildrenComplete = vi.fn();

            const col = makeAsyncCollection();
            const remoteNode = col.getNodeChildren(col.rootNode)[0]!;
            const t = createTestMachine(machine, {
                id: "async-happy",
                collection: col,
                loadChildren,
                onLoadChildrenComplete,
            });

            connect(t.service).expand(["remote"]);
            expect(loadChildren).toHaveBeenCalledTimes(1);
            expect(receivedSignal?.aborted).toBe(false);
            expect(connect(t.service).loadingValues).toEqual(["remote"]);
            expect(connect(t.service).getLoadingStatus("remote")).toBe(
                "loading",
            );
            expect(
                connect(t.service).getNodeState({
                    node: remoteNode,
                    indexPath: [0],
                }).loading,
            ).toBe(true);

            const loaded: Node[] = [
                { value: "remote/a", label: "a.ts" },
                { value: "remote/b", label: "b.ts" },
            ];
            def.resolve(loaded);
            await Promise.resolve();
            await Promise.resolve();

            expect(connect(t.service).loadingValues).toEqual([]);
            expect(connect(t.service).getLoadingStatus("remote")).toBe(
                "loaded",
            );
            expect(
                connect(t.service).getNodeState({
                    node: remoteNode,
                    indexPath: [0],
                }).loading,
            ).toBe(false);
            expect(onLoadChildrenComplete).toHaveBeenCalledWith(
                expect.objectContaining({
                    value: "remote",
                    indexPath: [0],
                    children: loaded,
                }),
            );
            expect(
                connect(t.service)
                    .getVisibleNodes()
                    .map((n) => n.value),
            ).toEqual(["remote", "remote/a", "remote/b", "local"]);

            // Collapsing and re-expanding does not re-trigger loadChildren
            connect(t.service).collapse(["remote"]);
            connect(t.service).expand(["remote"]);
            expect(loadChildren).toHaveBeenCalledTimes(1);

            t.service.stop();
        });

        it("aborts in-flight loadChildren on collapse and ignores stale resolution", async () => {
            const def = deferred<Node[]>();
            let signal!: TreeViewAbortSignal;
            const loadChildren = vi.fn((details) => {
                signal = details.signal;
                return def.promise;
            });
            const onLoadChildrenComplete = vi.fn();

            const t = createTestMachine(machine, {
                id: "async-collapse",
                collection: makeAsyncCollection(),
                loadChildren,
                onLoadChildrenComplete,
            });

            connect(t.service).expand(["remote"]);
            expect(signal.aborted).toBe(false);

            connect(t.service).collapse(["remote"]);
            expect(signal.aborted).toBe(true);
            expect(connect(t.service).loadingValues).toEqual([]);
            expect(connect(t.service).getLoadingStatus("remote")).toBe("idle");

            // Stale resolution must be ignored
            def.resolve([{ value: "remote/stale", label: "stale.ts" }]);
            await Promise.resolve();
            await Promise.resolve();

            expect(onLoadChildrenComplete).not.toHaveBeenCalled();
            expect(
                connect(t.service)
                    .getVisibleNodes()
                    .map((n) => n.value),
            ).toEqual(["remote", "local"]);

            t.service.stop();
        });

        it("aborts in-flight loadChildren on re-trigger and ignores stale first promise", async () => {
            const first = deferred<Node[]>();
            const second = deferred<Node[]>();
            const signals: TreeViewAbortSignal[] = [];
            const loadChildren = vi
                .fn()
                .mockImplementationOnce((details) => {
                    signals.push(details.signal);
                    return first.promise;
                })
                .mockImplementationOnce((details) => {
                    signals.push(details.signal);
                    return second.promise;
                });
            const onLoadChildrenComplete = vi.fn();

            const t = createTestMachine(machine, {
                id: "async-retrigger",
                collection: makeAsyncCollection(),
                loadChildren,
                onLoadChildrenComplete,
            });

            connect(t.service).expand(["remote"]);
            connect(t.service).expand(["remote"]);

            expect(signals).toHaveLength(2);
            expect(signals[0]!.aborted).toBe(true);
            expect(signals[1]!.aborted).toBe(false);

            first.resolve([{ value: "remote/old", label: "old.ts" }]);
            await Promise.resolve();
            await Promise.resolve();
            expect(onLoadChildrenComplete).not.toHaveBeenCalled();

            second.resolve([{ value: "remote/new", label: "new.ts" }]);
            await Promise.resolve();
            await Promise.resolve();
            expect(onLoadChildrenComplete).toHaveBeenCalledTimes(1);
            expect(
                connect(t.service)
                    .getVisibleNodes()
                    .map((n) => n.value),
            ).toEqual(["remote", "remote/new", "local"]);

            t.service.stop();
        });

        it("aborts in-flight loadChildren on service stop/unmount and ignores stale rejection", async () => {
            const def = deferred<Node[]>();
            let signal!: TreeViewAbortSignal;
            const loadChildren = vi.fn((details) => {
                signal = details.signal;
                return def.promise;
            });
            const onLoadChildrenError = vi.fn();

            const t = createTestMachine(machine, {
                id: "async-stop",
                collection: makeAsyncCollection(),
                loadChildren,
                onLoadChildrenError,
            });

            connect(t.service).expand(["remote"]);
            expect(signal.aborted).toBe(false);

            t.service.stop();
            expect(signal.aborted).toBe(true);

            def.reject(new Error("network cancelled"));
            await Promise.resolve();
            await Promise.resolve();
            expect(onLoadChildrenError).not.toHaveBeenCalled();
        });

        it("fires onLoadChildrenError and clears loading on rejection", async () => {
            const def = deferred<Node[]>();
            const onLoadChildrenError = vi.fn();
            const t = createTestMachine(machine, {
                id: "async-error",
                collection: makeAsyncCollection(),
                loadChildren: () => def.promise,
                onLoadChildrenError,
            });

            connect(t.service).expand(["remote"]);
            const err = new Error("boom");
            def.reject(err);
            await Promise.resolve();
            await Promise.resolve();

            expect(connect(t.service).loadingValues).toEqual([]);
            expect(connect(t.service).getLoadingStatus("remote")).toBe("error");
            expect(onLoadChildrenError).toHaveBeenCalledWith(
                expect.objectContaining({
                    value: "remote",
                    indexPath: [0],
                    error: err,
                }),
            );

            t.service.stop();
        });
    });

    describe("S5 — tri-state checkboxes", () => {
        it("propagates checked state down skipping disabled descendants and up as indeterminate", () => {
            const onCheckedChange = vi.fn();
            const t = createTestMachine(machine, {
                id: "tri-state",
                collection: makeCollection(),
                onCheckedChange,
            });

            // Checking branch checks all non-disabled descendants
            connect(t.service).toggleChecked("src");
            expect(connect(t.service).getCheckedMap()).toEqual({
                src: true,
                "src/index.ts": true,
                "src/disabled.ts": false,
                "src/app.ts": true,
                readme: false,
            });
            expect(onCheckedChange).toHaveBeenCalledTimes(1);

            // Unchecking one child turns parent indeterminate
            connect(t.service).toggleChecked("src/index.ts");
            expect(connect(t.service).getCheckedMap()).toEqual({
                src: "indeterminate",
                "src/index.ts": false,
                "src/disabled.ts": false,
                "src/app.ts": true,
                readme: false,
            });

            // Toggling indeterminate parent checks all non-disabled descendants again
            connect(t.service).toggleChecked("src");
            expect(connect(t.service).getCheckedMap()).toEqual({
                src: true,
                "src/index.ts": true,
                "src/disabled.ts": false,
                "src/app.ts": true,
                readme: false,
            });

            // Toggling fully-checked parent unchecks everything under it
            connect(t.service).toggleChecked("src");
            expect(connect(t.service).getCheckedMap()).toEqual({
                src: false,
                "src/index.ts": false,
                "src/disabled.ts": false,
                "src/app.ts": false,
                readme: false,
            });

            t.service.stop();
        });

        it("marks unloaded async branch checked without triggering loadChildren (Q2)", () => {
            const loadChildren = vi.fn(async () => [
                { value: "remote/x", label: "x.ts" },
            ]);
            const col = collection<Node>({
                rootNode: {
                    value: "",
                    label: "",
                    children: [
                        { value: "remote", label: "Remote", children: [] },
                    ],
                },
                nodeToValue: (n) => n.value,
                nodeToString: (n) => n.label,
                nodeToChildren: (n) => n.children,
            });

            const t = createTestMachine(machine, {
                id: "tri-async",
                collection: col,
                loadChildren,
            });

            connect(t.service).toggleChecked("remote");
            expect(loadChildren).not.toHaveBeenCalled();
            expect(connect(t.service).checkedValue).toEqual(["remote"]);
            expect(connect(t.service).getCheckedMap()).toEqual({
                remote: true,
            });

            t.service.stop();
        });
    });

    describe("S6 — inline renaming", () => {
        it("supports startRenaming, onBeforeRename veto, submitRenaming, and cancelRenaming", () => {
            const onRenameStart = vi.fn();
            const onBeforeRename = vi.fn<
                (details: {
                    value: string;
                    indexPath: number[];
                    label: string;
                }) => boolean | void
            >(() => true);
            const onRenameComplete = vi.fn();

            const t = createTestMachine(machine, {
                id: "rename",
                collection: makeCollection(),
                canRename: (node) => !node.disabled,
                onRenameStart,
                onBeforeRename,
                onRenameComplete,
            });

            // Disabled node cannot be renamed
            connect(t.service).startRenaming("src/disabled.ts");
            expect(connect(t.service).renaming).toBe(false);
            expect(onRenameStart).not.toHaveBeenCalled();

            // Valid node enters renaming state
            connect(t.service).startRenaming("readme");
            expect(connect(t.service).renaming).toBe(true);
            expect(connect(t.service).renamingValue).toBe("readme");
            expect(onRenameStart).toHaveBeenCalledWith({
                value: "readme",
                indexPath: [1],
            });

            // Cancel exits renaming without calling onBeforeRename/onRenameComplete
            connect(t.service).cancelRenaming();
            expect(connect(t.service).renaming).toBe(false);
            expect(connect(t.service).renamingValue).toBeNull();
            expect(onBeforeRename).not.toHaveBeenCalled();
            expect(onRenameComplete).not.toHaveBeenCalled();

            // Vetoed submit via onBeforeRename returning false
            onBeforeRename.mockReturnValueOnce(false);
            connect(t.service).startRenaming("readme");
            connect(t.service).submitRenaming("readme", "");
            expect(connect(t.service).renaming).toBe(false);
            expect(onBeforeRename).toHaveBeenCalledWith({
                value: "readme",
                indexPath: [1],
                label: "",
            });
            expect(onRenameComplete).not.toHaveBeenCalled();

            // Accepted submit calls onRenameComplete
            connect(t.service).startRenaming("readme");
            connect(t.service).submitRenaming("readme", "CHANGELOG.md");
            expect(connect(t.service).renaming).toBe(false);
            expect(onRenameComplete).toHaveBeenCalledWith({
                value: "readme",
                indexPath: [1],
                label: "CHANGELOG.md",
            });

            // Submitting a removed/missing node clears renaming without firing callbacks
            onBeforeRename.mockClear();
            onRenameComplete.mockClear();
            connect(t.service).startRenaming("readme");
            connect(t.service).submitRenaming("missing-node", "Nope");
            expect(connect(t.service).renaming).toBe(false);
            expect(onBeforeRename).not.toHaveBeenCalled();
            expect(onRenameComplete).not.toHaveBeenCalled();

            t.service.stop();
        });

        it("preserves unloaded and disabled checked values when toggling another node", () => {
            const t = createTestMachine(machine, {
                id: "checked-preserve",
                collection: makeCollection(),
                defaultCheckedValue: ["unloaded-child", "src/disabled.ts"],
            });

            connect(t.service).toggleChecked("readme");
            const checked = connect(t.service).checkedValue;
            expect(checked).toContain("readme");
            expect(checked).toContain("unloaded-child");
            expect(checked).toContain("src/disabled.ts");

            t.service.stop();
        });

        it("ignores prototype keys in getLoadingStatus and triggers initial/retry loads cleanly", async () => {
            let attempt = 0;
            const loadChildren = vi.fn(async (): Promise<Node[]> => {
                attempt += 1;
                if (attempt === 1) throw new Error("fail once");
                return [{ value: "lazy/child", label: "child.ts" }];
            });
            const lazyCollection = collection<Node>({
                rootNode: {
                    value: "root",
                    label: "root",
                    children: [{ value: "lazy", label: "lazy", children: [] }],
                },
                nodeToValue: (n) => n.value,
                nodeToString: (n) => n.label,
                nodeToChildren: (n) => n.children,
            });

            const t = createTestMachine(machine, {
                id: "lazy-init-retry",
                collection: lazyCollection,
                defaultExpandedValue: ["lazy"],
                loadChildren,
            });

            expect(connect(t.service).getLoadingStatus("toString")).toBe(
                "idle",
            );
            expect(loadChildren).toHaveBeenCalledTimes(1);

            await Promise.resolve();
            await Promise.resolve();
            expect(connect(t.service).getLoadingStatus("lazy")).toBe("error");

            // Retrying expand on already-expanded errored branch re-runs loadChildren
            connect(t.service).expand(["lazy"]);
            expect(loadChildren).toHaveBeenCalledTimes(2);
            await Promise.resolve();
            await Promise.resolve();
            expect(connect(t.service).getLoadingStatus("lazy")).toBe("loaded");

            t.service.stop();
        });

        it("clears in-flight loading state on stop and avoids loading on rejected controlled expand", () => {
            const loadChildren = vi.fn(() => new Promise<Node[]>(() => {}));
            const lazyCollection = collection<Node>({
                rootNode: {
                    value: "root",
                    label: "root",
                    children: [{ value: "lazy", label: "lazy", children: [] }],
                },
                nodeToValue: (n) => n.value,
                nodeToString: (n) => n.label,
                nodeToChildren: (n) => n.children,
            });

            const controlled = createTestMachine(machine, {
                id: "controlled-lazy",
                collection: lazyCollection,
                expandedValue: [],
                loadChildren,
            });
            connect(controlled.service).expand(["lazy"]);
            expect(loadChildren).not.toHaveBeenCalled();
            controlled.service.stop();

            const uncontrolled = createTestMachine(machine, {
                id: "stop-cleanup",
                collection: lazyCollection,
                loadChildren,
            });
            connect(uncontrolled.service).expand(["lazy"]);
            expect(connect(uncontrolled.service).loadingValues).toEqual([
                "lazy",
            ]);
            uncontrolled.service.stop();
            expect(connect(uncontrolled.service).loadingValues).toEqual([]);
            expect(connect(uncontrolled.service).getLoadingStatus("lazy")).toBe(
                "idle",
            );
        });

        it("aborts pending loads and clears loadedChildren when collection is replaced with the same rootNode", async () => {
            const sharedRoot: Node = {
                value: "root",
                label: "root",
                children: [{ value: "remote", label: "remote", children: [] }],
            };
            const abortedSignals: TreeViewAbortSignal[] = [];
            let resolveFirst: ((children: Node[]) => void) | undefined;
            const loadChildren = vi.fn(({ signal }) => {
                abortedSignals.push(signal);
                return new Promise<Node[]>((resolve) => {
                    if (!resolveFirst) {
                        resolveFirst = resolve;
                    } else {
                        resolve([{ value: "remote/new", label: "new.ts" }]);
                    }
                });
            });

            let currentCollection = collection<Node>({
                rootNode: sharedRoot,
                nodeToValue: (n) => n.value,
                nodeToString: (n) => n.label,
                nodeToChildren: (n) => n.children,
            });

            const { createService } = await import("@pureform/fsm-core");
            const svc = createService(machine, {
                getProps: () => ({
                    id: "replace-same-root",
                    collection: currentCollection,
                    loadChildren,
                }),
            });
            svc.start();

            connect(svc).expand(["remote"]);
            expect(abortedSignals).toHaveLength(1);
            expect(abortedSignals[0]?.aborted).toBe(false);

            // Replace collection reusing sharedRoot with a different nodeToChildren callback
            currentCollection = collection<Node>({
                rootNode: sharedRoot,
                nodeToValue: (n) => n.value,
                nodeToString: (n) => n.label,
                nodeToChildren: (n) =>
                    n.children ? [...n.children] : undefined,
            });
            svc.send({ type: "FOCUSED.SET", value: "remote" });

            expect(abortedSignals[0]?.aborted).toBe(true);
            expect(abortedSignals).toHaveLength(2);

            resolveFirst?.([{ value: "remote/stale", label: "stale.ts" }]);
            await Promise.resolve();
            await Promise.resolve();

            const visible = connect(svc)
                .getVisibleNodes()
                .map((n) => n.value);
            expect(visible).toContain("remote/new");
            expect(visible).not.toContain("remote/stale");

            // Repeated renders with the same collection reference preserve loadedChildren and do not re-trigger loads
            svc.send({ type: "FOCUSED.SET", value: "remote/new" });
            svc.send({ type: "FOCUSED.SET", value: "remote" });
            expect(loadChildren).toHaveBeenCalledTimes(2);
            expect(
                connect(svc)
                    .getVisibleNodes()
                    .map((n) => n.value),
            ).toContain("remote/new");

            // Replacing collection when no loads or cached children exist does not emit spurious context updates
            const emptyRoot: Node = {
                value: "empty-root",
                label: "empty-root",
                children: [{ value: "leaf", label: "leaf" }],
            };
            let emptyCollection = collection<Node>({
                rootNode: emptyRoot,
                nodeToValue: (n) => n.value,
                nodeToString: (n) => n.label,
                nodeToChildren: (n) => n.children,
            });
            const svc2 = createService(machine, {
                getProps: () => ({
                    id: "replace-empty-no-loop",
                    collection: emptyCollection,
                }),
            });
            svc2.start();
            const prevLoaded = svc2.context.get("loadedChildren");
            const prevLoadingValues = svc2.context.get("loadingValues");
            const prevLoadingStatus = svc2.context.get("loadingStatus");
            emptyCollection = collection<Node>({
                rootNode: emptyRoot,
                nodeToValue: (n) => n.value,
                nodeToString: (n) => n.label,
                nodeToChildren: (n) => n.children,
            });
            svc2.flushWatch();
            expect(svc2.context.get("loadedChildren")).toBe(prevLoaded);
            expect(svc2.context.get("loadingValues")).toBe(prevLoadingValues);
            expect(svc2.context.get("loadingStatus")).toBe(prevLoadingStatus);
            svc2.stop();

            svc.stop();
        });

        it("cancels renaming when collection replacement removes the renaming node", () => {
            let currentCollection = collection<Node>({
                rootNode: {
                    value: "root",
                    label: "root",
                    children: [
                        { value: "a", label: "a" },
                        { value: "b", label: "b" },
                    ],
                },
                nodeToValue: (n) => n.value,
                nodeToString: (n) => n.label,
                nodeToChildren: (n) => n.children,
            });
            const svc = createService(machine, {
                getProps: () => ({
                    id: "cancel-rename-on-remove",
                    collection: currentCollection,
                    canRename: () => true,
                }),
            });
            svc.start();
            connect(svc).startRenaming("a");
            expect(connect(svc).renamingValue).toBe("a");
            expect(svc.state.matches("renaming")).toBe(true);

            // Replace collection without node "a"
            currentCollection = collection<Node>({
                rootNode: {
                    value: "root",
                    label: "root",
                    children: [{ value: "b", label: "b" }],
                },
                nodeToValue: (n) => n.value,
                nodeToString: (n) => n.label,
                nodeToChildren: (n) => n.children,
            });
            svc.flushWatch();

            expect(connect(svc).renamingValue).toBeNull();
            expect(svc.state.matches("idle")).toBe(true);
            // Tree responds normally to subsequent interactions
            svc.send({ type: "NODE.CLICK", value: "b", isBranch: false });
            expect(connect(svc).selectedValue).toEqual(["b"]);
            svc.stop();
        });

        it("loads expanded descendants newly revealed when their parent finishes loading", async () => {
            const calls: string[] = [];
            const loadChildren = vi.fn(async ({ value }: { value: string }) => {
                calls.push(value);
                if (value === "remote") {
                    return [
                        {
                            value: "nested",
                            label: "nested",
                            childrenCount: 1,
                        },
                    ];
                }
                if (value === "nested") {
                    return [{ value: "nested/leaf", label: "leaf.ts" }];
                }
                return [];
            });
            const root: Node = {
                value: "root",
                label: "root",
                children: [
                    { value: "remote", label: "remote", childrenCount: 1 },
                ],
            };
            const svc = createService(machine, {
                props: {
                    id: "nested-expanded-load",
                    collection: collection<Node>({
                        rootNode: root,
                        nodeToValue: (n) => n.value,
                        nodeToString: (n) => n.label,
                        nodeToChildren: (n) => n.children,
                        nodeToChildrenCount: (n) => n.childrenCount,
                    }),
                    defaultExpandedValue: ["remote", "nested"],
                    loadChildren,
                },
            });
            svc.start();
            await Promise.resolve();
            await Promise.resolve();
            await Promise.resolve();
            await Promise.resolve();

            expect(calls).toEqual(["remote", "nested"]);
            const visible = connect(svc)
                .getVisibleNodes()
                .map((n) => n.value);
            expect(visible).toContain("nested/leaf");
            svc.stop();
        });

        it("preserves __proto__ loading status entry cleanly on stop", () => {
            const loadChildren = vi.fn(() => new Promise<Node[]>(() => {}));
            const root: Node = {
                value: "root",
                label: "root",
                children: [
                    { value: "__proto__", label: "proto", childrenCount: 1 },
                ],
            };
            const svc = createService(machine, {
                props: {
                    id: "proto-stop-cleanup",
                    collection: collection<Node>({
                        rootNode: root,
                        nodeToValue: (n) => n.value,
                        nodeToString: (n) => n.label,
                        nodeToChildren: (n) => n.children,
                        nodeToChildrenCount: (n) => n.childrenCount,
                    }),
                    defaultExpandedValue: ["__proto__"],
                    loadChildren,
                },
            });
            svc.start();
            expect(svc.context.get("loadingStatus")["__proto__"]).toBe(
                "loading",
            );
            svc.stop();
            const statusAfterStop = svc.context.get("loadingStatus");
            expect(
                Object.prototype.hasOwnProperty.call(
                    statusAfterStop,
                    "__proto__",
                ),
            ).toBe(true);
            expect(statusAfterStop["__proto__"]).toBe("idle");
        });

        it("does not start descendant loads when onLoadChildrenComplete stops the service", async () => {
            const calls: string[] = [];
            const loadChildren = vi.fn(async ({ value }: { value: string }) => {
                calls.push(value);
                if (value === "remote") {
                    return [
                        {
                            value: "nested",
                            label: "nested",
                            childrenCount: 1,
                        },
                    ];
                }
                return [];
            });
            const root: Node = {
                value: "root",
                label: "root",
                children: [
                    { value: "remote", label: "remote", childrenCount: 1 },
                ],
            };
            const svc = createService(machine, {
                props: {
                    id: "stop-in-load-complete",
                    collection: collection<Node>({
                        rootNode: root,
                        nodeToValue: (n) => n.value,
                        nodeToString: (n) => n.label,
                        nodeToChildren: (n) => n.children,
                        nodeToChildrenCount: (n) => n.childrenCount,
                    }),
                    defaultExpandedValue: ["remote", "nested"],
                    loadChildren,
                    onLoadChildrenComplete: () => {
                        svc.stop();
                    },
                },
            });
            svc.start();
            await Promise.resolve();
            await Promise.resolve();
            await Promise.resolve();

            expect(calls).toEqual(["remote"]);
            expect(svc.context.get("loadingValues")).toEqual([]);
        });
    });
});
