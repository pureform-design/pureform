import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

import type { TreeCollection } from "./tree-view.collection";

export type SelectionMode = "single" | "multiple";

export type NodeProps<T = any> = {
    readonly node: T;
    readonly indexPath: number[];
};

export type NodeState = {
    readonly id: string;
    readonly value: string;
    readonly indexPath: number[];
    readonly depth: number;
    readonly isBranch: boolean;
    readonly expanded: boolean;
    readonly selected: boolean;
    readonly focused: boolean;
    readonly disabled: boolean;
};

export type ExpandedChangeDetails = {
    readonly expandedValue: string[];
    readonly focusedValue: string | null;
};

export type SelectionChangeDetails = {
    readonly selectedValue: string[];
    readonly focusedValue: string | null;
};

export type FocusChangeDetails = {
    readonly focusedValue: string | null;
};

export type ElementIds = {
    readonly root?: string | undefined;
    readonly tree?: string | undefined;
    readonly label?: string | undefined;
    readonly node?: ((value: string) => string) | undefined;
};

export type TreeViewProps<T = any> = {
    readonly id: string;
    readonly dir?: "ltr" | "rtl" | undefined;
    readonly ids?: ElementIds | undefined;
    readonly collection: TreeCollection<T>;
    readonly selectionMode?: SelectionMode | undefined;
    readonly expandOnClick?: boolean | undefined;
    readonly typeahead?: boolean | undefined;
    readonly expandedValue?: string[] | undefined;
    readonly defaultExpandedValue?: string[] | undefined;
    readonly selectedValue?: string[] | undefined;
    readonly defaultSelectedValue?: string[] | undefined;
    readonly focusedValue?: string | null | undefined;
    readonly defaultFocusedValue?: string | null | undefined;
    readonly onExpandedChange?:
        | ((details: ExpandedChangeDetails) => void)
        | undefined;
    readonly onSelectionChange?:
        | ((details: SelectionChangeDetails) => void)
        | undefined;
    readonly onFocusChange?:
        | ((details: FocusChangeDetails) => void)
        | undefined;
    readonly itemInteractionSource?:
        | ((value: string) => MutableInteractionSource | undefined)
        | undefined;
};

export type TreeViewContext = {
    expandedValue: string[];
    selectedValue: string[];
    focusedValue: string | null;
};

export type TreeViewRefs = {
    anchorValue: string | null;
    typeaheadBuffer: string;
    typeaheadTimer: ReturnType<typeof setTimeout> | null;
    onStop: (() => void) | null;
};

export type TreeViewState = "idle";

export type TreeViewEvent =
    | {
          type: "NODE.CLICK";
          value: string;
          isBranch: boolean;
          shiftKey?: boolean | undefined;
          ctrlKey?: boolean | undefined;
          metaKey?: boolean | undefined;
      }
    | { type: "NODE.FOCUS"; value: string }
    | { type: "NODE.BLUR" }
    | { type: "NODE.ARROW_DOWN"; shiftKey?: boolean | undefined }
    | { type: "NODE.ARROW_UP"; shiftKey?: boolean | undefined }
    | { type: "NODE.ARROW_RIGHT" }
    | { type: "NODE.ARROW_LEFT" }
    | { type: "NODE.HOME"; shiftKey?: boolean | undefined }
    | { type: "NODE.END"; shiftKey?: boolean | undefined }
    | {
          type: "NODE.SELECT";
          value: string;
          shiftKey?: boolean | undefined;
          toggle?: boolean | undefined;
      }
    | { type: "NODE.TOGGLE_EXPAND"; value: string }
    | { type: "NODE.EXPAND_SIBLINGS"; value: string }
    | { type: "NODE.SELECT_ALL" }
    | { type: "NODE.TYPEAHEAD"; key: string }
    | { type: "EXPANDED.SET"; value: string[] }
    | { type: "EXPANDED.EXPAND"; value?: string[] | undefined }
    | { type: "EXPANDED.COLLAPSE"; value?: string[] | undefined }
    | { type: "SELECTED.SET"; value: string[] }
    | { type: "SELECTED.SELECT"; value?: string[] | undefined }
    | { type: "SELECTED.DESELECT"; value?: string[] | undefined }
    | { type: "FOCUSED.SET"; value: string | null };

export interface TreeViewSchema<T = any> extends MachineSchema {
    state: TreeViewState;
    props: TreeViewProps<T>;
    context: TreeViewContext;
    refs: TreeViewRefs;
    event: TreeViewEvent;
    action: string;
    guard: string;
    effect: string;
}

export type TreeViewMachine<T = any> = Machine<TreeViewSchema<T>>;
export type TreeViewService<T = any> = Service<TreeViewSchema<T>>;

export interface TreeViewApi<T = any> {
    readonly collection: TreeCollection<T>;
    readonly expandedValue: string[];
    readonly selectedValue: string[];
    readonly focusedValue: string | null;
    readonly selectionMode: SelectionMode;
    readonly dir: "ltr" | "rtl";
    readonly rootId: string;
    readonly treeId: string;
    readonly labelId: string;
    readonly firstVisibleValue: string | null;
    readonly getNodeId: (value: string) => string;
    readonly getNodeState: (props: NodeProps<T>) => NodeState;
    readonly expand: (value?: string[]) => void;
    readonly collapse: (value?: string[]) => void;
    readonly select: (value?: string[]) => void;
    readonly deselect: (value?: string[]) => void;
    readonly setExpandedValue: (value: string[]) => void;
    readonly setSelectedValue: (value: string[]) => void;
    readonly setFocusedValue: (value: string | null) => void;
}
