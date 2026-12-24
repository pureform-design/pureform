import { createMachine } from "@pureform/fsm-core";

import type {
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
            siblingCount: props.siblingCount ?? 1,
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
