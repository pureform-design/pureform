import { describe, expect, it, vi } from "vitest";

import { createFlipTracker, playContainerTransform } from "./flip";

const makeEl = (rect: {
    left: number;
    top: number;
    width: number;
    height: number;
}) => {
    const cancel = vi.fn<() => void>();
    const animate = vi.fn<
        (
            keyframes: Keyframe[],
            options?: KeyframeAnimationOptions,
        ) => { cancel: () => void; finished: Promise<void> }
    >(() => ({ cancel, finished: Promise.resolve() }));
    let current = rect;
    return {
        el: {
            getBoundingClientRect: () => current,
            animate,
        } as unknown as HTMLElement,
        setRect: (next: typeof rect) => {
            current = next;
        },
        animate,
        cancel,
    };
};

describe("binding-web flip helpers", () => {
    it("tracks rect before layout change and plays FLIP on commit", () => {
        const { el, setRect, animate } = makeEl({
            left: 0,
            top: 0,
            width: 80,
            height: 600,
        });
        const tracker = createFlipTracker({
            role: "spatialDefault",
            anchor: "top-left",
        });

        tracker.capture(el);
        setRect({ left: 0, top: 0, width: 240, height: 600 });
        const handle = tracker.play(el);

        expect(handle?.delta.isIdentity).toBe(false);
        expect(handle?.delta.sx).toBeCloseTo(80 / 240);
        expect(animate).toHaveBeenCalledTimes(1);
    });

    it("plays container transform with fallback theme spring and counter-scaled content", () => {
        const target = makeEl({ left: 0, top: 0, width: 400, height: 500 });
        const content = makeEl({ left: 0, top: 0, width: 400, height: 500 });

        const handle = playContainerTransform({
            from: { x: 20, y: 16, width: 200, height: 56 },
            target: target.el,
            content: content.el,
            role: "spatialDefault",
        });

        expect(handle.delta.isIdentity).toBe(false);
        expect(target.animate).toHaveBeenCalledTimes(1);
        expect(content.animate).toHaveBeenCalledTimes(1);
    });

    it("retargets mid-flight FLIP from previous resting geometry + active transform after layout change", () => {
        // Simulate real browser behavior where layout changes before `play()` runs while the
        // previous animation's transform is still active: `getBoundingClientRect()` returns the
        // new layout multiplied by the old transform (80 * 0.7 = 56px), whereas the visual width
        // right before the layout change was 200 * 0.7 = 140px.
        let layout = { left: 0, top: 0, width: 80, height: 56 };
        let activeScaleX = 1;
        let cancelled = false;
        const style = { transform: "none", transformOrigin: "" };
        const cancel = vi.fn<() => void>(() => {
            cancelled = true;
            activeScaleX = 1;
            style.transform = "none";
        });
        const animate = vi.fn<() => Animation>(
            () =>
                ({
                    finished: new Promise<void>(() => {}),
                    cancel,
                }) as unknown as Animation,
        );
        const el = {
            style,
            getBoundingClientRect: () => ({
                left: layout.left,
                top: layout.top,
                width: layout.width * activeScaleX,
                height: layout.height,
            }),
            animate,
        } as unknown as HTMLElement;

        const tracker = createFlipTracker({
            role: "spatialDefault",
            anchor: "top-left",
        });

        tracker.capture(el);
        // Expand layout to 200px and start animation
        layout = { left: 0, top: 0, width: 200, height: 56 };
        tracker.play(el);

        // Mid-flight at scaleX = 0.7 (visible width on screen = 200 * 0.7 = 140px)
        activeScaleX = 0.7;
        style.transform = "matrix(0.7, 0, 0, 1, 0, 0)";
        // Layout collapses back to 80px before `play()` runs
        layout = { left: 0, top: 0, width: 80, height: 56 };
        expect(el.getBoundingClientRect().width).toBeCloseTo(56);

        const retarget = tracker.play(el);

        expect(cancelled).toBe(true);
        // Must animate from the pre-collapse visual width (140px) to 80px, not 56px to 80px
        expect(retarget?.delta.sx).toBeCloseTo(140 / 80);
    });

    it("accounts for ancestor scrolling when retargeting an active FLIP animation", () => {
        const scroller = {
            scrollLeft: 0,
            scrollTop: 0,
            parentElement: null,
        };
        let layout = { left: 0, top: 300, width: 80, height: 56 };
        let activeScaleX = 1;
        const style = { transform: "none", transformOrigin: "" };
        const animate = vi.fn<() => Animation>(
            () =>
                ({
                    finished: new Promise<void>(() => {}),
                    cancel: () => {
                        activeScaleX = 1;
                        style.transform = "none";
                    },
                }) as unknown as Animation,
        );
        const el = {
            style,
            parentElement: scroller,
            getBoundingClientRect: () => ({
                left: layout.left - scroller.scrollLeft,
                top: layout.top - scroller.scrollTop,
                width: layout.width * activeScaleX,
                height: layout.height,
            }),
            animate,
        } as unknown as HTMLElement;

        const tracker = createFlipTracker({
            role: "spatialDefault",
            anchor: "top-left",
        });

        tracker.capture(el);
        layout = { left: 0, top: 300, width: 200, height: 56 };
        tracker.play(el);

        // Scroll ancestor by 100px while the width animation is mid-flight
        scroller.scrollTop = 100;
        activeScaleX = 0.7;
        style.transform = "matrix(0.7, 0, 0, 1, 0, 0)";
        layout = { left: 0, top: 300, width: 80, height: 56 };

        const retarget = tracker.play(el);

        expect(retarget?.delta.dy).toBeCloseTo(0);
        expect(retarget?.delta.sx).toBeCloseTo(140 / 80);
    });

    it("does not double-count viewport scroll via document.scrollingElement", () => {
        const style: Record<string, string> = {};
        const mockWindow = { scrollX: 0, scrollY: 0 };
        const htmlEl = {
            scrollLeft: 0,
            scrollTop: 0,
            parentElement: null,
        };
        const bodyEl = {
            scrollLeft: 0,
            scrollTop: 0,
            parentElement: htmlEl,
        };
        const mockDoc = {
            defaultView: mockWindow,
            scrollingElement: htmlEl,
            documentElement: htmlEl,
        };
        let layout = { left: 0, top: 300, width: 80, height: 56 };
        let activeScaleX = 1;
        const animate = vi.fn<() => Animation>(
            () =>
                ({
                    finished: new Promise<void>(() => {}),
                    cancel: () => {
                        activeScaleX = 1;
                        style.transform = "none";
                    },
                }) as unknown as Animation,
        );
        const el = {
            style,
            parentElement: bodyEl,
            ownerDocument: mockDoc,
            getBoundingClientRect: () => ({
                left: layout.left - mockWindow.scrollX,
                top: layout.top - mockWindow.scrollY,
                width: layout.width * activeScaleX,
                height: layout.height,
            }),
            animate,
        } as unknown as HTMLElement;

        const tracker = createFlipTracker({
            role: "spatialDefault",
            anchor: "top-left",
        });

        tracker.capture(el);
        layout = { left: 0, top: 300, width: 200, height: 56 };
        tracker.play(el);

        // Scroll viewport by 100px (reflected on both window.scrollY and document.scrollingElement.scrollTop)
        mockWindow.scrollY = 100;
        htmlEl.scrollTop = 100;
        activeScaleX = 0.7;
        style.transform = "matrix(0.7, 0, 0, 1, 0, 0)";
        layout = { left: 0, top: 300, width: 80, height: 56 };

        const retarget = tracker.play(el);

        expect(retarget?.delta.dy).toBeCloseTo(0);
        expect(retarget?.delta.sx).toBeCloseTo(140 / 80);
    });
});
