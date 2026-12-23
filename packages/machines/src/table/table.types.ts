import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

import type {
    AriaSort,
    SelectAllState,
    SelectionMode,
    Sort,
    SortDirection,
} from "./table.logic";

export interface SortChangeDetails {
    /** The new sort, or `null` once cleared. */
    readonly sort: Sort | null;
}

export interface SelectionChangeDetails {
    /** The chosen rows' values. */
    readonly selection: string[];
}

export interface ElementIds {
    readonly root?: string | undefined;
}

/** The words the table says, for a locale other than English. */
export interface TableTranslations {
    /** The select-all checkbox's name. @default "Select all rows" */
    readonly selectAll: string;
    /** A row checkbox's name. @default "Select row" */
    readonly selectRow: string;
}

export type TableProps = {
    readonly id?: string | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    readonly ids?: ElementIds | undefined;
    /** The controlled sort, or `null` for none. */
    readonly sort?: Sort | null | undefined;
    /** The sort it starts with when `sort` isn't controlled. @default null */
    readonly defaultSort?: Sort | null | undefined;
    readonly onSortChange?: ((details: SortChangeDetails) => void) | undefined;
    /** The direction a column sorts in first. @default "ascending" */
    readonly sortStart?: SortDirection | undefined;
    /** Whether a third press on a sorted column clears the sort, rather than turning it back.
     *  @default true */
    readonly sortClearable?: boolean | undefined;
    /** How rows are chosen; leave it out for a table without selection. */
    readonly selectionMode?: SelectionMode | undefined;
    /** The controlled selection: the chosen rows' values. */
    readonly selection?: string[] | undefined;
    /** @default [] */
    readonly defaultSelection?: string[] | undefined;
    readonly onSelectionChange?:
        | ((details: SelectionChangeDetails) => void)
        | undefined;
    /** Every body row's value, in order, which select-all chooses. */
    readonly rows?: string[] | undefined;
    readonly translations?:
        | { readonly [K in keyof TableTranslations]?: string | undefined }
        | undefined;
};

export type ResolvedTableProps = TableProps & {
    readonly id: string;
    readonly defaultSelection: string[];
};

export type TableEvent =
    | { readonly type: "SORT.SET"; readonly sort: Sort | null }
    | { readonly type: "SELECTION.SET"; readonly selection: string[] }
    | { readonly type: "ROW.TOGGLE"; readonly row: string }
    | { readonly type: "ALL.TOGGLE" };

export type TableContext = {
    sort: Sort | null;
    selection: string[];
};

export type TableComputed = {
    readonly translations: TableTranslations;
    readonly selectAll: SelectAllState;
};

export type TableAction =
    | "setSort"
    | "setSelection"
    | "toggleRow"
    | "toggleAll";

export interface TableSchema extends MachineSchema {
    readonly state: "idle";
    readonly part: "root";
    readonly action: TableAction;
    readonly effect: never;
    readonly props: ResolvedTableProps;
    readonly context: TableContext;
    readonly refs: Record<string, never>;
    readonly computed: TableComputed;
    readonly event: TableEvent;
    readonly host: Record<string, never>;
}

export type TableService = Service<TableSchema>;
export type TableMachine = Machine<TableSchema>;

/** A sortable column, by its value. */
export interface ColumnProps {
    readonly column: string;
}

/** A body row, by its value. */
export interface RowProps {
    readonly value: string;
}

/** A header cell: its column, when it has one, and whether it sorts. */
export interface HeaderCellProps {
    readonly column?: string | undefined;
    readonly sortable?: boolean | undefined;
}

export interface TableApi {
    readonly sort: Sort | null;
    readonly selection: string[];
    readonly selectionMode: SelectionMode | undefined;
    /** What the select-all checkbox shows. */
    readonly selectAll: SelectAllState;
    readonly translations: TableTranslations;
    readonly setSort: (sort: Sort | null) => void;
    /** Sorts by `column` as a press on its header does. */
    readonly toggleSort: (column: string) => void;
    readonly ariaSort: (column: string) => AriaSort;
    /** The way `column`'s sort arrow points: its direction when sorted, else the one a press
     *  would sort it in (`sortStart`). */
    readonly arrowDirection: (column: string) => SortDirection;
    readonly setSelection: (selection: string[]) => void;
    readonly isSelected: (row: string) => boolean;
    readonly toggleRow: (row: string) => void;
    readonly toggleAll: () => void;
}
