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

    it("supports slidesPerPage, slidesPerMove, progress helpers, translations, and refresh (S11)", () => {
        const service = createService(carousel.machine, {
            props: {
                id: "c-multi",
                slideCount: 6,
                slidesPerPage: 2,
                slidesPerMove: 2,
                spacing: "16px",
                snapType: "proximity",
                autoSize: false,
                translations: {
                    progressText: (page, total) => `Slide ${page} of ${total}`,
                },
            },
        });
        service.start();

        // maxPage = 6 - 2 = 4, totalPages = 5
        expect(carousel.createApi(service).getProgress()).toBe(0);
        expect(carousel.createApi(service).getProgressText()).toBe(
            "Slide 1 of 5",
        );

        carousel.createApi(service).scrollNext();
        expect(carousel.createApi(service).page).toBe(2);
        expect(carousel.createApi(service).getProgress()).toBe(0.5);

        carousel.createApi(service).scrollNext();
        expect(carousel.createApi(service).page).toBe(4);
        expect(carousel.createApi(service).getProgress()).toBe(1);
        expect(carousel.createApi(service).canScrollNext).toBe(false);

        carousel.createApi(service).scrollPrev();
        expect(carousel.createApi(service).page).toBe(2);

        // refresh clamps page when slideCount shrinks
        service.updateProps({
            id: "c-multi",
            slideCount: 3,
            slidesPerPage: 2,
            slidesPerMove: "auto",
        });
        carousel.createApi(service).refresh();
        expect(carousel.createApi(service).page).toBe(1);
        service.stop();
    });

    it("supports autoplay play/pause/toggle, ticks, reducedMotion, and slidesInView (S12)", () => {
        const onAutoplayStatusChange = vi.fn();
        const service = createService(carousel.machine, {
            props: {
                id: "c-auto",
                slideCount: 3,
                autoplay: { delay: 1500 },
                loop: false,
                onAutoplayStatusChange,
            },
        });
        service.start();

        expect(carousel.createApi(service).isPlaying).toBe(true);
        expect(carousel.createApi(service).autoplayDelay).toBe(1500);
        expect(carousel.createApi(service).isInView(0)).toBe(true);
        expect(carousel.createApi(service).isInView(1)).toBe(false);

        service.send({ type: "AUTOPLAY.TICK" });
        expect(carousel.createApi(service).page).toBe(1);
        service.send({ type: "AUTOPLAY.TICK" });
        expect(carousel.createApi(service).page).toBe(2);
        // Without loop, next tick stops autoplay
        service.send({ type: "AUTOPLAY.TICK" });
        expect(carousel.createApi(service).isPlaying).toBe(false);
        expect(onAutoplayStatusChange).toHaveBeenLastCalledWith({
            isPlaying: false,
        });

        carousel.createApi(service).play();
        expect(carousel.createApi(service).isPlaying).toBe(true);
        expect(onAutoplayStatusChange).toHaveBeenLastCalledWith({
            isPlaying: true,
        });

        carousel.createApi(service).pause();
        expect(carousel.createApi(service).isPlaying).toBe(false);

        carousel.createApi(service).setSlidesInView([1, 2]);
        expect(carousel.createApi(service).slidesInView).toEqual([1, 2]);
        expect(carousel.createApi(service).isInView(1)).toBe(true);
        expect(carousel.createApi(service).isInView(0)).toBe(false);
        service.stop();

        // reducedMotion prevents autoplay from starting
        const reduced = createService(carousel.machine, {
            props: {
                id: "c-reduced",
                slideCount: 3,
                autoplay: true,
                reducedMotion: true,
            },
        });
        reduced.start();
        expect(carousel.createApi(reduced).isPlaying).toBe(false);
        carousel.createApi(reduced).play();
        expect(carousel.createApi(reduced).isPlaying).toBe(false);
        reduced.stop();

        // Live autoplay prop updates toggle isPlaying and emit onAutoplayStatusChange
        const onStatus = vi.fn();
        const live = createService(carousel.machine, {
            props: {
                id: "c-live-auto",
                slideCount: 3,
                autoplay: false,
                onAutoplayStatusChange: onStatus,
            },
        });
        live.start();
        expect(carousel.createApi(live).isPlaying).toBe(false);
        live.updateProps({
            id: "c-live-auto",
            slideCount: 3,
            autoplay: { delay: 1000 },
            onAutoplayStatusChange: onStatus,
        });
        expect(carousel.createApi(live).isPlaying).toBe(true);
        expect(onStatus).toHaveBeenLastCalledWith({ isPlaying: true });

        live.updateProps({
            id: "c-live-auto",
            slideCount: 3,
            autoplay: false,
            onAutoplayStatusChange: onStatus,
        });
        expect(carousel.createApi(live).isPlaying).toBe(false);
        expect(onStatus).toHaveBeenLastCalledWith({ isPlaying: false });
        live.stop();
    });
});
