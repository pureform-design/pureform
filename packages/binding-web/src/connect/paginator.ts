// Web DOM connector for the pure @pureform/machines/paginator state machine.

import { dataAttr } from "@pureform/fsm-web";
import * as paginator from "@pureform/machines/paginator";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

export interface PaginatorWebApi extends paginator.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getItemProps: (
        props: paginator.ItemProps,
    ) => Record<string, unknown>;
    readonly getEllipsisProps: (
        props: paginator.EllipsisProps,
    ) => Record<string, unknown>;
    readonly getPageSizeProps: () => Record<string, unknown>;
    readonly getPageSizeLabelProps: () => Record<string, unknown>;
    readonly getPageSizeSelectProps: () => Record<string, unknown>;
    readonly getRangeLabelProps: () => Record<string, unknown>;
    readonly getActionsProps: () => Record<string, unknown>;
    readonly getFirstTriggerProps: () => Record<string, unknown>;
    readonly getPrevTriggerProps: () => Record<string, unknown>;
    readonly getNextTriggerProps: () => Record<string, unknown>;
    readonly getLastTriggerProps: () => Record<string, unknown>;
}

/** Connects a running paginator FSM service to Web DOM attribute/event props. */
export function connectPaginatorWeb(
    service: paginator.Service,
    normalize: WebNormalizeProps = identityNormalize,
): PaginatorWebApi {
    const api = paginator.createApi(service);
    const dir = service.prop("dir");

    const rootId = api.ids.root;
    const pageSizeLabelId = `${rootId}:size-label`;

    return {
        ...api,

        getRootProps() {
            return normalize({
                id: rootId,
                role: "group",
                dir,
                "aria-label": api.translations.rootLabel,
                "data-scope": "paginator",
                "data-part": "root",
            });
        },

        getItemProps(itemProps: paginator.ItemProps) {
            const isSelected = api.page === itemProps.value;
            const isLink = api.type === "link";
            const href = isLink
                ? api.getPageUrl?.({
                      page: itemProps.value,
                      pageSize: api.pageSize,
                  })
                : undefined;
            return normalize({
                id: api.ids.item(itemProps.value),
                type: isLink ? undefined : "button",
                href,
                dir,
                "aria-label": api.translations.itemLabel({
                    page: itemProps.value,
                    totalPages: api.totalPages,
                }),
                "aria-current": isSelected ? "page" : undefined,
                "data-scope": "paginator",
                "data-part": "item",
                "data-selected": dataAttr(isSelected),
                onClick(event?: {
                    defaultPrevented?: boolean;
                    metaKey?: boolean;
                    ctrlKey?: boolean;
                    shiftKey?: boolean;
                    altKey?: boolean;
                    button?: number;
                    preventDefault?: () => void;
                }) {
                    if (event?.defaultPrevented) return;
                    if (
                        isLink &&
                        (event?.metaKey ||
                            event?.ctrlKey ||
                            event?.shiftKey ||
                            event?.altKey ||
                            (typeof event?.button === "number" &&
                                event.button !== 0))
                    ) {
                        return;
                    }
                    if (isLink && !href) {
                        event?.preventDefault?.();
                    }
                    api.setPage(itemProps.value);
                },
            });
        },

        getEllipsisProps(ellipsisProps: paginator.EllipsisProps) {
            return normalize({
                id: api.ids.ellipsis(ellipsisProps.index),
                dir,
                "aria-hidden": true,
                "data-scope": "paginator",
                "data-part": "ellipsis",
            });
        },

        getPageSizeProps() {
            return normalize({
                dir,
                "data-scope": "paginator",
                "data-part": "pageSize",
            });
        },

        getPageSizeLabelProps() {
            return normalize({
                id: pageSizeLabelId,
                dir,
                "data-scope": "paginator",
                "data-part": "pageSizeLabel",
            });
        },

        getPageSizeSelectProps() {
            return normalize({
                dir,
                "data-scope": "paginator",
                "data-part": "pageSizeSelect",
            });
        },

        getRangeLabelProps() {
            return normalize({
                dir,
                role: "status",
                "aria-live": "polite",
                "aria-atomic": true,
                "data-scope": "paginator",
                "data-part": "rangeLabel",
            });
        },

        getActionsProps() {
            return normalize({
                dir,
                "data-scope": "paginator",
                "data-part": "actions",
            });
        },

        getFirstTriggerProps() {
            return normalize({
                id: api.ids.firstTrigger,
                type: "button",
                dir,
                disabled: api.isFirstPage,
                "aria-label": api.translations.firstTriggerLabel,
                "data-scope": "paginator",
                "data-part": "firstTrigger",
                "data-disabled": dataAttr(api.isFirstPage),
                onClick() {
                    if (api.isFirstPage) return;
                    api.goToFirstPage();
                },
            });
        },

        getPrevTriggerProps() {
            return normalize({
                id: api.ids.prevTrigger,
                type: "button",
                dir,
                disabled: api.isFirstPage,
                "aria-label": api.translations.prevTriggerLabel,
                "data-scope": "paginator",
                "data-part": "prevTrigger",
                "data-disabled": dataAttr(api.isFirstPage),
                onClick() {
                    if (api.isFirstPage) return;
                    api.goToPrevPage();
                },
            });
        },

        getNextTriggerProps() {
            return normalize({
                id: api.ids.nextTrigger,
                type: "button",
                dir,
                disabled: api.isLastPage,
                "aria-label": api.translations.nextTriggerLabel,
                "data-scope": "paginator",
                "data-part": "nextTrigger",
                "data-disabled": dataAttr(api.isLastPage),
                onClick() {
                    if (api.isLastPage) return;
                    api.goToNextPage();
                },
            });
        },

        getLastTriggerProps() {
            return normalize({
                id: api.ids.lastTrigger,
                type: "button",
                dir,
                disabled: api.isLastPage,
                "aria-label": api.translations.lastTriggerLabel,
                "data-scope": "paginator",
                "data-part": "lastTrigger",
                "data-disabled": dataAttr(api.isLastPage),
                onClick() {
                    if (api.isLastPage) return;
                    api.goToLastPage();
                },
            });
        },
    };
}
