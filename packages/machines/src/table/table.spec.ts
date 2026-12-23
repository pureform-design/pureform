import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as table from ".";

const {
    ariaSort,
    arrowDirection,
    compareValues,
    nextSort,
    selectAllState,
    sortRows,
    toggleAll,
    toggleRow,
} = table;

function start(props: table.Props = {}) {
    const service = createService(table.machine, {
        props: { id: "elements", rows: ["h", "he"], ...props },
        host: {},
    });
    service.start();
    const api = () => table.createApi(service);
    return {
        service,
        api,
        update(next: table.Props) {
            service.updateProps({ id: "elements", rows: ["h", "he"], ...next });
        },
        stop() {
            service.stop();
        },
    };
}

describe("sort arithmetic", () => {
    it("starts a column ascending, turns it, then clears it", () => {
        const first = nextSort(null, "name");
        expect(first).toEqual({ column: "name", direction: "ascending" });
        const second = nextSort(first, "name");
        expect(second).toEqual({ column: "name", direction: "descending" });
        expect(nextSort(second, "name")).toBeNull();
        expect(nextSort(second, "weight")).toEqual({
            column: "weight",
            direction: "ascending",
        });
    });

    it("turns back rather than clearing when it isn't clearable, and can start descending", () => {
        const startOpts = { start: "descending", clearable: false } as const;
        const first = nextSort(null, "name", startOpts);
        expect(first?.direction).toBe("descending");
        const second = nextSort(first, "name", startOpts);
        expect(second?.direction).toBe("ascending");
        expect(nextSort(second, "name", startOpts)?.direction).toBe(
            "descending",
        );
    });

    it("gives a column's aria-sort", () => {
        const sort = { column: "name", direction: "descending" } as const;
        expect(ariaSort(sort, "name")).toBe("descending");
        expect(ariaSort(sort, "weight")).toBe("none");
        expect(ariaSort(null, "name")).toBe("none");
    });

    it("points a column's arrow the way it's sorted, or the way a press would sort it", () => {
        const sort = { column: "name", direction: "ascending" } as const;
        expect(arrowDirection(sort, "name", "descending")).toBe("ascending");
        expect(arrowDirection(sort, "weight", "descending")).toBe("descending");
        expect(arrowDirection(null, "name")).toBe("ascending");
    });

    it("compares numbers by value, text in order with numbers inside, and empties last", () => {
        expect(compareValues(2, 10)).toBeLessThan(0);
        expect(compareValues("item 2", "item 10")).toBeLessThan(0);
        expect(compareValues("b", "a")).toBeGreaterThan(0);
        expect(compareValues(undefined, "a")).toBeGreaterThan(0);
        expect(compareValues("", "")).toBe(0);
    });

    it("sorts rows stably either way, empties last, and keeps them unsorted", () => {
        const rows = [
            { id: "a", n: 2 },
            { id: "b", n: undefined },
            { id: "c", n: 1 },
            { id: "d", n: 2 },
        ];
        const value = (row: (typeof rows)[number], column: string) =>
            row[column as "n"];
        const ids = (sorted: typeof rows) => sorted.map((row) => row.id);
        expect(
            ids(sortRows(rows, { column: "n", direction: "ascending" }, value)),
        ).toEqual(["c", "a", "d", "b"]);
        expect(
            ids(
                sortRows(rows, { column: "n", direction: "descending" }, value),
            ),
        ).toEqual(["a", "d", "c", "b"]);
        expect(ids(sortRows(rows, null, value))).toEqual(["a", "b", "c", "d"]);
    });
});

describe("selection arithmetic", () => {
    it("toggles a row, alone in single mode", () => {
        expect(toggleRow(["a"], "b")).toEqual(["a", "b"]);
        expect(toggleRow(["a", "b"], "a")).toEqual(["b"]);
        expect(toggleRow(["a"], "b", "single")).toEqual(["b"]);
    });

    it("shows and toggles select-all over the given rows", () => {
        const rows = ["a", "b", "c"];
        expect(selectAllState([], rows)).toBe(false);
        expect(selectAllState(["b"], rows)).toBe("indeterminate");
        expect(selectAllState(rows, rows)).toBe(true);
        expect(toggleAll(["b", "x"], rows)).toEqual(["b", "x", "a", "c"]);
        expect(toggleAll(["a", "b", "c", "x"], rows)).toEqual(["x"]);
    });
});

describe("the table machine (platform-agnostic FSM)", () => {
    it("cycles sort via toggleSort and reports ariaSort", () => {
        const onSortChange = vi.fn();
        const { api, stop } = start({ onSortChange });
        expect(api().ariaSort("name")).toBe("none");
        api().toggleSort("name");
        expect(api().ariaSort("name")).toBe("ascending");
        api().toggleSort("name");
        expect(api().ariaSort("name")).toBe("descending");
        api().toggleSort("name");
        expect(api().ariaSort("name")).toBe("none");
        expect(api().sort).toBeNull();
        expect(onSortChange).toHaveBeenLastCalledWith({ sort: null });
        stop();
    });

    it("follows a controlled sort", () => {
        const { api, update, stop } = start({
            sort: { column: "name", direction: "descending" },
        });
        expect(api().ariaSort("name")).toBe("descending");
        update({ sort: null });
        expect(api().ariaSort("name")).toBe("none");
        stop();
    });

    it("selects rows only with a selection mode", () => {
        const plain = start();
        plain.api().toggleRow("h");
        expect(plain.api().selection).toEqual([]);
        plain.stop();

        const onSelectionChange = vi.fn();
        const { api, stop } = start({
            selectionMode: "multiple",
            onSelectionChange,
        });
        api().toggleRow("h");
        expect(api().isSelected("h")).toBe(true);
        expect(api().selectAll).toBe("indeterminate");
        api().toggleAll();
        expect(api().selection).toEqual(["h", "he"]);
        expect(api().selectAll).toBe(true);
        api().toggleAll();
        expect(api().selection).toEqual([]);
        expect(onSelectionChange).toHaveBeenLastCalledWith({ selection: [] });
        stop();
    });

    it("has no select-all in single mode", () => {
        const { api, stop } = start({ selectionMode: "single" });
        api().toggleRow("h");
        api().toggleRow("he");
        expect(api().selection).toEqual(["he"]);
        api().toggleAll();
        expect(api().selection).toEqual(["he"]);
        stop();
    });

    it("names its checkboxes in English unless translated", () => {
        const { api, stop } = start({
            translations: { selectAll: "Tout sélectionner" },
        });
        expect(api().translations).toEqual({
            selectAll: "Tout sélectionner",
            selectRow: "Select row",
        });
        stop();
    });
});
