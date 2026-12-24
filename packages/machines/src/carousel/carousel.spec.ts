import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as carousel from ".";

describe("carousel machine (pure FSM)", () => {
    it("initializes on page 0 and clamps defaultPage to slideCount", () => {
        const s1 = createService(carousel.machine, {
            props: { id: "c1", slideCount: 5 },
        });
        s1.start();
        const api1 = carousel.createApi(s1);
        expect(api1.page).toBe(0);
        expect(api1.canScrollPrev).toBe(false);
        expect(api1.canScrollNext).toBe(true);
        s1.stop();

        const s2 = createService(carousel.machine, {
            props: { id: "c2", slideCount: 3, defaultPage: 10 },
        });
        s2.start();
        expect(carousel.createApi(s2).page).toBe(2);
        s2.stop();
    });

    it("navigates with scrollTo, scrollNext, and scrollPrev", () => {
        const onPageChange = vi.fn();
        const service = createService(carousel.machine, {
            props: { id: "c", slideCount: 4, onPageChange },
        });
        service.start();

        carousel.createApi(service).scrollNext();
        expect(carousel.createApi(service).page).toBe(1);
        expect(onPageChange).toHaveBeenLastCalledWith({
            page: 1,
            pageSnapPoint: 0,
        });

        carousel.createApi(service).scrollTo(3);
        expect(carousel.createApi(service).page).toBe(3);
        expect(carousel.createApi(service).canScrollNext).toBe(false);

        carousel.createApi(service).scrollPrev();
        expect(carousel.createApi(service).page).toBe(2);
        service.stop();
    });

    it("wraps around when loop is enabled", () => {
        const service = createService(carousel.machine, {
            props: { id: "c", slideCount: 3, loop: true },
        });
        service.start();

        expect(carousel.createApi(service).canScrollPrev).toBe(true);
        carousel.createApi(service).scrollPrev();
        expect(carousel.createApi(service).page).toBe(2);

        carousel.createApi(service).scrollNext();
        expect(carousel.createApi(service).page).toBe(0);
        service.stop();
    });

    it("tracks dragging state and updates page on drag end", () => {
        const onDragStatusChange = vi.fn();
        const onPageChange = vi.fn();
        const service = createService(carousel.machine, {
            props: {
                id: "c",
                slideCount: 5,
                onDragStatusChange,
                onPageChange,
            },
        });
        service.start();
        carousel.createApi(service).setSnapPoints([0, 100, 200, 300, 400]);

        carousel.createApi(service).startDrag();
        expect(carousel.createApi(service).isDragging).toBe(true);
        expect(onDragStatusChange).toHaveBeenCalledWith({
            isDragging: true,
            page: 0,
        });

        carousel.createApi(service).endDrag(2);
        expect(carousel.createApi(service).isDragging).toBe(false);
        expect(carousel.createApi(service).page).toBe(2);
        expect(onPageChange).toHaveBeenCalledWith({
            page: 2,
            pageSnapPoint: 200,
        });
        expect(onDragStatusChange).toHaveBeenLastCalledWith({
            isDragging: false,
            page: 2,
        });
        service.stop();
    });

    it("supports controlled page prop", () => {
        const onPageChange = vi.fn();
        const service = createService(carousel.machine, {
            props: { id: "c", slideCount: 4, page: 1, onPageChange },
        });
        service.start();

        expect(carousel.createApi(service).page).toBe(1);
        carousel.createApi(service).scrollNext();
        expect(carousel.createApi(service).page).toBe(1);
        expect(onPageChange).toHaveBeenCalledWith({
            page: 2,
            pageSnapPoint: 0,
        });
        service.stop();
    });
});
