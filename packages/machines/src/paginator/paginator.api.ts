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
    const pageRange = computed("pageRange");
    const previousPage = computed("previousPage");
    const nextPage = computed("nextPage");

    return {
        page,
        count,
        pageSize,
        totalPages,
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
        },
        ids: {
            root: customIds.root ?? `pagination:${id}`,
            firstTrigger:
                customIds.firstTrigger ?? `pagination:${id}:first-trigger`,
            prevTrigger:
                customIds.prevTrigger ?? `pagination:${id}:prev-trigger`,
            nextTrigger:
                customIds.nextTrigger ?? `pagination:${id}:next-trigger`,
            lastTrigger:
                customIds.lastTrigger ?? `pagination:${id}:last-trigger`,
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
