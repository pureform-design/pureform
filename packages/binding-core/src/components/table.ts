// The table's contract, shared by every binding: the props Root takes for itself, the columns
// and rows the ready-made table takes as data, and how they map onto pureform's table machine
// (`@pureform/machines/table`: the sort and the chosen rows) and the selection. The table never
// sorts its rows itself; the ready-made table sorts its data by the sort.

import type {
    PartName,
    TestIdOverride,
    dataTableAnatomy,
} from "@pureform/anatomy";
import type { InstanceTokens, Selection } from "@pureform/styling";

import type { Unstyled } from "../parts";
import type { IndicationProps } from "./indication";
import type { VariantProp } from "./variants";

/** The table's parts. */
export type TablePart = PartName<typeof dataTableAnatomy>;

/** Which way a sorted column runs. */
export type TableSortDirection = "ascending" | "descending";

/** The column a table is sorted by, and which way. */
export interface TableSort {
    readonly column: string;
    readonly direction: TableSortDirection;
}

/** How rows are chosen: one at a time, or any number. */
export type TableSelectionMode = "single" | "multiple";

/** The table's variants and tokens. */
export interface TableVariantProps {
    /** Keeps the header at the top of the scrolling container (not on React Native). @control */
    readonly stickyHeader?: boolean | undefined;
    /** @control */
    readonly density?: VariantProp<"dataTable", "density">;
    /** Hover feedback for actionable rows. Defaults to whether selectionMode is supplied;
     *  set it explicitly when composing custom row actions. It adds no click behavior.
     *  @control */
    readonly rowHover?: boolean | undefined;
    readonly tokens?: InstanceTokens<"dataTable"> | undefined;
}

/** What Root takes for its behavior: the sort, the selection and the words. */
export interface TableBehaviorProps extends IndicationProps {
    /** The controlled sort, or `null` for none. */
    readonly sort?: TableSort | null | undefined;
    /** @default null */
    readonly defaultSort?: TableSort | null | undefined;
    readonly onSortChange?:
        | ((details: { readonly sort: TableSort | null }) => void)
        | undefined;
    /** The direction a column sorts in first. @default "ascending" @control */
    readonly sortStart?: TableSortDirection | undefined;
    /** Whether a third press on a sorted column clears the sort. @default true @control */
    readonly sortClearable?: boolean | undefined;
    /** How rows are chosen; leave it out for a table without a selection column. @control */
    readonly selectionMode?: TableSelectionMode | undefined;
    /** The controlled selection: the chosen rows' values. */
    readonly selection?: readonly string[] | undefined;
    /** @default [] */
    readonly defaultSelection?: readonly string[] | undefined;
    readonly onSelectionChange?:
        | ((details: { readonly selection: readonly string[] }) => void)
        | undefined;
    /** Every body row's value, which the select-all checkbox chooses. The ready-made table
     *  sets it from its rows. */
    readonly rowValues?: readonly string[] | undefined;
    /** The checkboxes' names in another language. */
    readonly translations?:
        | {
              readonly selectAll?: string | undefined;
              readonly selectRow?: string | undefined;
          }
        | undefined;
    /** The root's id. */
    readonly id?: string | undefined;
}

/** Everything Root takes for itself, besides the element's own props and `as`. */
export interface TableRootOwnProps
    extends TableVariantProps, TableBehaviorProps {
    /** Renders every other body row as `alternateRow`, on its own container color. @control */
    readonly striped?: boolean | undefined;
    readonly testId?: TestIdOverride<TablePart> | undefined;
    readonly unstyled?: Unstyled<TablePart> | undefined;
}

/** The keys of `TableRootOwnProps`, which Root keeps off its element. */
export const TABLE_ROOT_PROPS = [
    "stickyHeader",
    "density",
    "rowHover",
    "tokens",
    "sort",
    "defaultSort",
    "onSortChange",
    "sortStart",
    "sortClearable",
    "selectionMode",
    "selection",
    "defaultSelection",
    "onSelectionChange",
    "rowValues",
    "translations",
    "id",
    "indication",
    "striped",
    "testId",
    "unstyled",
] as const satisfies readonly (keyof TableRootOwnProps)[];

/** One column of the ready-made table. */
export interface TableColumn<Row, Node> {
    /** Its key: the sort's `column`, and by default the row's field it shows. */
    readonly id: string;
    /** Its header. @default its id */
    readonly header?: Node;
    /** Its footer cell; the footer row renders when any column has one. */
    readonly footer?: Node;
    /** Whether its header sorts the rows. */
    readonly sortable?: boolean | undefined;
    /** What a row's cell shows. @default the value, as text */
    readonly cell?: ((row: Row) => Node) | undefined;
    /** The value a row sorts by, and shows by default. @default `row[id]` */
    readonly value?: ((row: Row) => unknown) | undefined;
}

