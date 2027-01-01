import { createService } from "@pureform/fsm-core";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as scrollArea from ".";

afterEach(() => {
    vi.useRealTimers();
});

describe("scroll-area machine", () => {
    it("tracks overflow, edge flags, thumb metrics, scrolling timer, and scrollTo/scrollToEdge", () => {
        vi.useFakeTimers();
        const onScroll = vi.fn();
        const service = createService(scrollArea.machine, {
            props: {
                id: "sa-1",
                scrollHideDelay: 300,
                onScroll,
            },
        });
        service.start();

        service.send({
            type: "METRICS.UPDATE",
            metrics: {
                scrollHeight: 1000,
                clientHeight: 250,
                scrollWidth: 600,
                clientWidth: 300,
                scrollTop: 0,
                scrollLeft: 0,
            },
        });

        let api = scrollArea.createApi(service);
        expect(api.hasOverflowY).toBe(true);
        expect(api.hasOverflowX).toBe(true);
        expect(api.isAtTop).toBe(true);
        expect(api.isAtBottom).toBe(false);
        expect(api.isAtLeft).toBe(true);
        expect(api.isAtRight).toBe(false);
        expect(api.thumbHeightPercent).toBe(25);
        expect(api.thumbWidthPercent).toBe(50);
        expect(api.scrolling).toBe(false);

        api.scrollTo({ top: 375, left: 150 });
        api = scrollArea.createApi(service);
        expect(api.scrolling).toBe(true);
        expect(api.metrics.scrollTop).toBe(375);
        expect(api.metrics.scrollLeft).toBe(150);
        expect(api.isAtTop).toBe(false);
        expect(api.isAtBottom).toBe(false);
        expect(api.thumbOffsetYPercent).toBe(37.5);
        expect(api.thumbOffsetXPercent).toBe(25);
        expect(onScroll).toHaveBeenCalledTimes(1);

        // After scrollHideDelay, returns to idle
        vi.advanceTimersByTime(300);
        expect(scrollArea.createApi(service).scrolling).toBe(false);

        // scrollToEdge
        api.scrollToEdge({ edge: "bottom" });
        api = scrollArea.createApi(service);
        expect(api.isAtBottom).toBe(true);
        expect(api.metrics.scrollTop).toBe(750);

        api.scrollToEdge({ edge: "right" });
        api = scrollArea.createApi(service);
        expect(api.isAtRight).toBe(true);
        expect(api.metrics.scrollLeft).toBe(300);

        service.stop();
    });

    it("supports thumb pointer dragging and hover scrollbar visibility", () => {
        const service = createService(scrollArea.machine, {
            props: { id: "sa-2" },
        });
        service.start();

        service.send({
            type: "METRICS.UPDATE",
            metrics: {
                scrollHeight: 500,
                clientHeight: 100,
                scrollWidth: 100,
                clientWidth: 100,
            },
        });

        expect(
            scrollArea
                .createApi(service)
                .getScrollbarState({ orientation: "vertical" }).visible,
        ).toBe(false);

        service.send({ type: "POINTER_ENTER" });
        expect(
            scrollArea
                .createApi(service)
                .getScrollbarState({ orientation: "vertical" }).visible,
        ).toBe(true);
        expect(
            scrollArea
                .createApi(service)
                .getScrollbarState({ orientation: "horizontal" }).visible,
        ).toBe(false);

        service.send({ type: "THUMB.POINTER_DOWN", orientation: "vertical" });
        expect(scrollArea.createApi(service).dragging).toBe(true);

        service.send({
            type: "THUMB.POINTER_MOVE",
            orientation: "vertical",
            deltaRatio: 0.5,
        });
        expect(scrollArea.createApi(service).metrics.scrollTop).toBe(200);

        service.send({ type: "THUMB.POINTER_UP" });
        expect(scrollArea.createApi(service).dragging).toBe(false);

        service.stop();
    });

    it("resets scrollHideDelay timer on consecutive programmatic scrollTo and scrollToEdge calls", () => {
        vi.useFakeTimers();
        const service = createService(scrollArea.machine, {
            props: { id: "sa-reenter", scrollHideDelay: 300 },
        });
        service.start();

        service.send({
            type: "METRICS.UPDATE",
            metrics: {
                scrollHeight: 1000,
                clientHeight: 250,
                scrollWidth: 300,
                clientWidth: 300,
            },
        });

        scrollArea.createApi(service).scrollTo({ top: 100 });
        expect(scrollArea.createApi(service).scrolling).toBe(true);

        vi.advanceTimersByTime(200);
        scrollArea.createApi(service).scrollTo({ top: 200 });
        vi.advanceTimersByTime(200);
        // Timer was reset at t=200, so still scrolling at t=400
        expect(scrollArea.createApi(service).scrolling).toBe(true);

        scrollArea.createApi(service).scrollToEdge({ edge: "bottom" });
        vi.advanceTimersByTime(250);
        expect(scrollArea.createApi(service).scrolling).toBe(true);

        vi.advanceTimersByTime(50);
        expect(scrollArea.createApi(service).scrolling).toBe(false);

        service.stop();
    });

    it("maps physical left/right edge flags and scrollToEdge in RTL", () => {
        const service = createService(scrollArea.machine, {
            props: { id: "sa-rtl-edges", dir: "rtl" },
        });
        service.start();

        service.send({
            type: "METRICS.UPDATE",
            metrics: {
                scrollHeight: 100,
                clientHeight: 100,
                scrollWidth: 400,
                clientWidth: 200,
                scrollTop: 0,
                scrollLeft: 0,
            },
        });

        // At start (scrollLeft = 0) in RTL, viewport is at the physical right edge
        let api = scrollArea.createApi(service);
        expect(api.isAtRight).toBe(true);
        expect(api.isAtLeft).toBe(false);

        api.scrollToEdge({ edge: "left" });
        api = scrollArea.createApi(service);
        expect(api.metrics.scrollLeft).toBe(200);
        expect(api.isAtLeft).toBe(true);
        expect(api.isAtRight).toBe(false);

        api.scrollToEdge({ edge: "right" });
        api = scrollArea.createApi(service);
        expect(api.metrics.scrollLeft).toBe(0);
        expect(api.isAtRight).toBe(true);
        expect(api.isAtLeft).toBe(false);

        service.stop();
    });
});
