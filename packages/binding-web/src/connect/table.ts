// Web DOM prop connector for @pureform/machines/table.

import { dataAttr } from "@pureform/fsm-web";
import * as table from "@pureform/machines/table";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

export interface TableWebApi extends table.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getHeaderProps: () => Record<string, unknown>;
    readonly getBodyProps: () => Record<string, unknown>;
    readonly getFooterProps: () => Record<string, unknown>;
    readonly getHeaderRowProps: () => Record<string, unknown>;
    readonly getRowProps: (props: table.RowProps) => Record<string, unknown>;
    readonly getFooterRowProps: () => Record<string, unknown>;
    readonly getHeaderCellProps: (
        props?: table.HeaderCellProps,
    ) => Record<string, unknown>;
    readonly getCellProps: () => Record<string, unknown>;
    readonly getFooterCellProps: () => Record<string, unknown>;
    readonly getSelectionCellProps: (props: {
        readonly header?: boolean | undefined;
    }) => Record<string, unknown>;
    readonly getSortHeaderProps: (
        props: table.ColumnProps,
    ) => Record<string, unknown>;
    readonly getSortLabelProps: (
        props: table.ColumnProps,
    ) => Record<string, unknown>;
    readonly getSortIndicatorProps: (
        props: table.ColumnProps,
    ) => Record<string, unknown>;
}

export function connectTableWeb(
    service: table.Service,
    normalize: WebNormalizeProps = identityNormalize,
): TableWebApi {
    const api = table.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const dir = service.prop("dir");

    return {
        ...api,

        getRootProps() {
            return normalize({
                id: ids?.root ?? `table:${id}`,
                dir,
                role: "table",
            });
        },
        getHeaderProps() {
            return normalize({ role: "rowgroup" });
        },
        getBodyProps() {
            return normalize({ role: "rowgroup" });
        },
        getFooterProps() {
            return normalize({ role: "rowgroup" });
        },
        getHeaderRowProps() {
            return normalize({ role: "row" });
        },
        getRowProps({ value }) {
            const selected =
                api.selectionMode !== undefined && api.isSelected(value);
            return normalize({
                role: "row",
                "data-value": value,
                "data-selected": dataAttr(selected),
                "aria-selected":
                    api.selectionMode === undefined ? undefined : selected,
            });
        },
        getFooterRowProps() {
            return normalize({ role: "row" });
        },
        getHeaderCellProps({ column, sortable }: table.HeaderCellProps = {}) {
            return normalize({
                role: "columnheader",
                "data-column": column,
                "aria-sort":
                    sortable && column !== undefined
                        ? api.ariaSort(column)
                        : undefined,
            });
        },
        getCellProps() {
            return normalize({ role: "cell" });
        },
        getFooterCellProps() {
            return normalize({ role: "cell" });
        },
        getSelectionCellProps({ header }) {
            return normalize({
                role: header ? "columnheader" : "cell",
            });
        },
        getSortHeaderProps({ column }) {
            const sorted = api.sort?.column === column;
            return normalize({
                type: "button",
                "data-column": column,
                "data-sorted": dataAttr(sorted),
                "data-direction": sorted ? api.sort?.direction : undefined,
                onClick(event: { defaultPrevented: boolean }) {
                    if (event.defaultPrevented) return;
                    api.toggleSort(column);
                },
            });
        },
        getSortLabelProps() {
            return normalize({});
        },
        getSortIndicatorProps({ column }) {
            return normalize({
                "aria-hidden": true,
                "data-direction": api.arrowDirection(column),
            });
        },
    };
}
