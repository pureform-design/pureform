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
});
