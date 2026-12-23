import { ariaSort, arrowDirection, nextSort } from "./table.logic";
import type { Sort } from "./table.logic";
import type { TableApi, TableService } from "./table.types";

export function createApi(service: TableService): TableApi {
    const sort = service.context.get("sort");
    const selection = service.context.get("selection");
    const selectionMode = service.prop("selectionMode");

    const setSort = (next: Sort | null) =>
        service.send({ type: "SORT.SET", sort: next });

    const toggleSort = (column: string) =>
        setSort(
            nextSort(sort, column, {
                start: service.prop("sortStart") ?? "ascending",
                clearable: service.prop("sortClearable") ?? true,
            }),
        );

    const isSelected = (row: string) => selection.includes(row);

    return {
        sort,
        selection,
        selectionMode,
        selectAll: service.computed("selectAll"),
        translations: service.computed("translations"),
        setSort,
        toggleSort,
        ariaSort: (column) => ariaSort(sort, column),
        arrowDirection: (column) =>
            arrowDirection(sort, column, service.prop("sortStart")),
        setSelection(next) {
            service.send({ type: "SELECTION.SET", selection: next });
        },
        isSelected,
        toggleRow(row) {
            service.send({ type: "ROW.TOGGLE", row });
        },
        toggleAll() {
            service.send({ type: "ALL.TOGGLE" });
        },
    };
}
