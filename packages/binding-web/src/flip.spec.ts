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
});
