import { connectTreeViewWeb } from "@pureform/binding-web";
import { createService } from "@pureform/fsm-core";
import * as treeView from "@pureform/machines/tree-view";
import type { Meta, StoryObj } from "@storybook/html-vite";
import { expect, fireEvent, waitFor } from "storybook/test";

import {
    createMachineStory,
    h,
    identityNormalize,
    nextStoryId,
    STORY_STYLES,
} from "./machine-story-utils";

interface FileNode {
    readonly id: string;
    name: string;
    readonly childrenCount?: number;
    children?: FileNode[];
}

export default {
    title: "Machines/TreeView",
    parameters: {
        a11y: {
            config: {
                rules: [
                    // A tree branch is named from its row, not from the children's labels it holds.
                    { id: "label-content-name-mismatch", enabled: false },
                ],
            },
        },
    },
} satisfies Meta;

export const TreeViewInteractive = {
    render: () =>
        createMachineStory((render, onTeardown) => {
            const id = nextStoryId("tree-view");
            const rootNode: FileNode = {
                id: "ROOT",
                name: "Workspace",
                children: [
                    {
                        id: "src",
                        name: "src",
                        children: [
                            { id: "src/index.ts", name: "index.ts" },
                            { id: "src/app.ts", name: "app.ts" },
                        ],
                    },
                    {
                        id: "remote",
                        name: "remote-assets (lazy)",
                        childrenCount: 2,
                    },
                    { id: "README.md", name: "README.md" },
                ],
            };

            const renameMap = new Map<string, string>();
            const getLabel = (node: FileNode) =>
                renameMap.get(node.id) ?? node.name;

            const collection = treeView.collection<FileNode>({
                nodeToValue: (node) => node.id,
                nodeToString: (node) => getLabel(node),
                nodeToChildren: (node) => node.children,
                nodeToChildrenCount: (node) => node.childrenCount,
                rootNode,
            });

            let draw = () => {};

            const service = createService(
                treeView.machine as treeView.Machine<FileNode>,
                {
                    props: {
                        id,
                        collection,
                        selectionMode: "multiple",
                        defaultExpandedValue: ["src"],
                        canRename: (node) => node.id !== "remote",
                        onRenameComplete: ({ value, label }) => {
                            renameMap.set(value, label);
                            draw();
                        },
                        loadChildren: async ({ value }) => {
                            await new Promise((resolve) =>
                                setTimeout(resolve, 40),
                            );
                            if (value === "remote") {
                                return [
                                    { id: "remote/logo.svg", name: "logo.svg" },
                                    {
                                        id: "remote/banner.png",
                                        name: "banner.png",
                                    },
                                ];
                            }
                            return [];
                        },
                        translations: {
                            treeLabel: "Project files",
                            nodeCheckboxLabel: (label) => `Toggle ${label}`,
                            renameInputLabel: (label) => `Rename ${label}`,
                        },
                    },
                    onChange: () => draw(),
                },
            );
            service.start();
            onTeardown(() => service.stop());

            const renderCheckbox = (
                api: ReturnType<typeof connectTreeViewWeb<FileNode>>,
                nodeProps: treeView.NodeProps<FileNode>,
                cleanups: (() => void)[],
            ) => {
                const state = api.getNodeState(nodeProps);
                const glyph =
                    state.checked === "indeterminate"
                        ? "−"
                        : state.checked
                          ? "✓"
                          : "";
                return h(
                    "span",
                    {
                        ...api.getNodeCheckboxProps(nodeProps),
                        style: {
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            width: "16px",
                            height: "16px",
                            borderRadius: "4px",
                            border: "1px solid #4b5563",
                            backgroundColor:
                                state.checked !== false ? "#1d4ed8" : "#ffffff",
                            color: "#ffffff",
                            fontSize: "11px",
                            fontWeight: "700",
                            flexShrink: "0",
                            cursor: "pointer",
                        },
                    },
                    [
                        glyph
                            ? h("span", { "aria-hidden": "true" }, [glyph])
                            : null,
                    ],
                    cleanups,
                );
            };

            const renderNode = (
                api: ReturnType<typeof connectTreeViewWeb<FileNode>>,
                node: FileNode,
                indexPath: number[],
                cleanups: (() => void)[],
            ): HTMLElement => {
                const nodeProps: treeView.NodeProps<FileNode> = {
                    node,
                    indexPath,
                };
                const state = api.getNodeState(nodeProps);
                const label = getLabel(node);

                if (state.isBranch) {
                    const children = api.collection.getNodeChildren(node);
                    return h(
                        "div",
                        {
                            ...api.getBranchProps(nodeProps),
                            style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: "2px",
                            },
                        },
                        [
                            h(
                                "div",
                                {
                                    ...api.getBranchControlProps(nodeProps),
                                    style: {
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "8px",
                                        padding: "4px 8px",
                                        paddingLeft: `${(state.depth - 1) * 18 + 8}px`,
                                        borderRadius: "6px",
                                        cursor: "pointer",
                                        backgroundColor: state.selected
                                            ? "#dbeafe"
                                            : "transparent",
                                    },
                                },
                                [
                                    h(
                                        "span",
                                        {
                                            ...api.getBranchIndicatorProps(
                                                nodeProps,
                                            ),
                                            style: {
                                                width: "14px",
                                                color: "#4b5563",
                                                fontSize: "11px",
                                            },
                                        },
                                        [
                                            state.loading
                                                ? "…"
                                                : state.expanded
                                                  ? "▾"
                                                  : "▸",
                                        ],
                                        cleanups,
                                    ),
                                    renderCheckbox(api, nodeProps, cleanups),
                                    state.renaming
                                        ? h(
                                              "input",
                                              {
                                                  ...api.getNodeRenameInputProps(
                                                      nodeProps,
                                                  ),
                                                  "data-focus-key": `rename-${state.value}`,
                                                  style: {
                                                      padding: "2px 6px",
                                                      border: "1px solid #1d4ed8",
                                                      borderRadius: "4px",
                                                      fontSize: "13px",
                                                  },
                                              },
                                              [],
                                              cleanups,
                                          )
                                        : h(
                                              "span",
                                              {
                                                  ...api.getBranchTextProps(
                                                      nodeProps,
                                                  ),
                                                  style: { fontWeight: "500" },
                                              },
                                              [
                                                  state.loading
                                                      ? `${label} (loading…)`
                                                      : label,
                                              ],
                                              cleanups,
                                          ),
                                ],
                                cleanups,
                            ),
                            h(
                                "div",
                                {
                                    ...api.getBranchContentProps(nodeProps),
                                    style: {
                                        display: state.expanded
                                            ? "flex"
                                            : "none",
                                        flexDirection: "column",
                                        gap: "2px",
                                    },
                                },
                                state.expanded
                                    ? children.map((child, idx) =>
                                          renderNode(
                                              api,
                                              child,
                                              [...indexPath, idx],
                                              cleanups,
                                          ),
                                      )
                                    : [],
                                cleanups,
                            ),
                        ],
                        cleanups,
                    );
                }

                return h(
                    "div",
                    {
                        ...api.getItemProps(nodeProps),
                        style: {
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            padding: "4px 8px",
                            paddingLeft: `${(state.depth - 1) * 18 + 30}px`,
                            borderRadius: "6px",
                            cursor: "pointer",
                            backgroundColor: state.selected
                                ? "#dbeafe"
                                : "transparent",
                        },
                    },
                    [
                        renderCheckbox(api, nodeProps, cleanups),
                        state.renaming
                            ? h(
                                  "input",
                                  {
                                      ...api.getNodeRenameInputProps(nodeProps),
                                      "data-focus-key": `rename-${state.value}`,
                                      style: {
                                          padding: "2px 6px",
                                          border: "1px solid #1d4ed8",
                                          borderRadius: "4px",
                                          fontSize: "13px",
                                      },
                                  },
                                  [],
                                  cleanups,
                              )
                            : h(
                                  "span",
                                  api.getItemTextProps(nodeProps),
                                  [label],
                                  cleanups,
                              ),
                    ],
                    cleanups,
                );
            };

            draw = () => {
                render((cleanups) => {
                    const api = connectTreeViewWeb(service, identityNormalize);
                    const topNodes = api.collection.getNodeChildren(
                        api.collection.rootNode,
                    );

                    const rootEl = h(
                        "div",
                        {
                            ...api.getRootProps(),
                            style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: "10px",
                            },
                        },
                        [
                            h("div", { style: STORY_STYLES.row }, [
                                h(
                                    "span",
                                    {
                                        ...api.getLabelProps(),
                                        style: STORY_STYLES.heading,
                                    },
                                    ["Project files"],
                                    cleanups,
                                ),
                                h(
                                    "span",
                                    {
                                        "data-testid": "checked-summary",
                                        style: STORY_STYLES.badge,
                                    },
                                    [
                                        `Checked: ${api.checkedValue.length > 0 ? api.checkedValue.join(", ") : "none"}`,
                                    ],
                                ),
                            ]),
                            h("div", { style: STORY_STYLES.muted }, [
                                "Click checkboxes for tri-state selection, press F2 on a focused node to rename (Enter/Escape), or expand remote-assets to lazy-load.",
                            ]),
                            h(
                                "div",
                                {
                                    ...api.getTreeProps(),
                                    style: {
                                        border: "1px solid #d1d5db",
                                        borderRadius: "8px",
                                        padding: "8px",
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: "2px",
                                    },
                                },
                                topNodes.map((node, idx) =>
                                    renderNode(api, node, [idx], cleanups),
                                ),
                                cleanups,
                            ),
                        ],
                        cleanups,
                    );

                    if (api.renaming && api.renamingValue) {
                        queueMicrotask(() => {
                            const input =
                                rootEl.querySelector<HTMLInputElement>(
                                    `[data-part="node-rename-input"][data-value="${CSS.escape(api.renamingValue!)}"]`,
                                );
                            if (input && document.activeElement !== input) {
                                input.focus();
                                input.select();
                            }
                        });
                    }

                    return rootEl;
                });
            };

            draw();
        }),
    play: async ({ canvasElement }) => {
        // 1. Tri-state checkbox: check one child of `src` -> `src` becomes indeterminate.
        const indexCheckbox = canvasElement.querySelector<HTMLElement>(
            '[data-part="node-checkbox"][data-value="src/index.ts"]',
        );
        await expect(indexCheckbox).not.toBeNull();
        await fireEvent.click(indexCheckbox!);

        await waitFor(() => {
            const srcCheckbox = canvasElement.querySelector<HTMLElement>(
                '[data-part="node-checkbox"][data-value="src"]',
            );
            expect(srcCheckbox?.getAttribute("aria-checked")).toBe("mixed");
        });

        // 2. Inline rename via F2 + Enter on README.md.
        const getReadmeItem = () =>
            canvasElement.querySelector<HTMLElement>(
                '[data-part="item"][data-value="README.md"]',
            );
        await expect(getReadmeItem()).not.toBeNull();
        getReadmeItem()!.focus();
        await fireEvent.focus(getReadmeItem()!);
        const treeEl =
            canvasElement.querySelector<HTMLElement>('[role="tree"]');
        await fireEvent.keyDown(treeEl!, { key: "F2" });

        await waitFor(() => {
            const renameInput = canvasElement.querySelector<HTMLInputElement>(
                '[data-part="node-rename-input"][data-value="README.md"]',
            );
            expect(renameInput).not.toBeNull();
        });

        const renameInput = canvasElement.querySelector<HTMLInputElement>(
            '[data-part="node-rename-input"][data-value="README.md"]',
        )!;
        renameInput.value = "GUIDE.md";
        await fireEvent.keyDown(renameInput, { key: "Enter" });

        await waitFor(() => {
            const itemText = canvasElement.querySelector(
                '[data-part="item"][data-value="README.md"] [data-part="item-text"]',
            );
            expect(itemText?.textContent).toBe("GUIDE.md");
        });

        // 3. Async lazy-loaded folder `remote`.
        const remoteControl = canvasElement.querySelector<HTMLElement>(
            '[data-part="branch-control"][data-value="remote"]',
        );
        await expect(remoteControl).not.toBeNull();
        await fireEvent.click(remoteControl!);

        await waitFor(() => {
            const loadedChild = canvasElement.querySelector(
                '[data-part="item"][data-value="remote/logo.svg"]',
            );
            expect(loadedChild).not.toBeNull();
        });
    },
} satisfies StoryObj;
