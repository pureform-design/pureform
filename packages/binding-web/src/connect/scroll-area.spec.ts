import { createService } from "@pureform/fsm-core";
import * as scrollArea from "@pureform/machines/scroll-area";
import { describe, expect, it, vi } from "vitest";

import { connectScrollAreaWeb } from "./scroll-area";

describe("connectScrollAreaWeb", () => {
    it("tracks viewport scroll/overflow and disconnects ResizeObserver on unmount", () => {
        const disconnect = vi.fn();
        const observe = vi.fn();
        const OriginalRO = globalThis.ResizeObserver;
        globalThis.ResizeObserver = class MockRO {
            observe = observe;
            unobserve = vi.fn();
            disconnect = disconnect;
        } as unknown as typeof ResizeObserver;

        try {
            const svc = createService(scrollArea.machine, {
                props: { id: "sa" },
            });
            svc.start();

            const vp = document.createElement("div");
            Object.defineProperties(vp, {
                scrollHeight: { value: 400, configurable: true },
                clientHeight: { value: 100, configurable: true },
                scrollWidth: { value: 100, configurable: true },
                clientWidth: { value: 100, configurable: true },
                scrollTop: { value: 0, writable: true, configurable: true },
                scrollLeft: { value: 0, writable: true, configurable: true },
            });

            const api = connectScrollAreaWeb(svc);
            const ref = api.getViewportProps().ref as (
                el: HTMLElement | null,
            ) => void;
            ref(vp);
            expect(observe).toHaveBeenCalledWith(vp);

            let updated = connectScrollAreaWeb(svc);
            expect(updated.hasOverflowY).toBe(true);
            expect(updated.hasOverflowX).toBe(false);
            expect(
                updated.getScrollbarProps({ orientation: "vertical" }).hidden,
            ).toBe(false);
            expect(
                updated.getScrollbarProps({ orientation: "horizontal" }).hidden,
            ).toBe(true);

            vp.scrollTop = 300;
            vp.dispatchEvent(new Event("scroll"));
            updated = connectScrollAreaWeb(svc);
            expect(updated.isAtBottom).toBe(true);
            expect(updated.scrolling).toBe(true);

            ref(null);
            expect(disconnect).toHaveBeenCalled();

            svc.stop();
        } finally {
            globalThis.ResizeObserver = OriginalRO;
        }
    });

    it("maps RTL horizontal scroll coordinates, filters drag pointerId, and ends drag on viewport detach", () => {
        const OriginalRO = globalThis.ResizeObserver;
        globalThis.ResizeObserver = class MockRO {
            observe = vi.fn();
            unobserve = vi.fn();
            disconnect = vi.fn();
        } as unknown as typeof ResizeObserver;

        try {
            const svc = createService(scrollArea.machine, {
                props: { id: "sa-rtl", dir: "rtl" },
            });
            svc.start();

            const vp = document.createElement("div");
            let rawScrollLeft = 0;
            const scrollToSpy = vi.fn((opts?: ScrollToOptions) => {
                if (opts?.left !== undefined) rawScrollLeft = opts.left;
            });
            vp.scrollTo = scrollToSpy as unknown as typeof vp.scrollTo;
            Object.defineProperties(vp, {
                scrollHeight: { value: 100, configurable: true },
                clientHeight: { value: 100, configurable: true },
                scrollWidth: { value: 400, configurable: true },
                clientWidth: { value: 200, configurable: true },
                scrollTop: { value: 0, writable: true, configurable: true },
                scrollLeft: {
                    get: () => rawScrollLeft,
                    set: (v: number) => {
                        rawScrollLeft = v;
                    },
                    configurable: true,
                },
            });

            let api = connectScrollAreaWeb(svc);
            const ref = api.getViewportProps().ref as (
                el: HTMLElement | null,
            ) => void;
            ref(vp);

            // scrollTo({ left: 100 }) maps to negative native scrollLeft (-100) in RTL
            api.scrollTo({ left: 100 });
            expect(scrollToSpy).toHaveBeenLastCalledWith(
                expect.objectContaining({ left: -100 }),
            );
            api = connectScrollAreaWeb(svc);
            const thumbStyle = api.getThumbProps({ orientation: "horizontal" })
                .style as Record<string, string>;
            expect(thumbStyle.right).toBe("25%");
            expect(thumbStyle.left).toBeUndefined();

            // RTL physical edges: right is native 0, left is native -maxScrollX (-200)
            api.scrollToEdge({ edge: "right" });
            expect(scrollToSpy).toHaveBeenLastCalledWith(
                expect.objectContaining({ left: 0 }),
            );
            api = connectScrollAreaWeb(svc);
            expect(api.isAtRight).toBe(true);
            expect(api.isAtLeft).toBe(false);

            api.scrollToEdge({ edge: "left" });
            expect(scrollToSpy).toHaveBeenLastCalledWith(
                expect.objectContaining({ left: -200 }),
            );
            api = connectScrollAreaWeb(svc);
            expect(api.isAtLeft).toBe(true);
            expect(api.isAtRight).toBe(false);

            // Smooth scroll defers metric updates to observed viewport scroll events
            const smoothSpy = vi.fn();
            vp.scrollTo = smoothSpy;
            api.scrollToEdge({ edge: "right", behavior: "smooth" });
            expect(smoothSpy).toHaveBeenLastCalledWith({
                left: 0,
                behavior: "smooth",
            });
            api = connectScrollAreaWeb(svc);
            expect(api.isAtLeft).toBe(true);
            expect(api.isAtRight).toBe(false);

            // Thumb drag restricts to initiating pointerId, handles blur, and ends on viewport detach
            const thumbEl = document.createElement("div");
            const trackEl = document.createElement("div");
            trackEl.appendChild(thumbEl);
            trackEl.getBoundingClientRect = () =>
                ({ width: 200, height: 10 }) as DOMRect;
            thumbEl.getBoundingClientRect = () =>
                ({ width: 100, height: 10 }) as DOMRect;

            const startDrag = (pointerId: number) => {
                const onPointerDown = connectScrollAreaWeb(svc).getThumbProps({
                    orientation: "horizontal",
                }).onPointerDown as (e: PointerEvent) => void;
                onPointerDown({
                    button: 0,
                    pointerId,
                    clientX: 100,
                    clientY: 0,
                    currentTarget: thumbEl,
                    preventDefault: vi.fn(),
                } as unknown as PointerEvent);
            };

            startDrag(7);
            expect(connectScrollAreaWeb(svc).dragging).toBe(true);

            // Foreign pointerId on document is ignored
            const foreignUp = new MouseEvent("pointerup");
            Object.defineProperty(foreignUp, "pointerId", { value: 99 });
            document.dispatchEvent(foreignUp);
            expect(connectScrollAreaWeb(svc).dragging).toBe(true);

            // Matching pointerId on document ends drag
            const matchingUp = new MouseEvent("pointerup");
            Object.defineProperty(matchingUp, "pointerId", { value: 7 });
            document.dispatchEvent(matchingUp);
            expect(connectScrollAreaWeb(svc).dragging).toBe(false);

            // Window blur recovers a lost pointer release so a subsequent press works
            startDrag(8);
            expect(connectScrollAreaWeb(svc).dragging).toBe(true);
            window.dispatchEvent(new Event("blur"));
            expect(connectScrollAreaWeb(svc).dragging).toBe(false);

            // Viewport detach ends drag in the machine
            startDrag(9);
            expect(connectScrollAreaWeb(svc).dragging).toBe(true);
            ref(null);
            expect(connectScrollAreaWeb(svc).dragging).toBe(false);

            svc.stop();
        } finally {
            globalThis.ResizeObserver = OriginalRO;
        }
    });
});
