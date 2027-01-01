import type { Machine, Service } from "@pureform/fsm-core";

export type Direction = "ltr" | "rtl";

export type PaginatorType = "button" | "link";

export type PageItem =
    | { readonly type: "page"; readonly value: number }
    | { readonly type: "ellipsis" };

export interface ItemProps {
    readonly type: "page";
    readonly value: number;
}

export interface EllipsisProps {
    readonly index: number;
}

export interface PageUrlDetails {
    readonly page: number;
    readonly pageSize: number;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly firstTrigger?: string | undefined;
    readonly prevTrigger?: string | undefined;
    readonly nextTrigger?: string | undefined;
    readonly lastTrigger?: string | undefined;
    readonly item?: ((page: number) => string) | undefined;
    readonly ellipsis?: ((index: number) => string) | undefined;
}

export interface IntlTranslations {
    readonly rootLabel?: string | undefined;
    readonly firstTriggerLabel?: string | undefined;
    readonly prevTriggerLabel?: string | undefined;
    readonly nextTriggerLabel?: string | undefined;
    readonly lastTriggerLabel?: string | undefined;
    readonly itemLabel?:
        | ((details: {
              readonly page: number;
              readonly totalPages: number;
          }) => string)
        | undefined;
}

export interface ResolvedIntlTranslations {
    readonly rootLabel: string;
    readonly firstTriggerLabel: string;
    readonly prevTriggerLabel: string;
    readonly nextTriggerLabel: string;
    readonly lastTriggerLabel: string;
    readonly itemLabel: (details: {
        readonly page: number;
        readonly totalPages: number;
    }) => string;
}

export interface PageChangeDetails {
    readonly page: number;
    readonly pageSize: number;
}

export interface PageSizeChangeDetails {
    readonly pageSize: number;
}

export type PaginatorProps = {
    readonly id: string;
    readonly dir?: Direction | undefined;
    readonly ids?: ElementIds | undefined;
    readonly count: number;
    readonly page?: number | undefined;
    readonly defaultPage?: number | undefined;
    readonly pageSize?: number | undefined;
    readonly defaultPageSize?: number | undefined;
    readonly siblingCount?: number | undefined;
    readonly boundaryCount?: number | undefined;
    readonly type?: PaginatorType | undefined;
    readonly getPageUrl?: ((details: PageUrlDetails) => string) | undefined;
    readonly onPageChange?: ((details: PageChangeDetails) => void) | undefined;
    readonly onPageSizeChange?:
        | ((details: PageSizeChangeDetails) => void)
        | undefined;
    readonly translations?: IntlTranslations | undefined;
};

export type ResolvedPaginatorProps = {
    readonly id: string;
    readonly dir: Direction;
    readonly ids: ElementIds;
    readonly count: number;
    readonly page: number | undefined;
    readonly defaultPage: number;
    readonly pageSize: number | undefined;
    readonly defaultPageSize: number;
    readonly siblingCount: number;
    readonly boundaryCount: number;
    readonly type: PaginatorType;
    readonly getPageUrl: ((details: PageUrlDetails) => string) | undefined;
    readonly onPageChange: ((details: PageChangeDetails) => void) | undefined;
    readonly onPageSizeChange:
        | ((details: PageSizeChangeDetails) => void)
        | undefined;
    readonly translations: IntlTranslations | undefined;
};

export type PaginatorContext = {
    page: number;
    pageSize: number;
    pendingPageSize: number | undefined;
};

export type PaginatorComputed = {
    totalPages: number;
    pageRange: { readonly start: number; readonly end: number };
    previousPage: number | null;
    nextPage: number | null;
    pages: readonly PageItem[];
};

export type PaginatorEvent =
    | { readonly type: "SET_PAGE"; readonly page: number }
    | { readonly type: "SET_PAGE_SIZE"; readonly size: number }
    | { readonly type: "FIRST_PAGE" }
    | { readonly type: "LAST_PAGE" }
    | { readonly type: "PREVIOUS_PAGE" }
    | { readonly type: "NEXT_PAGE" };

export type PaginatorState = "idle";

export type PaginatorAction =
    | "setPage"
    | "setPageSize"
    | "goToFirstPage"
    | "goToLastPage"
    | "goToPrevPage"
    | "goToNextPage"
    | "clampPageToCount";

export type PaginatorSchema = {
    props: ResolvedPaginatorProps;
    context: PaginatorContext;
    computed: PaginatorComputed;
    state: PaginatorState;
    event: PaginatorEvent;
    action: PaginatorAction;
    guard: never;
    effect: never;
};

export type PaginatorMachine = Machine<PaginatorSchema>;
export type PaginatorService = Service<PaginatorSchema>;

export interface PaginatorApi {
    readonly page: number;
    readonly count: number;
    readonly pageSize: number;
    readonly totalPages: number;
    readonly pages: readonly PageItem[];
    readonly type: PaginatorType;
    readonly getPageUrl: ((details: PageUrlDetails) => string) | undefined;
    readonly pageRange: { readonly start: number; readonly end: number };
    readonly previousPage: number | null;
    readonly nextPage: number | null;
    readonly isFirstPage: boolean;
    readonly isLastPage: boolean;
    readonly dir: Direction;
    readonly translations: ResolvedIntlTranslations;
    readonly ids: {
        readonly root: string;
        readonly firstTrigger: string;
        readonly prevTrigger: string;
        readonly nextTrigger: string;
        readonly lastTrigger: string;
        readonly item: (page: number) => string;
        readonly ellipsis: (index: number) => string;
    };
    setPage(page: number): void;
    setPageSize(size: number): void;
    goToFirstPage(): void;
    goToLastPage(): void;
    goToPrevPage(): void;
    goToNextPage(): void;
    slice<V>(data: readonly V[]): V[];
}
