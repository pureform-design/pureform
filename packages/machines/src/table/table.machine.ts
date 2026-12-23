import { createMachine } from "@pureform/fsm-core";

import { selectAllState, toggleAll, toggleRow } from "./table.logic";
import type { Sort } from "./table.logic";
import type {
    ResolvedTableProps,
    TableMachine,
    TableProps,
    TableSchema,
} from "./table.types";

const sameSort = (a: Sort | null, b: Sort | null | undefined) =>
    a?.column === b?.column && a?.direction === b?.direction;

const sameSelection = (a: string[], b: string[] | undefined) =>
    a.length === b?.length && a.every((value, index) => value === b[index]);

export const machine: TableMachine = createMachine<TableSchema>({
    id: "table",

    props({ props }) {
        return {
            ...props,
            id: props.id ?? "table",
            defaultSelection: props.defaultSelection ?? [],
        };
    },

    initialState: () => "idle",

    context({ prop, bindable }) {
        return {
            sort: bindable<Sort | null>(() => ({
                defaultValue: prop("defaultSort") ?? null,
                value: prop("sort"),
                isEqual: sameSort,
                onChange(sort) {
                    prop("onSortChange")?.({ sort });
                },
            })),
            selection: bindable<string[]>(() => ({
                defaultValue: prop("defaultSelection"),
                value: prop("selection"),
                isEqual: sameSelection,
                onChange(selection) {
                    prop("onSelectionChange")?.({ selection });
                },
            })),
        };
    },

    computed: {
        translations: ({ prop }) => {
            const given = prop("translations");
            return {
                selectAll: given?.selectAll ?? "Select all rows",
                selectRow: given?.selectRow ?? "Select row",
            };
        },
        selectAll: ({ prop, context }) =>
            selectAllState(context.get("selection"), prop("rows") ?? []),
    },

    on: {
        "SORT.SET": { actions: ["setSort"] },
        "SELECTION.SET": {
            guard: ({ prop }) => prop("selectionMode") !== undefined,
            actions: ["setSelection"],
        },
        "ROW.TOGGLE": {
            guard: ({ prop }) => prop("selectionMode") !== undefined,
            actions: ["toggleRow"],
        },
        "ALL.TOGGLE": {
            guard: ({ prop }) => prop("selectionMode") === "multiple",
            actions: ["toggleAll"],
        },
    },

    states: { idle: {} },

    implementations: {
        actions: {
            setSort({ context, event }) {
                if (event.type !== "SORT.SET") return;
                context.set("sort", event.sort ?? null);
            },
            setSelection({ context, event }) {
                if (event.type !== "SELECTION.SET") return;
                context.set("selection", [...event.selection]);
            },
            toggleRow({ context, prop, event }) {
                if (event.type !== "ROW.TOGGLE") return;
                context.set(
                    "selection",
                    toggleRow(
                        context.get("selection"),
                        event.row,
                        prop("selectionMode"),
                    ),
                );
            },
            toggleAll({ context, prop }) {
                context.set(
                    "selection",
                    toggleAll(context.get("selection"), prop("rows") ?? []),
                );
            },
        },
    },
});
