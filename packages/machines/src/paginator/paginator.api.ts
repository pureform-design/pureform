import type {
    PaginatorApi,
    PaginatorService,
    ResolvedIntlTranslations,
} from "./paginator.types";

const DEFAULT_TRANSLATIONS: ResolvedIntlTranslations = {
    rootLabel: "Pagination",
    firstTriggerLabel: "First page",
    prevTriggerLabel: "Previous page",
    nextTriggerLabel: "Next page",
    lastTriggerLabel: "Last page",
    itemLabel: ({ page }) => `Page ${page}`,
};

export function createPaginatorApi(service: PaginatorService): PaginatorApi {
    const { context, computed, prop, send } = service;
    const id = prop("id");
    const customIds = prop("ids");
    const customTranslations = prop("translations");
    const page = context.get("page");
    const pageSize = context.get("pageSize");
    const count = prop("count");
    const totalPages = computed("totalPages");
    const pages = computed("pages");
    const pageRange = computed("pageRange");
    const previousPage = computed("previousPage");
    const nextPage = computed("nextPage");
    const rootId = customIds.root ?? `pagination:${id}`;

    return {
        page,
        count,
        pageSize,
        totalPages,
        pages,
        type: prop("type"),
        getPageUrl: prop("getPageUrl"),
        pageRange,
        previousPage,
        nextPage,
        isFirstPage: previousPage === null,
        isLastPage: nextPage === null,
        dir: prop("dir"),
        translations: {
            rootLabel:
                customTranslations?.rootLabel ?? DEFAULT_TRANSLATIONS.rootLabel,
            firstTriggerLabel:
                customTranslations?.firstTriggerLabel ??
                DEFAULT_TRANSLATIONS.firstTriggerLabel,
            prevTriggerLabel:
                customTranslations?.prevTriggerLabel ??
                DEFAULT_TRANSLATIONS.prevTriggerLabel,
            nextTriggerLabel:
                customTranslations?.nextTriggerLabel ??
                DEFAULT_TRANSLATIONS.nextTriggerLabel,
            lastTriggerLabel:
                customTranslations?.lastTriggerLabel ??
                DEFAULT_TRANSLATIONS.lastTriggerLabel,
            itemLabel:
                customTranslations?.itemLabel ?? DEFAULT_TRANSLATIONS.itemLabel,
        },
        ids: {
            root: rootId,
            firstTrigger:
                customIds.firstTrigger ?? `pagination:${id}:first-trigger`,
            prevTrigger:
                customIds.prevTrigger ?? `pagination:${id}:prev-trigger`,
            nextTrigger:
                customIds.nextTrigger ?? `pagination:${id}:next-trigger`,
            lastTrigger:
                customIds.lastTrigger ?? `pagination:${id}:last-trigger`,
            item:
                customIds.item ??
                ((value: number) => `${rootId}:item:${value}`),
            ellipsis:
                customIds.ellipsis ??
                ((index: number) => `${rootId}:ellipsis:${index}`),
        },
        setPage(nextPageValue) {
            send({ type: "SET_PAGE", page: nextPageValue });
        },
        setPageSize(size) {
            send({ type: "SET_PAGE_SIZE", size });
        },
        goToFirstPage() {
            send({ type: "FIRST_PAGE" });
        },
        goToLastPage() {
            send({ type: "LAST_PAGE" });
        },
        goToPrevPage() {
            send({ type: "PREVIOUS_PAGE" });
        },
        goToNextPage() {
            send({ type: "NEXT_PAGE" });
        },
        slice(data) {
            return data.slice(pageRange.start, pageRange.end);
        },
    };
}
