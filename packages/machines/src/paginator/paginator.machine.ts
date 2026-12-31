import { createMachine } from "@pureform/fsm-core";

import type {
    PageItem,
    PaginatorMachine,
    PaginatorSchema,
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

const range = (start: number, end: number): number[] => {
    if (end < start) return [];
    const length = end - start + 1;
    return Array.from({ length }, (_, index) => start + index);
};

export const computePages = (
    page: number,
    totalPages: number,
    siblingCount: number,
    boundaryCount: number,
): PageItem[] => {
    if (totalPages <= 0) return [];
    const siblings = Math.max(0, Math.floor(siblingCount));
    const boundaries = Math.max(0, Math.floor(boundaryCount));
    const clampedPage = Math.min(Math.max(1, Math.floor(page)), totalPages);

    if (totalPages <= boundaries * 2 + siblings * 2 + 3) {
        return range(1, totalPages).map((value) => ({ type: "page", value }));
    }

    const startPages = range(1, Math.min(boundaries, totalPages));
    const endPages = range(
        Math.max(totalPages - boundaries + 1, boundaries + 1),
        totalPages,
    );

    const siblingsStart = Math.max(
        Math.min(
            clampedPage - siblings,
            totalPages - boundaries - siblings * 2 - 1,
        ),
        boundaries + 2,
    );
    const siblingsEnd = Math.min(
        Math.max(clampedPage + siblings, boundaries + siblings * 2 + 2),
        endPages.length > 0 ? endPages[0]! - 2 : totalPages - 1,
    );

    const items: PageItem[] = [];
    for (const value of startPages) {
        items.push({ type: "page", value });
    }

    if (siblingsStart > boundaries + 2) {
        items.push({ type: "ellipsis" });
    } else if (boundaries + 1 < totalPages - boundaries) {
        items.push({ type: "page", value: boundaries + 1 });
    }

    for (const value of range(siblingsStart, siblingsEnd)) {
        items.push({ type: "page", value });
    }

    if (siblingsEnd < totalPages - boundaries - 1) {
        items.push({ type: "ellipsis" });
    } else if (totalPages - boundaries > boundaries) {
        items.push({ type: "page", value: totalPages - boundaries });
    }

    for (const value of endPages) {
        items.push({ type: "page", value });
    }

    return items;
};

/** The page that keeps the first item of the current page on screen at a new page size. */
export const pageAfterSize = (
    page: number,
    pageSize: number,
    size: number,
): number => Math.floor(((page - 1) * pageSize) / Math.max(size, 1)) + 1;

const computeTotalPages = (count: number, pageSize: number): number =>
    Math.ceil(Math.max(0, count) / Math.max(1, pageSize));

const clampPage = (page: number, count: number, pageSize: number): number => {
    const total = computeTotalPages(count, pageSize);
    if (total <= 0) return 1;
    return Math.min(Math.max(1, Math.floor(page)), total);
};

export const machine: PaginatorMachine = createMachine<PaginatorSchema>({
    id: "paginator",
    props({ props }) {
        const translations = props.translations;
        return {
            id: props.id ?? "paginator",
            dir: props.dir ?? "ltr",
            ids: props.ids ?? {},
            count: Math.max(0, props.count ?? 0),
            page: props.page,
            defaultPage: Math.max(1, props.defaultPage ?? 1),
            pageSize: props.pageSize,
            defaultPageSize: Math.max(1, props.defaultPageSize ?? 10),
            siblingCount: Math.max(0, Math.floor(props.siblingCount ?? 1)),
            boundaryCount: Math.max(0, Math.floor(props.boundaryCount ?? 1)),
            type: props.type ?? "button",
            getPageUrl: props.getPageUrl,
            onPageChange: props.onPageChange,
            onPageSizeChange: props.onPageSizeChange,
            translations: {
                rootLabel:
                    translations?.rootLabel ?? DEFAULT_TRANSLATIONS.rootLabel,
                firstTriggerLabel:
                    translations?.firstTriggerLabel ??
                    DEFAULT_TRANSLATIONS.firstTriggerLabel,
                prevTriggerLabel:
                    translations?.prevTriggerLabel ??
                    DEFAULT_TRANSLATIONS.prevTriggerLabel,
                nextTriggerLabel:
                    translations?.nextTriggerLabel ??
                    DEFAULT_TRANSLATIONS.nextTriggerLabel,
                lastTriggerLabel:
                    translations?.lastTriggerLabel ??
                    DEFAULT_TRANSLATIONS.lastTriggerLabel,
                itemLabel:
                    translations?.itemLabel ?? DEFAULT_TRANSLATIONS.itemLabel,
            },
        };
    },

    initialState() {
        return "idle";
    },

    context({ bindable, prop }) {
        const pendingPageSize = bindable<number | undefined>(() => ({
            defaultValue: undefined,
        }));
        const pageSize = bindable<number>(() => ({
            defaultValue: prop("defaultPageSize"),
            value: prop("pageSize"),
            onChange(nextSize) {
                prop("onPageSizeChange")?.({ pageSize: nextSize });
            },
        }));
        const page = bindable<number>(() => ({
            defaultValue: prop("defaultPage"),
            value: prop("page"),
            onChange(nextPage) {
                prop("onPageChange")?.({
                    page: nextPage,
                    pageSize: pendingPageSize.get() ?? pageSize.get(),
                });
            },
        }));
        return { pageSize, page, pendingPageSize };
    },

    computed: {
        totalPages({ context, prop }) {
            return computeTotalPages(prop("count"), context.get("pageSize"));
        },
        pageRange({ context, prop }) {
            const count = prop("count");
            const page = context.get("page");
            const pageSize = context.get("pageSize");
            const start = (page - 1) * pageSize;
            const end = Math.min(start + pageSize, count);
            return { start, end };
        },
        previousPage({ context }) {
            const page = context.get("page");
            return page <= 1 ? null : page - 1;
        },
        nextPage({ context, computed }) {
            const page = context.get("page");
            const total = computed("totalPages");
            return page >= total ? null : page + 1;
        },
        pages({ context, computed, prop }) {
            return computePages(
                context.get("page"),
                computed("totalPages"),
                prop("siblingCount"),
                prop("boundaryCount"),
            );
        },
    },

    watch({ track, prop, context, action }) {
        track(
            () => [prop("count"), context.get("pageSize")],
            () => {
                action(["clampPageToCount"]);
            },
        );
    },

    states: {
        idle: {
            on: {
                SET_PAGE: { actions: ["setPage"] },
                SET_PAGE_SIZE: { actions: ["setPageSize"] },
                FIRST_PAGE: { actions: ["goToFirstPage"] },
                LAST_PAGE: { actions: ["goToLastPage"] },
                PREVIOUS_PAGE: { actions: ["goToPrevPage"] },
                NEXT_PAGE: { actions: ["goToNextPage"] },
            },
        },
    },

    implementations: {
        actions: {
            setPage({ context, event, prop }) {
                if (event.type !== "SET_PAGE") return;
                const next = clampPage(
                    event.page,
                    prop("count"),
                    context.get("pageSize"),
                );
                context.set("page", next);
            },
            setPageSize({ context, event, prop }) {
                if (event.type !== "SET_PAGE_SIZE") return;
                const size = Math.max(1, Math.floor(event.size));
                const currentSize = context.get("pageSize");
                const displayedPage = clampPage(
                    context.get("page"),
                    prop("count"),
                    currentSize,
                );
                const nextPage = clampPage(
                    pageAfterSize(displayedPage, currentSize, size),
                    prop("count"),
                    size,
                );
                context.set("pendingPageSize", size);
                try {
                    context.set("pageSize", size);
                    context.set("page", nextPage);
                } finally {
                    context.set("pendingPageSize", undefined);
                }
            },
            goToFirstPage({ context }) {
                context.set("page", 1);
            },
            goToLastPage({ context, computed }) {
                const total = computed("totalPages");
                context.set("page", Math.max(1, total));
            },
            goToPrevPage({ context, computed, prop }) {
                const prev = computed("previousPage");
                if (prev !== null) {
                    context.set(
                        "page",
                        clampPage(prev, prop("count"), context.get("pageSize")),
                    );
                }
            },
            goToNextPage({ context, computed }) {
                const next = computed("nextPage");
                if (next !== null) context.set("page", next);
            },
            clampPageToCount({ context, prop }) {
                if (context.get("pendingPageSize") !== undefined) return;
                const clamped = clampPage(
                    context.get("page"),
                    prop("count"),
                    context.get("pageSize"),
                );
                if (clamped !== context.get("page")) {
                    context.set("page", clamped);
                }
            },
        },
    },
});
