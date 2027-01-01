// The tree: an optional label over the tree, each node a pressable row (an optional leading icon
// and its text), a branch's row ending in the expand indicator, which turns over while it's
// expanded, over its children, indented from the start while it's expanded. Driven by
// @pureform/machines/tree-view for expanded, selected, and focused state plus keyboard navigation.

import { treeAnatomy } from "@pureform/anatomy";
import type { TestIdOverride } from "@pureform/anatomy";
import { isPresent, isTreeBranch, treeSelection } from "@pureform/binding-core";
import type {
    IndicationProps,
    TreeBehaviorProps,
    TreeInstances,
    TreeNode,
    TreeNodeInstance,
    TreePart,
    TreeVariantProps,
} from "@pureform/binding-core";
import { useMachine } from "@pureform/fsm-react-native";
import * as treeView from "@pureform/machines/tree-view";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Platform, Text, TextInput, View } from "react-native";

import { Checkbox } from "../checkbox/checkbox";
import { Expanding } from "../expand";
import { iconParts } from "../icon-style";
import { useIcon } from "../icons";
import { useSurfaceIndication } from "../indication";
import { testIdOf, withEngine } from "../parts";
import { useDirection } from "../provider";
import { useNativeSlotReader, withUnselectable } from "../slot-props";
import type { NativeSlotProps, PartSlots } from "../slot-props";
import { useComponentSlots } from "../styles";

const [INDICATION] = treeAnatomy.indication!;

type Node = TreeNode<ReactNode>;

/** What each part renders as, for its keyed `style` and `slotProps`. */
export interface TreeHosts {
    readonly leading: "View";
    readonly content: "View";
    readonly supportingText: "Text";
    readonly trailing: "View";
    readonly indicator: "View";
    readonly node: "Pressable";
    readonly text: "Text";
    readonly branch: "View";
    readonly group: "View";
    readonly root: "View";
    readonly label: "Text";
    readonly tree: "View";
}

/** The tree's props, with `style` and `slotProps` keyed by part (a node's parts also by node,
 *  `TreeNodeInstance`). */
export interface TreeProps
    extends
        TreeVariantProps,
        Omit<TreeBehaviorProps, "id" | "expandOnClick">,
        IndicationProps,
        NativeSlotProps<TreeHosts, TreeInstances<ReactNode>> {
    readonly items: readonly Node[];
    /** A label over the tree, which names it. */
    readonly label?: ReactNode;
    readonly "aria-label"?: string | undefined;
    /** Its words, for another language: what a row says on iOS and Android, its label with its
     *  level (`"src, level 1"` by default). */
    readonly translations?: TreeTranslations | undefined;
    readonly testId?: TestIdOverride<TreePart> | undefined;
}

interface TreeState {
    readonly props: TreeProps;
    readonly expanded: readonly string[];
    readonly selected: readonly string[];
    readonly checkable: boolean;
    readonly getChecked: (
        node: Node,
        indexPath: number[],
    ) => boolean | "indeterminate";
    readonly toggleChecked: (value: string) => void;
    readonly getChildren: (node: Node) => readonly Node[];
    readonly renamingValue: string | null;
    readonly submitRename: (value: string, label: string) => void;
    readonly cancelRename: () => void;
    readonly press: (value: string, branch: boolean) => void;
    /** On the web, the row that takes Tab. */
    readonly tabStop: string | undefined;
    readonly focused: (value: string) => void;
    /** On the web, each row's element, to move focus to. */
    readonly rows: Map<string, Focusable>;
}

interface Focusable {
    focus(): void;
}

/** What a row says on iOS and Android, which have no tree item: its label with its level (when
 *  the label is text, through `translations.level`), and whether it's expanded (a branch),
 *  selected and disabled. */
export const nativeTreeRow = (
    node: Node,
    level: number,
    state: { readonly expanded: boolean; readonly selected: boolean },
    translations?: TreeTranslations,
) => ({
    ...(typeof node.label === "string"
        ? {
              accessibilityLabel: (translations?.level ?? treeLevelLabel)(
                  node.label,
                  level,
              ),
          }
        : {}),
    accessibilityState: {
        selected: state.selected,
        disabled: !!node.disabled,
        ...(isTreeBranch(node) ? { expanded: state.expanded } : {}),
    },
});

const NODE_PARTS = [
    "branch",
    "node",
    "leading",
    "content",
    "text",
    "supportingText",
    "trailing",
    "indicator",
    "group",
] as const;

