import type { ListCollection } from "@pureform/fsm-collections";
import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

import type { ScrollToIndexFn } from "../shared/scroll-to-index";
export type {
    ScrollToIndexDetails,
    ScrollToIndexFn,
} from "../shared/scroll-to-index";

export type Direction = "ltr" | "rtl";
export type SelectionMode = "single" | "multiple" | "extended" | "none";
export type Orientation = "horizontal" | "vertical";

export interface SelectionListElementIds {
    readonly root?: string | undefined;
    readonly content?: string | undefined;
    readonly label?: string | undefined;
    readonly item?: ((value: string) => string) | undefined;
    readonly itemGroup?: ((id: string) => string) | undefined;
    readonly itemGroupLabel?: ((id: string) => string) | undefined;
}

export interface ValueChangeDetails<T = unknown> {
    readonly value: string[];
    readonly items: T[];
}

export interface SelectionDetails<T = unknown> {
    readonly value: string;
    readonly item: T;
}

export interface HighlightChangeDetails<T = unknown> {
    readonly highlightedValue: string | null;
    readonly highlightedItem: T | null;
}

export type SelectionListProps<T = unknown> = {
    readonly id: string;
    readonly ids?: SelectionListElementIds | undefined;
    readonly dir?: Direction | undefined;
    readonly collection: ListCollection<T>;
    readonly value?: readonly string[] | undefined;
    readonly defaultValue?: readonly string[] | undefined;
    readonly onValueChange?:
        | ((details: ValueChangeDetails<T>) => void)
        | undefined;
    readonly onSelect?: ((details: SelectionDetails<T>) => void) | undefined;
    readonly highlightedValue?: string | null | undefined;
    readonly defaultHighlightedValue?: string | null | undefined;
    readonly onHighlightChange?:
        | ((details: HighlightChangeDetails<T>) => void)
        | undefined;
    readonly scrollToIndexFn?: ScrollToIndexFn | undefined;
    readonly selectionMode?: SelectionMode | undefined;
    readonly deselectable?: boolean | undefined;
    readonly loopFocus?: boolean | undefined;
    readonly disabled?: boolean | undefined;
    readonly orientation?: Orientation | undefined;
    readonly typeahead?: boolean | undefined;
    readonly selectOnHighlight?: boolean | undefined;
    readonly highlightOnHover?: boolean | undefined;
    readonly disallowSelectAll?: boolean | undefined;
};

export type ResolvedSelectionListProps<T = unknown> = SelectionListProps<T> & {
    readonly dir: Direction;
    readonly selectionMode: SelectionMode;
    readonly deselectable: boolean;
    readonly loopFocus: boolean;
    readonly disabled: boolean;
    readonly orientation: Orientation;
    readonly typeahead: boolean;
    readonly selectOnHighlight: boolean;
    readonly highlightOnHover: boolean;
    readonly disallowSelectAll: boolean;
};

export type SelectionListContext = {
    value: readonly string[];
    highlightedValue: string | null;
    focused: boolean;
};

export type SelectionListComputed<T = unknown> = {
    readonly empty: boolean;
    readonly multiple: boolean;
    readonly hasSelectedItems: boolean;
    readonly valueAsString: string;
    readonly selectedItems: readonly T[];
    readonly highlightedItem: T | null;
};

export type SelectionListState = "idle";

export type SelectionListEvent =
    | { readonly type: "CONTENT.FOCUS" }
    | { readonly type: "CONTENT.BLUR" }
    | { readonly type: "HIGHLIGHT.NEXT" }
    | { readonly type: "HIGHLIGHT.PREV" }
    | { readonly type: "HIGHLIGHT.NEXT_ROW" }
    | { readonly type: "HIGHLIGHT.PREV_ROW" }
    | { readonly type: "HIGHLIGHT.FIRST" }
    | { readonly type: "HIGHLIGHT.LAST" }
    | { readonly type: "HIGHLIGHT.SET"; readonly value: string | null }
    | { readonly type: "HIGHLIGHT.TYPEAHEAD"; readonly query: string }
    | {
          readonly type: "ITEM.SELECT";
          readonly value: string;
          readonly replace?: boolean | undefined;
      }
    | {
          readonly type: "ITEM.CLICK";
          readonly value: string;
          readonly ctrlKey?: boolean | undefined;
          readonly metaKey?: boolean | undefined;
          readonly shiftKey?: boolean | undefined;
      }
    | { readonly type: "VALUE.SET"; readonly value: readonly string[] }
    | { readonly type: "VALUE.CLEAR"; readonly value?: string | undefined }
    | { readonly type: "VALUE.SELECT_ALL" };

export interface SelectionListSchema<T = unknown> extends MachineSchema {
    readonly props: ResolvedSelectionListProps<T>;
    readonly state: SelectionListState;
    readonly context: SelectionListContext;
    readonly computed: SelectionListComputed<T>;
    readonly event: SelectionListEvent;
    readonly action: string;
    readonly guard: string;
}

export type SelectionListMachine<T = unknown> = Machine<SelectionListSchema<T>>;
export type SelectionListService<T = unknown> = Service<SelectionListSchema<T>>;

export interface SelectionListItemProps<T = unknown> {
    readonly item: T;
    readonly highlightOnHover?: boolean | undefined;
}

export interface SelectionListItemState {
    readonly value: string;
    readonly disabled: boolean;
    readonly selected: boolean;
    readonly highlighted: boolean;
}

export interface SelectionListApi<T = unknown> {
    readonly empty: boolean;
    readonly hasSelectedItems: boolean;
    readonly valueAsString: string;
    readonly focused: boolean;
    readonly disabled: boolean;
    readonly multiple: boolean;
    readonly orientation: Orientation;
    readonly dir: Direction;
    readonly value: readonly string[];
    readonly selectedItems: readonly T[];
    readonly highlightedValue: string | null;
    readonly highlightedItem: T | null;
    readonly collection: ListCollection<T>;
    readonly ids: {
        readonly root: string;
        readonly content: string;
        readonly label: string;
        item(value: string): string;
        itemGroup(id: string): string;
        itemGroupLabel(id: string): string;
    };
    setValue(value: readonly string[]): void;
    clearValue(value?: string): void;
    selectValue(value: string): void;
    selectAll(): void;
    highlightValue(value: string | null): void;
    highlightFirst(): void;
    highlightLast(): void;
    highlightNext(): void;
    highlightPrevious(): void;
    highlightNextRow(): void;
    highlightPreviousRow(): void;
    clearHighlightedValue(): void;
    getItemState(props: SelectionListItemProps<T>): SelectionListItemState;
}
