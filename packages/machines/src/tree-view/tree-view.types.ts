import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

import type { ScrollToIndexFn } from "../shared/scroll-to-index";
export type {
    ScrollToIndexDetails,
    ScrollToIndexFn,
} from "../shared/scroll-to-index";

import type { TreeCollection, VisibleTreeNode } from "./tree-view.collection";

export type SelectionMode = "single" | "multiple";

export type CheckedState = boolean | "indeterminate";

export type LoadingStatus = "idle" | "loading" | "loaded" | "error";

export type TreeViewTranslations = {
    readonly treeLabel?: string | undefined;
    readonly renameInputLabel?: ((label: string) => string) | undefined;
    readonly nodeCheckboxLabel?: ((label: string) => string) | undefined;
    readonly branchExpanded?: ((label: string) => string) | undefined;
    readonly branchCollapsed?: ((label: string) => string) | undefined;
};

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
    readonly loading: boolean;
    readonly checked: CheckedState;
    readonly renaming: boolean;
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

export type CheckedChangeDetails = {
    readonly checkedValue: string[];
};

export type TreeViewAbortSignal = {
    readonly aborted: boolean;
    readonly reason: any;
    onabort: ((this: TreeViewAbortSignal, ev: any) => any) | null;
    throwIfAborted(): void;
    addEventListener(
        type: string,
        listener: (...args: any[]) => any,
        options?: any,
    ): void;
    removeEventListener(
        type: string,
        listener: (...args: any[]) => any,
        options?: any,
    ): void;
    dispatchEvent(event: any): boolean;
};

export type TreeViewAbortController = {
    readonly signal: TreeViewAbortSignal;
    abort(reason?: unknown): void;
};

export type LoadChildrenDetails<T = any> = {
    readonly value: string;
    readonly indexPath: number[];
    readonly node: T;
    readonly signal: TreeViewAbortSignal;
};

export type LoadChildrenCompleteDetails<T = any> = {
    readonly value: string;
    readonly indexPath: number[];
    readonly node: T;
    readonly children: T[];
};

export type LoadChildrenErrorDetails<T = any> = {
    readonly value: string;
    readonly indexPath: number[];
    readonly node: T;
    readonly error: unknown;
};

export type RenameStartDetails = {
    readonly value: string;
    readonly indexPath: number[];
};

export type BeforeRenameDetails = {
    readonly value: string;
    readonly indexPath: number[];
    readonly label: string;
};

export type RenameCompleteDetails = {
    readonly value: string;
    readonly indexPath: number[];
    readonly label: string;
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
    readonly translations?: TreeViewTranslations | undefined;
    /**
     * Tree collection backing the view. Keep the collection reference stable
     * (e.g. memoized across renders) when using `loadChildren`: replacing
     * `collection` aborts in-flight loads and clears cached `loadedChildren`.
     */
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
    readonly checkedValue?: string[] | undefined;
    readonly defaultCheckedValue?: string[] | undefined;
    readonly onExpandedChange?:
        | ((details: ExpandedChangeDetails) => void)
        | undefined;
    readonly onSelectionChange?:
        | ((details: SelectionChangeDetails) => void)
        | undefined;
    readonly onFocusChange?:
        | ((details: FocusChangeDetails) => void)
        | undefined;
    readonly scrollToIndexFn?: ScrollToIndexFn | undefined;
    readonly onCheckedChange?:
        | ((details: CheckedChangeDetails) => void)
        | undefined;
    readonly loadChildren?:
        | ((details: LoadChildrenDetails<T>) => Promise<T[]>)
        | undefined;
    readonly onLoadChildrenComplete?:
        | ((details: LoadChildrenCompleteDetails<T>) => void)
        | undefined;
    readonly onLoadChildrenError?:
        | ((details: LoadChildrenErrorDetails<T>) => void)
        | undefined;
    readonly canRename?:
        | ((node: T, indexPath: number[]) => boolean)
        | undefined;
    readonly onRenameStart?:
        | ((details: RenameStartDetails) => void)
        | undefined;
    readonly onBeforeRename?:
        | ((details: BeforeRenameDetails) => boolean | void)
        | undefined;
    readonly onRenameComplete?:
        | ((details: RenameCompleteDetails) => void)
        | undefined;
    readonly itemInteractionSource?:
        | ((value: string) => MutableInteractionSource | undefined)
        | undefined;
};