/** What the ready-made table renders inside Root. */
export interface TableContentProps<Row, Node> {
    readonly columns?: readonly TableColumn<Row, Node>[] | undefined;
    readonly rows?: readonly Row[] | undefined;
    /** A row's value, its key and what the selection holds. @default its stringified `id` (except a plain object's default text), else its index */
    readonly rowValue?: ((row: Row, index: number) => string) | undefined;
}

/** The keys of `TableContentProps`. */
export const TABLE_CONTENT_PROPS = [
    "columns",
    "rows",
    "rowValue",
] as const satisfies readonly (keyof TableContentProps<unknown, unknown>)[];

/** A column's value in a row: its `value`, else the row's field named by its id. */
export const tableCellValue = <Row>(
    column: Pick<TableColumn<Row, unknown>, "id" | "value">,
    row: Row,
): unknown =>
    column.value
        ? column.value(row)
        : (row as Record<string, unknown> | null)?.[column.id];

/** A cell's text where its column has no `cell`: its value as `String` gives it, `""` for none.
 *  A value of another kind than text, a number or a date wants a `cell` (or a `value` that gives
 *  its text). */
export const tableCellText = <Row>(
    column: Pick<TableColumn<Row, unknown>, "id" | "value">,
    row: Row,
): string => {
    const value = tableCellValue(column, row);
    // oxlint-disable-next-line typescript/no-base-to-string -- any value shows as `String` gives it: a date its own text, an object without one the default
    return value == null ? "" : String(value);
};

/** A row's value: `rowValue`, else its stringified `id`, else its index. Plain objects whose
 *  default text is `[object Object]` fall back to the index rather than sharing that key. */
export const tableRowValue = <Row>(
    row: Row,
    index: number,
    rowValue?: (row: Row, index: number) => string,
): string => {
    if (rowValue) return rowValue(row, index);
    const id = (row as Record<string, unknown> | null)?.["id"];
    if (id === undefined || id === null) return String(index);
    // oxlint-disable-next-line typescript/no-base-to-string -- custom IDs may implement toString or Symbol.toPrimitive; the default object text is rejected below
    const value = String(id);
    return typeof id === "object" && value === "[object Object]"
        ? String(index)
        : value;
};

/** The table's registry selection. */
export const tableSelection = (
    props: TableVariantProps & Pick<TableBehaviorProps, "selectionMode">,
): Selection<"dataTable"> => ({
    stickyHeader: props.stickyHeader,
    density: props.density,
    rowHover:
        props.rowHover ??
        (props.selectionMode !== undefined ? true : undefined),
    tokens: props.tokens,
});

/** The part a body row renders as: every other row of a striped table is `alternateRow`. */
export const tableRowPart = (
    index: number,
    striped: boolean | undefined,
): "row" | "alternateRow" =>
    striped && index % 2 === 1 ? "alternateRow" : "row";

/** What a ready-made table's body row is, for a function of the row in its `row` and
 *  `alternateRow` keys: `className={{ row: (each) => (each.selected ? "chosen" : undefined) }}`. */
export interface TableRowInstance<Row> {
    /** The row's 0-based index in the order shown (the sort's). */
    readonly index: number;
    /** The row's data. */
    readonly row: Row;
    /** The row's value, its key and what the selection holds. */
    readonly value: string;
    /** Whether the selection holds it. */
    readonly selected: boolean;
}

/** What a ready-made table's body cell is, for a function of the cell in its `cell` key. */
export interface TableCellInstance<Row> {
    /** Its row's 0-based index in the order shown. */
    readonly rowIndex: number;
    /** Its row's data. */
    readonly row: Row;
    /** Its column's id. */
    readonly column: string;
    /** Its column's 0-based index. */
    readonly columnIndex: number;
}

/** What a ready-made table's header or footer cell is, for a function of the cell in its
 *  `headerCell`, `footerCell`, `sortHeader`, `sortLabel` and `sortIndicator` keys. */
export interface TableColumnInstance {
    /** Its column's id (`""` for the selection column's footer cell). */
    readonly column: string;
    /** Its column's 0-based index (-1 for the selection column's footer cell). */
    readonly columnIndex: number;
}

/** The ready-made table's repeated parts, each to its copy. */
export interface TableInstances<Row> {
    readonly row: TableRowInstance<Row>;
    readonly alternateRow: TableRowInstance<Row>;
    readonly cell: TableCellInstance<Row>;
    readonly headerCell: TableColumnInstance;
    readonly footerCell: TableColumnInstance;
    readonly sortHeader: TableColumnInstance;
    readonly sortLabel: TableColumnInstance;
    readonly sortIndicator: TableColumnInstance;
}
