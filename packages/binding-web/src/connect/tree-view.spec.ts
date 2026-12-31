import { createTestMachine } from "@pureform/fsm-core/testing";
import * as treeView from "@pureform/machines/tree-view";
import { describe, expect, it, vi } from "vitest";

import { connectTreeViewWeb } from "./tree-view";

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
            { value: "src/app.ts", label: "app.ts" },
        ],
    },
    { value: "remote", label: "Remote", children: [] },
    { value: "readme", label: "README.md" },
];

const makeCollection = () =>
    treeView.collection<Node>({
        rootNode: { value: "", label: "", children: ITEMS },
        nodeToValue: (n) => n.value,
        nodeToString: (n) => n.label,
        nodeToChildren: (n) => n.children,
        isNodeDisabled: (n) => Boolean(n.disabled),
    });

const normalize = (props: Record<string, unknown>) => props;

describe("connectTreeViewWeb", () => {
    it("wires translations, getItemIndicatorProps, and getBranchIndentGuideProps (S3)", () => {
        const col = makeCollection();
        const t = createTestMachine(treeView.machine, {
            id: "web-s3",
            collection: col,
            defaultSelectedValue: ["readme"],
            defaultExpandedValue: ["src"],
            translations: { treeLabel: "File explorer" },
        });

        const api = connectTreeViewWeb(t.service, normalize);
        const treeProps = api.getTreeProps();
        expect(treeProps["aria-label"]).toBe("File explorer");
        expect(treeProps["aria-labelledby"]).toBeUndefined();

        const readmeNode = ITEMS[2]!;
        const indicator = api.getItemIndicatorProps({
            node: readmeNode,
            indexPath: [2],
        });
        expect(indicator["data-part"]).toBe("item-indicator");
        expect(indicator["aria-hidden"]).toBe("true");
        expect(indicator["hidden"]).toBe(false);
        expect(indicator["data-selected"]).toBe("");

        const srcNode = ITEMS[0]!;
        const guide = api.getBranchIndentGuideProps({
            node: srcNode,
            indexPath: [0],
        });
        expect(guide["data-part"]).toBe("branch-indent-guide");
        expect(guide["aria-hidden"]).toBe("true");
        expect(guide["data-depth"]).toBe(1);
        expect(guide["data-state"]).toBe("open");

        t.service.stop();
    });

    it("wires aria-busy and data-loading during async loadChildren (S4)", () => {
        const col = makeCollection();
        const t = createTestMachine(treeView.machine, {
            id: "web-s4",
            collection: col,
            loadChildren: () => new Promise<Node[]>(() => {}),
        });

        connectTreeViewWeb(t.service, normalize).expand(["remote"]);
        const api = connectTreeViewWeb(t.service, normalize);
        const remoteProps = { node: ITEMS[1]!, indexPath: [1] };

        expect(api.getBranchProps(remoteProps)["aria-busy"]).toBe("true");
        expect(api.getBranchProps(remoteProps)["data-loading"]).toBe("");
        expect(api.getBranchControlProps(remoteProps)["aria-busy"]).toBe(
            "true",
        );
        expect(api.getBranchControlProps(remoteProps)["data-loading"]).toBe("");
        expect(api.getBranchIndicatorProps(remoteProps)["data-loading"]).toBe(
            "",
        );

        t.service.stop();
    });

    it("wires getNodeCheckboxProps with tri-state ARIA and data-state (S5)", () => {
        const col = makeCollection();
        const t = createTestMachine(treeView.machine, {
            id: "web-s5",
            collection: col,
            defaultExpandedValue: ["src"],
        });

        const srcProps = { node: ITEMS[0]!, indexPath: [0] };
        const indexProps = {
            node: ITEMS[0]!.children![0]!,
            indexPath: [0, 0],
        };

        let api = connectTreeViewWeb(t.service, normalize);
        expect(api.getNodeCheckboxProps(srcProps)["aria-checked"]).toBe(
            "false",
        );
        expect(api.getNodeCheckboxProps(srcProps)["data-state"]).toBe(
            "unchecked",
        );

        // Click checkbox on first child -> parent becomes mixed/indeterminate
        const stopPropagation = vi.fn();
        (
            api.getNodeCheckboxProps(indexProps)["onClick"] as (
                e: unknown,
            ) => void
        )({ stopPropagation });
        expect(stopPropagation).toHaveBeenCalledTimes(1);

        api = connectTreeViewWeb(t.service, normalize);
        expect(api.getNodeCheckboxProps(indexProps)["aria-checked"]).toBe(
            "true",
        );
        expect(api.getNodeCheckboxProps(indexProps)["data-state"]).toBe(
            "checked",
        );
        expect(api.getNodeCheckboxProps(srcProps)["aria-checked"]).toBe(
            "mixed",
        );
        expect(api.getNodeCheckboxProps(srcProps)["data-state"]).toBe(
            "indeterminate",
        );

        t.service.stop();
    });

    it("wires F2, Enter, Escape, and blur on getNodeRenameInputProps (S6)", () => {
        const onRenameComplete = vi.fn();
        const col = makeCollection();
        const t = createTestMachine(treeView.machine, {
            id: "web-s6",
            collection: col,
            defaultFocusedValue: "readme",
            canRename: () => true,
            onRenameComplete,
        });

        const readmeProps = { node: ITEMS[2]!, indexPath: [2] };

        // F2 on tree starts renaming focused node
        const treeKeyDown = connectTreeViewWeb(
            t.service,
            normalize,
        ).getTreeProps()["onKeyDown"] as (e: unknown) => void;
        const preventDefault = vi.fn();
        treeKeyDown({
            key: "F2",
            defaultPrevented: false,
            target: null,
            currentTarget: null,
            preventDefault,
        });
        expect(preventDefault).toHaveBeenCalledTimes(1);
        expect(connectTreeViewWeb(t.service, normalize).renaming).toBe(true);
        expect(connectTreeViewWeb(t.service, normalize).renamingValue).toBe(
            "readme",
        );

        // Escape cancels without submitting even if blur follows
        let inputProps = connectTreeViewWeb(
            t.service,
            normalize,
        ).getNodeRenameInputProps(readmeProps);
        expect(inputProps["data-part"]).toBe("node-rename-input");
        expect(inputProps["data-renaming"]).toBe("");

        (inputProps["onKeyDown"] as (e: unknown) => void)({
            key: "Escape",
            stopPropagation: vi.fn(),
            preventDefault: vi.fn(),
            currentTarget: { value: "ignored", ownerDocument: null },
        });
        (inputProps["onBlur"] as (e: unknown) => void)({
            currentTarget: { value: "ignored" },
        });
        expect(onRenameComplete).not.toHaveBeenCalled();

        // Enter submits rename
        connectTreeViewWeb(t.service, normalize).startRenaming("readme");
        inputProps = connectTreeViewWeb(
            t.service,
            normalize,
        ).getNodeRenameInputProps(readmeProps);
        (inputProps["onKeyDown"] as (e: unknown) => void)({
            key: "Enter",
            stopPropagation: vi.fn(),
            preventDefault: vi.fn(),
            currentTarget: { value: "NOTES.md", ownerDocument: null },
        });
        expect(onRenameComplete).toHaveBeenCalledTimes(1);
        expect(onRenameComplete).toHaveBeenCalledWith({
            value: "readme",
            indexPath: [2],
            label: "NOTES.md",
        });

        // Blur submits rename when still active
        connectTreeViewWeb(t.service, normalize).startRenaming("readme");
        inputProps = connectTreeViewWeb(
            t.service,
            normalize,
        ).getNodeRenameInputProps(readmeProps);
        (inputProps["onBlur"] as (e: unknown) => void)({
            currentTarget: { value: "DOCS.md" },
        });
        expect(onRenameComplete).toHaveBeenCalledTimes(2);
        expect(onRenameComplete).toHaveBeenLastCalledWith({
            value: "readme",
            indexPath: [2],
            label: "DOCS.md",
        });

        // IME composition Enter/Escape are ignored and ref focuses input when renaming
        connectTreeViewWeb(t.service, normalize).startRenaming("readme");
        inputProps = connectTreeViewWeb(
            t.service,
            normalize,
        ).getNodeRenameInputProps(readmeProps);
        const focusMock = vi.fn();
        const selectMock = vi.fn();
        (inputProps["ref"] as (el: unknown) => void)({
            ownerDocument: { activeElement: null },
            focus: focusMock,
            select: selectMock,
        });
        expect(focusMock).toHaveBeenCalledTimes(1);
        expect(selectMock).toHaveBeenCalledTimes(1);

        const imePreventDefault = vi.fn();
        (inputProps["onKeyDown"] as (e: unknown) => void)({
            key: "Enter",
            isComposing: true,
            stopPropagation: vi.fn(),
            preventDefault: imePreventDefault,
            currentTarget: { value: "IME.md", ownerDocument: null },
        });
        expect(imePreventDefault).not.toHaveBeenCalled();
        expect(onRenameComplete).toHaveBeenCalledTimes(2);
        connectTreeViewWeb(t.service, normalize).cancelRenaming();

        // Checkbox is keyboard focusable, syncs focus/blur, and toggles on Space/Enter
        t.service.send({ type: "FOCUSED.SET", value: "src" });
        expect(connectTreeViewWeb(t.service, normalize).focusedValue).toBe(
            "src",
        );
        const cbProps = connectTreeViewWeb(
            t.service,
            normalize,
        ).getNodeCheckboxProps(readmeProps);
        expect(cbProps["tabIndex"]).toBe(0);
        const cbFocusStop = vi.fn();
        (cbProps["onFocus"] as (e: unknown) => void)({
            stopPropagation: cbFocusStop,
        });
        expect(cbFocusStop).toHaveBeenCalledTimes(1);
        expect(connectTreeViewWeb(t.service, normalize).focusedValue).toBe(
            "readme",
        );

        const cbBlurStop = vi.fn();
        (cbProps["onBlur"] as (e: unknown) => void)({
            stopPropagation: cbBlurStop,
            relatedTarget: null,
            currentTarget: { closest: () => null },
        });
        expect(cbBlurStop).toHaveBeenCalledTimes(1);
        expect(
            connectTreeViewWeb(t.service, normalize).focusedValue,
        ).toBeNull();

        const cbPrevent = vi.fn();
        const cbStop = vi.fn();
        (cbProps["onKeyDown"] as (e: unknown) => void)({
            key: " ",
            preventDefault: cbPrevent,
            stopPropagation: cbStop,
        });
        expect(cbPrevent).toHaveBeenCalledTimes(1);
        expect(cbStop).toHaveBeenCalledTimes(1);
        expect(connectTreeViewWeb(t.service, normalize).checkedValue).toContain(
            "readme",
        );

        t.service.stop();
    });
});