// The tree's per-part props for one node: each part's function of the copy gets the node.
const forNode = (
    slot: PartSlots,
    instance: () => TreeNodeInstance<ReactNode>,
): PartSlots => {
    if (!NODE_PARTS.some((part) => slot.each(part))) return slot;
    const each = instance();
    return {
        props: (part) => slot.props(part, each),
        style: (part, own) => slot.style(part, own, each),
        on: (part, name, own) => slot.on(part, name, own, each),
        with: (part, own) => slot.with(part, own, each),
        each: slot.each,
    };
};

function TreeExpandIcon(): ReactNode {
    return useIcon("tree", "expand", { fallback: "⌄" });
}

function Row(props: {
    readonly node: Node;
    readonly indexPath: number[];
    readonly level: number;
    /** Its place among its siblings, from 1, and how many they are. */
    readonly position: number;
    readonly count: number;
    readonly tree: TreeState;
}): ReactNode {
    const nativeSlots = useNativeSlotReader("tree");
    const { node, indexPath, tree } = props;
    const branch = isTreeBranch(node);
    const expanded = branch && tree.expanded.includes(node.value);
    const selectedNode = tree.selected.includes(node.value);
    const disabled = !!node.disabled;
    const renaming = tree.renamingValue === node.value;
    const initialLabel =
        node.textValue ??
        (typeof node.label === "string" ? node.label : node.value);
    const [renameDraft, setRenameDraft] = useState(initialLabel);
    useEffect(() => {
        if (renaming) setRenameDraft(initialLabel);
    }, [renaming, initialLabel]);
    const indication = useSurfaceIndication(INDICATION!, {
        indication: tree.props.indication,
        interactionSource: node.interactionSource,
        disabled,
    });
    const slots = useComponentSlots<TreePart>(
        "tree",
        indication.select(treeSelection(tree.props)),
        indication.states({
            selected: selectedNode,
            ...(expanded ? { expanded: true } : {}),
            ...(disabled ? { disabled: true } : {}),
            ...(node.mirrorLeading ? { mirrored: true } : {}),
        }),
    );
    const { styles: s, selected, views: v } = slots;
    const id = (part: TreePart) =>
        testIdOf(treeAnatomy, part, tree.props.testId);
    const slot = forNode(nativeSlots(tree.props), () => ({
        node,
        depth: props.level,
        branch,
        expanded,
        selected: selectedNode,
    }));
    const icon = iconParts(slots, id, slot);
    const textId = useId();
    const web = Platform.OS === "web";
    // The tree item's own ARIA: on a leaf's row, or a branch's view around its row and group.
    const item = {
        role: "treeitem",
        "aria-level": props.level,
        "aria-setsize": props.count,
        "aria-posinset": props.position,
        "aria-selected": selectedNode,
        "aria-labelledby": textId,
        ...(disabled ? { "aria-disabled": true } : {}),
        ...(branch ? { "aria-expanded": expanded } : {}),
    } as const;
    const press = () => {
        tree.press(node.value, branch);
    };
    const { onFocus, onBlur, ...pointer } = indication.handlers as {
        onFocus?: (event: never) => void;
        onBlur?: (event: never) => void;
    };
    // What takes focus and the keys on the web: the treeitem (a leaf's row, a branch's view).
    const focusable = {
        ...item,
        ref: (element: Focusable | null) => {
            if (element) tree.rows.set(node.value, element);
            else tree.rows.delete(node.value);
        },
        tabIndex: tree.tabStop === node.value ? 0 : -1,
        onFocus: (event: { target: unknown; currentTarget: unknown }) => {
            if (event.target !== event.currentTarget) return;
            onFocus?.(event as never);
            tree.focused(node.value);
        },
        onBlur: (event: { target: unknown; currentTarget: unknown }) => {
            if (event.target === event.currentTarget) onBlur?.(event as never);
        },
    };
    const checkboxLabel =
        typeof node.label === "string"
            ? node.label
            : (node.textValue ?? node.value);
    const pressableRow = (
        <v.node.Pressable
            {...slot.props("node")}
            {...(web && branch ? pointer : indication.handlers)}
            {...(web
                ? branch
                    ? {
                          // Plain inside its treeitem, out of the tab order: focus arriving
                          // by a press moves on to the treeitem.
                          tabIndex: -1,
                          onFocus: () => tree.rows.get(node.value)?.focus(),
                      }
                    : focusable
                : nativeTreeRow(
                      node,
                      props.level,
                      { expanded, selected: selectedNode },
                      tree.props.translations,
                  ))}
            onPress={slot.on("node", "onPress", press)}
            // React Native Web presses a tree item on Enter only; Space acts too, as the web's
            // tree.
            {...(web && !branch
                ? ({
                      onKeyDown: (event: {
                          target: unknown;
                          currentTarget: unknown;
                          nativeEvent: { key: string };
                          preventDefault?(): void;
                      }) => {
                          if (
                              event.target !== event.currentTarget ||
                              event.nativeEvent.key !== " " ||
                              disabled
                          )
                              return;
                          event.preventDefault?.();
                          press();
                      },
                  } as object)
                : {})}
            disabled={disabled}
            style={slot.style(
                "node",
                withUnselectable(
                    tree.checkable ? { ...s.node, flex: 1 } : s.node,
                ),
            )}
            testID={id("node")}
        >
            {icon("leading", node.leading)}
            <v.content.View
                {...slot.props("content")}
                style={slot.style("content", s.content)}
                testID={id("content")}
            >
                {renaming ? (
                    <TextInput
                        autoFocus
                        value={renameDraft}
                        onChangeText={setRenameDraft}
                        onSubmitEditing={() => {
                            tree.submitRename(node.value, renameDraft);
                            queueMicrotask(() =>
                                tree.rows.get(node.value)?.focus(),
                            );
                        }}
                        onBlur={() =>
                            tree.submitRename(node.value, renameDraft)
                        }
                        onKeyPress={(event) => {
                            if (event.nativeEvent.key === "Escape") {
                                tree.cancelRename();
                                queueMicrotask(() =>
                                    tree.rows.get(node.value)?.focus(),
                                );
                            }
                        }}
                        style={slot.style("text", s.text)}
                        testID={id("text")}
                    />
                ) : (
                    <v.text.Text
                        {...slot.props("text")}
                        nativeID={textId}
                        selectable={false}
                        style={slot.style("text", s.text)}
                        testID={id("text")}
                    >
                        {node.label}
                    </v.text.Text>
                )}
                {isPresent(node.supportingText) ? (
                    <v.supportingText.Text
                        {...slot.props("supportingText")}
                        selectable={false}
                        style={slot.style("supportingText", s.supportingText)}
                        testID={id("supportingText")}
                    >
                        {node.supportingText}
                    </v.supportingText.Text>
                ) : null}
            </v.content.View>
            {isPresent(node.trailing) ? (
                <v.trailing.View
                    {...slot.props("trailing")}
                    style={slot.style("trailing", s.trailing)}
                    testID={id("trailing")}
                >
                    {typeof node.trailing === "string" ||
                    typeof node.trailing === "number" ? (
                        <Text selectable={false} style={s.supportingText}>
                            {node.trailing}
                        </Text>
                    ) : (
                        node.trailing
                    )}
                </v.trailing.View>
            ) : null}
            {branch ? icon("indicator", <TreeExpandIcon />) : null}
            {indication.layer(selected)}
        </v.node.Pressable>
    );
    const row = tree.checkable ? (
        <View style={{ flexDirection: "row", alignItems: "center" }}>
            <View
                style={{ flexShrink: 0 }}
                {...(web
                    ? ({
                          onFocus: () => tree.focused(node.value),
                      } as object)
                    : {})}
            >
                <Checkbox
                    aria-label={checkboxLabel}
                    checked={tree.getChecked(node, indexPath)}
                    disabled={disabled}
                    onCheckedChange={() => tree.toggleChecked(node.value)}
                />
            </View>
            {pressableRow}
        </View>
    ) : (
        pressableRow
    );
    if (!branch) return row;
    return (
        <v.branch.View
            {...slot.props("branch")}
            {...(web
                ? ({
                      ...focusable,
                      // Enter and Space on the treeitem press its row.
                      onKeyDown: (event: {
                          target: unknown;
                          currentTarget: unknown;
                          nativeEvent: { key: string };
                          preventDefault?(): void;
                      }) => {
                          if (event.target !== event.currentTarget || disabled)
                              return;
                          const { key } = event.nativeEvent;
                          if (key !== "Enter" && key !== " ") return;
                          event.preventDefault?.();
                          press();
                      },
                  } as object)
                : {})}
            style={slot.style("branch", s.branch)}
            testID={id("branch")}
        >
            {row}
            <Expanding open={expanded}>
                <v.group.View
                    {...slot.props("group")}
                    style={slot.style("group", s.group)}
                    role="group"
                    testID={id("group")}
                >
                    {tree.getChildren(node).map((child, index, all) => (
                        <Row
                            key={child.value}
                            node={child}
                            indexPath={[...indexPath, index]}
                            level={props.level + 1}
                            position={index + 1}
                            count={all.length}
                            tree={tree}
                        />
                    ))}
                </v.group.View>
            </Expanding>
        </v.branch.View>
    );
}

