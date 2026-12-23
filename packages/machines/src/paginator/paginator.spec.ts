import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as paginator from ".";
import { anatomy } from "./paginator.anatomy";

describe("paginator machine", () => {
    it("has the preset's parts", () => {
        expect(anatomy.keys()).toEqual(
            expect.arrayContaining([
                "root",
                "pageSize",
                "pageSizeLabel",
                "pageSizeSelect",
                "rangeLabel",
                "actions",
                "firstTrigger",
                "prevTrigger",
                "nextTrigger",
                "lastTrigger",
            ]),
        );
    });

    it("provides default translations and page navigation boundaries", () => {
        const service = createService(paginator.machine, {
            props: {
                id: "p",
                count: 25,
                defaultPageSize: 10,
            },
        });
        service.start();
        const api0 = paginator.createApi(service);
        expect(api0.translations.rootLabel).toBe("Pagination");
        expect(api0.translations.firstTriggerLabel).toBe("First page");
        expect(api0.translations.nextTriggerLabel).toBe("Next page");
        expect(api0.isFirstPage).toBe(true);
        expect(api0.isLastPage).toBe(false);
        expect(api0.totalPages).toBe(3);

        api0.goToLastPage();
        const apiLast = paginator.createApi(service);
        expect(apiLast.page).toBe(3);
        expect(apiLast.isFirstPage).toBe(false);
        expect(apiLast.isLastPage).toBe(true);
        expect(apiLast.pageRange).toEqual({ start: 20, end: 25 });
        service.stop();
    });

    it("keeps the first item of the page shown when the page size changes", () => {
        const onPageChange = vi.fn();
        const onPageSizeChange = vi.fn();
        const service = createService(paginator.machine, {
            props: {
                id: "p",
                count: 100,
                defaultPageSize: 10,
                defaultPage: 4,
                onPageChange,
                onPageSizeChange,
            },
        });
        service.start();
        paginator.createApi(service).setPageSize(25);
        // Items 31–40 were shown; item 31 is on page 2 of 25.
        const api = paginator.createApi(service);
        expect(api.page).toBe(2);
        expect(api.pageSize).toBe(25);
        expect(onPageSizeChange).toHaveBeenCalledWith({ pageSize: 25 });
        expect(onPageChange).toHaveBeenCalledWith({ page: 2, pageSize: 25 });
        service.stop();
    });

    it("emits the new pageSize in onPageChange when pageSize is controlled", () => {
        const onPageChange = vi.fn();
        const onPageSizeChange = vi.fn();
        const service = createService(paginator.machine, {
            props: {
                id: "p-ctrl",
                count: 100,
                pageSize: 10,
                page: 4,
                onPageChange,
                onPageSizeChange,
            },
        });
        service.start();
        paginator.createApi(service).setPageSize(25);
        expect(onPageSizeChange).toHaveBeenCalledWith({ pageSize: 25 });
        expect(onPageChange).toHaveBeenCalledWith({ page: 2, pageSize: 25 });
        service.stop();
    });

    it("has no pages for no items", () => {
        const service = createService(paginator.machine, {
            props: { id: "p", count: 0 },
        });
        service.start();
        const api = paginator.createApi(service);
        expect(api.totalPages).toBe(0);
        expect(api.isFirstPage).toBe(true);
        expect(api.isLastPage).toBe(true);
        service.stop();
    });

    it("pageAfterSize", () => {
        expect(paginator.pageAfterSize(1, 10, 50)).toBe(1);
        expect(paginator.pageAfterSize(6, 10, 5)).toBe(11);
        expect(paginator.pageAfterSize(3, 10, 10)).toBe(3);
    });
});