export type TreeViewContext<T = any> = {
    expandedValue: string[];
    selectedValue: string[];
    focusedValue: string | null;
    checkedValue: string[];
    loadingValues: string[];
    loadingStatus: Record<string, LoadingStatus>;
    loadedChildren: Record<string, T[]>;
    renamingValue: string | null;
};

export type TreeViewRefs = {
    anchorValue: string | null;
    typeaheadBuffer: string;
    typeaheadTimer: ReturnType<typeof setTimeout> | null;
    abortControllers: Map<string, TreeViewAbortController>;
    lastExpanded: string[];
    stopped: boolean;
    onStop: (() => void) | null;
};

export type TreeViewState = "idle" | "renaming";

export type TreeViewEvent<T = any> =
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
    | { type: "NODE.SELECT_PARENT"; value: string }
    | { type: "NODE.EXPAND_PARENT"; value: string }
    | { type: "NODE.TOGGLE_CHECKED"; value: string }
    | { type: "NODE.START_RENAME"; value: string }
    | { type: "NODE.CANCEL_RENAME" }
    | { type: "NODE.SUBMIT_RENAME"; value: string; label: string }
    | { type: "EXPANDED.SET"; value: string[] }
    | { type: "EXPANDED.EXPAND"; value?: string[] | undefined }
    | { type: "EXPANDED.COLLAPSE"; value?: string[] | undefined }
    | { type: "SELECTED.SET"; value: string[] }
    | { type: "SELECTED.SELECT"; value?: string[] | undefined }
    | { type: "SELECTED.DESELECT"; value?: string[] | undefined }
    | { type: "CHECKED.SET"; value: string[] }
    | { type: "FOCUSED.SET"; value: string | null }
    | { type: "FOCUSED.FOCUS"; value?: string | undefined }
    | {
          type: "LOAD_CHILDREN.COMPLETE";
          value: string;
          indexPath: number[];
          node: T;
          children: T[];
      }
    | {
          type: "LOAD_CHILDREN.ERROR";
          value: string;
          indexPath: number[];
          node: T;
          error: unknown;
      };

export interface TreeViewSchema<T = any> extends MachineSchema {
    state: TreeViewState;
    props: TreeViewProps<T>;
    context: TreeViewContext<T>;
    refs: TreeViewRefs;
    event: TreeViewEvent<T>;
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
    readonly checkedValue: string[];
    readonly loadingValues: string[];
    readonly loadingStatus: Readonly<Record<string, LoadingStatus>>;
    readonly renamingValue: string | null;
    readonly renaming: boolean;
    readonly selectionMode: SelectionMode;
    readonly dir: "ltr" | "rtl";
    readonly rootId: string;
    readonly treeId: string;
    readonly labelId: string;
    readonly firstVisibleValue: string | null;
    readonly translations: TreeViewTranslations | undefined;
    readonly getNodeId: (value: string) => string;
    readonly getNodeState: (props: NodeProps<T>) => NodeState;
    readonly getVisibleNodes: () => VisibleTreeNode<T>[];
    readonly getCheckedMap: () => Record<string, CheckedState>;
    readonly getLoadingStatus: (value: string) => LoadingStatus;
    readonly focus: (value?: string) => void;
    readonly expand: (value?: string[]) => void;
    readonly collapse: (value?: string[]) => void;
    readonly expandParent: (value: string) => void;
    readonly select: (value?: string[]) => void;
    readonly deselect: (value?: string[]) => void;
    readonly selectParent: (value: string) => void;
    readonly toggleChecked: (value: string) => void;
    readonly startRenaming: (value: string) => void;
    readonly cancelRenaming: () => void;
    readonly submitRenaming: (value: string, label: string) => void;
    readonly setExpandedValue: (value: string[]) => void;
    readonly setSelectedValue: (value: string[]) => void;
    readonly setFocusedValue: (value: string | null) => void;
    readonly setCheckedValue: (value: string[]) => void;
}