function TreeImpl(props: TreeProps): ReactNode {
    const nativeSlots = useNativeSlotReader("tree");
    const generatedId = useId();
    const dir = useDirection();
    const collection = useMemo(
        () =>
            treeView.collection<Node>({
                rootNode: {
                    value: "__root__",
                    label: "",
                    children: props.items,
                },
                nodeToValue: (node) => node.value,
                nodeToString: (node) =>
                    node.textValue ??
                    (typeof node.label === "string" ? node.label : node.value),
                nodeToChildren: (node) =>
                    node.children ? [...node.children] : undefined,
                isNodeDisabled: (node) => !!node.disabled,
            }),
        [props.items],
    );
    const checkable =
        props.checkedValue !== undefined ||
        props.defaultCheckedValue !== undefined ||
        props.onCheckedValueChange !== undefined;
    const service = useMachine(treeView.machine, {
        id: generatedId,
        dir,
        collection,
        selectionMode: props.selectionMode ?? "single",
        expandOnClick: true,
        ...(props.expandedValue !== undefined
            ? { expandedValue: [...props.expandedValue] }
            : {}),
        ...(props.defaultExpandedValue !== undefined
            ? { defaultExpandedValue: [...props.defaultExpandedValue] }
            : {}),
        ...(props.selectedValue !== undefined
            ? { selectedValue: [...props.selectedValue] }
            : {}),
        ...(props.defaultSelectedValue !== undefined
            ? { defaultSelectedValue: [...props.defaultSelectedValue] }
            : {}),
        ...(props.checkedValue !== undefined
            ? { checkedValue: [...props.checkedValue] }
            : {}),
        ...(props.defaultCheckedValue !== undefined
            ? { defaultCheckedValue: [...props.defaultCheckedValue] }
            : {}),
        ...(props.canRename !== undefined
            ? {
                  canRename:
                      typeof props.canRename === "boolean"
                          ? () => props.canRename as boolean
                          : (props.canRename as (
                                node: Node,
                                indexPath: number[],
                            ) => boolean),
              }
            : {}),
        ...(props.loadChildren
            ? { loadChildren: props.loadChildren as never }
            : {}),
        ...(props.onRenameStart ? { onRenameStart: props.onRenameStart } : {}),
        ...(props.onRenameComplete
            ? { onRenameComplete: props.onRenameComplete }
            : {}),
        onExpandedChange: (details) =>
            props.onExpandedValueChange?.({
                expandedValue: details.expandedValue,
            }),
        onSelectionChange: (details) =>
            props.onSelectedValueChange?.({
                selectedValue: details.selectedValue,
            }),
        onCheckedChange: (details) =>
            props.onCheckedValueChange?.({
                checkedValue: details.checkedValue,
            }),
    });
    const api = treeView.connect(service);
    const { styles: s, views: v } = useComponentSlots<TreePart>(
        "tree",
        treeSelection(props),
    );
    const expanded = api.expandedValue;
    const selected = api.selectedValue;
    const focusedValue = api.focusedValue ?? undefined;
    // oxlint-disable-next-line react/refs -- the rows' registry is a Map held in a ref for the tree's life; each row registers itself in it
    const rows = useRef(new Map<string, Focusable>()).current;
    // Tracks when keyboard navigation updated focusedValue and needs DOM focus synced after render.
    const pendingFocus = useRef(false);
    useEffect(() => {
        if (!pendingFocus.current || focusedValue === undefined) return;
        const row = rows.get(focusedValue);
        if (!row) return;
        pendingFocus.current = false;
        row.focus();
    }, [focusedValue, expanded, rows]);
    const effectiveCollection = collection.withLoadedChildren(
        service.context.get("loadedChildren") as Readonly<
            Record<string, Node[]>
        >,
    );
    const visible = effectiveCollection.getVisibleNodes(expanded);
    const isShown = (value: string | undefined) =>
        value !== undefined && visible.some((row) => row.value === value);
    const tabStop = isShown(focusedValue)
        ? focusedValue
        : (visible.find((row) => selected.includes(row.value)) ?? visible[0])
              ?.value;
    const tree: TreeState = {
        tabStop,
        rows,
        focused: (value) => service.send({ type: "NODE.FOCUS", value }),
        props,
        expanded,
        selected,
        checkable,
        getChecked: (node, indexPath) =>
            api.getNodeState({ node, indexPath }).checked,
        toggleChecked: (value) => api.toggleChecked(value),
        getChildren: (node) => effectiveCollection.getNodeChildren(node),
        renamingValue: api.renamingValue,
        submitRename: (value, label) => api.submitRenaming(value, label),
        cancelRename: () => api.cancelRenaming(),
        press: (value, isBranch) =>
            service.send({
                type: "NODE.CLICK",
                value,
                isBranch,
                ctrlKey: props.selectionMode === "multiple",
            }),
    };
    const id = (part: TreePart) => testIdOf(treeAnatomy, part, props.testId);
    const slot = nativeSlots(props);
    // The keys, on the web, from the focused row.
    const onKeyDown = (event: {
        nativeEvent: {
            key: string;
            altKey?: boolean;
            ctrlKey?: boolean;
            metaKey?: boolean;
        };
        preventDefault(): void;
    }) => {
        if (api.renamingValue !== null) return;
        const { key } = event.nativeEvent;
        if (
            event.nativeEvent.altKey ||
            event.nativeEvent.ctrlKey ||
            event.nativeEvent.metaKey
        )
            return;
        if (focusedValue === undefined) return;
        const handled = () => {
            event.preventDefault();
            pendingFocus.current = true;
        };
        if (key === "ArrowDown") {
            handled();
            service.send({ type: "NODE.ARROW_DOWN" });
            return;
        }
        if (key === "ArrowUp") {
            handled();
            service.send({ type: "NODE.ARROW_UP" });
            return;
        }
        if (key === "Home") {
            handled();
            service.send({ type: "NODE.HOME" });
            return;
        }
        if (key === "End") {
            handled();
            service.send({ type: "NODE.END" });
            return;
        }
        if (key === "ArrowRight") {
            handled();
            service.send({
                type: dir === "rtl" ? "NODE.ARROW_LEFT" : "NODE.ARROW_RIGHT",
            });
            return;
        }
        if (key === "ArrowLeft") {
            handled();
            service.send({
                type: dir === "rtl" ? "NODE.ARROW_RIGHT" : "NODE.ARROW_LEFT",
            });
            return;
        }
        if (key === "F2") {
            event.preventDefault();
            service.send({ type: "NODE.START_RENAME", value: focusedValue });
            return;
        }
        if (key.length === 1 && key !== " ") {
            handled();
            service.send({ type: "NODE.TYPEAHEAD", key });
        }
    };
    return (
        <v.root.View
            {...slot.props("root")}
            style={slot.style("root", s.root)}
            testID={id("root")}
        >
            {isPresent(props.label) ? (
                <v.label.Text
                    {...slot.props("label")}
                    selectable={false}
                    style={slot.style("label", s.label)}
                    testID={id("label")}
                >
                    {props.label}
                </v.label.Text>
            ) : null}
            <v.tree.View
                {...slot.props("tree")}
                style={slot.style("tree", s.tree)}
                role="tree"
                aria-label={props["aria-label"]}
                {...(Platform.OS === "web" ? ({ onKeyDown } as object) : {})}
                testID={id("tree")}
            >
                {/* oxlint-disable-next-line react/refs -- the rows' registry is a Map held in a ref for the tree's life; each row registers itself in it */}
                {props.items.map((node, index, all) => (
                    <Row
                        key={node.value}
                        node={node}
                        indexPath={[index]}
                        level={1}
                        position={index + 1}
                        count={all.length}
                        tree={tree}
                    />
                ))}
            </v.tree.View>
        </v.root.View>
    );
}

/** The tree's words, for another language. */
export interface TreeTranslations {
    /** What a row says on iOS and Android: its label with its level. */
    readonly level?: ((label: string, level: number) => string) | undefined;
}

/** The English default for `TreeTranslations.level`: `"src, level 1"`. */
export const treeLevelLabel = (label: string, level: number): string =>
    `${label}, level ${level}`;

/** A tree, as Angular Material has it, its nodes drawn as Material list rows:
 *  `<Tree aria-label="Files" items={[{ value: "src", label: "src", children: [ … ] }]} />`. */
export const Tree = withEngine(TreeImpl, "Tree");
