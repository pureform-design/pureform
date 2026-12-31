import { describe, expect, it, vi } from "vitest";

import { runContainerTransform, runFlip } from "./flip";

const SPATIAL_FAST = {
    type: "spring",
    stiffness: 1400,
    damping: 0.9,
    mass: 1,
} as const;

const mockElement = (rect: {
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
    >(() => ({
        cancel,
        finished: Promise.resolve(),
    }));
    return {
        el: {
            getBoundingClientRect: () => rect,
            animate,
        } as unknown as HTMLElement,
        animate,
        cancel,
    };
};

describe("animate-web flip", () => {
    it("animates strictly GPU-composited transform with spring linear() easing", () => {
        const { el, animate } = mockElement({
            left: 10,
            top: 20,
            width: 200,
            height: 80,
        });

        const handle = runFlip(
            el,
            { x: 10, y: 20, width: 100, height: 40 },
            { spring: SPATIAL_FAST, anchor: "top-left" },
        );

        expect(handle.delta).toEqual({
            dx: 0,
            dy: 0,
            sx: 0.5,
            sy: 0.5,
            isIdentity: false,
        });
        expect(animate).toHaveBeenCalledTimes(1);
        const [frames, timing] = animate.mock.calls[0] as unknown as [
            Keyframe[],
            KeyframeAnimationOptions,
        ];
        expect(frames[0]?.transform).toBe(
            "translate3d(0px, 0px, 0) scale(0.5, 0.5)",
        );
        expect(frames[1]?.transform).toBe(
            "translate3d(0px, 0px, 0) scale(1, 1)",
        );
        expect(String(timing.easing)).toMatch(/^linear\(/);
        expect(Number(timing.duration)).toBeGreaterThan(0);
    });

    it("cancels an in-flight FLIP and degrades to opacity-only under reduced motion", () => {
        const { el, animate, cancel } = mockElement({
            left: 100,
            top: 0,
            width: 200,
            height: 100,
        });

        runFlip(
            el,
            { x: 0, y: 0, width: 100, height: 100 },
            { spring: SPATIAL_FAST },
        );
        runFlip(
            el,
            { x: 50, y: 0, width: 150, height: 100 },
            { spring: SPATIAL_FAST, reducedMotion: true, fade: true },
        );

        expect(cancel).toHaveBeenCalledTimes(1);
        const [frames] = animate.mock.calls[1] as unknown as [Keyframe[]];
        expect(frames[0]).toEqual({ opacity: 0, willChange: "opacity" });
        expect(frames[1]).toEqual({ opacity: 1, willChange: "opacity" });
    });

    it("counter-scales inner content in runContainerTransform", () => {
        const target = mockElement({
            left: 0,
            top: 0,
            width: 200,
            height: 100,
        });
        const content = mockElement({
            left: 0,
            top: 0,
            width: 200,
            height: 100,
        });

        runContainerTransform({
            from: { x: 0, y: 0, width: 100, height: 50 },
            target: target.el,
            content: content.el,
            spring: SPATIAL_FAST,
            anchor: "top-left",
        });

        expect(target.animate).toHaveBeenCalledTimes(1);
        expect(content.animate).toHaveBeenCalledTimes(1);
        const [innerFrames] = content.animate.mock.calls[0] as unknown as [
            Keyframe[],
        ];
        expect(innerFrames[0]?.transform).toBe("scale(2, 2)");
        expect(innerFrames[1]?.transform).toBe("scale(1, 1)");
    });

    it("honors prefers-reduced-motion media query when reducedMotion is omitted", () => {
        const mock = mockElement({ left: 0, top: 0, width: 200, height: 100 });
        Object.defineProperty(mock.el, "ownerDocument", {
            value: {
                defaultView: {
                    matchMedia: (query: string) => ({
                        matches: query === "(prefers-reduced-motion: reduce)",
                    }),
                },
            },
        });

        const handle = runFlip(
            mock.el,
            { x: 0, y: 0, width: 50, height: 50 },
            { spring: SPATIAL_FAST, fade: true },
        );

        expect(handle.delta.isIdentity).toBe(true);
        const [frames] = mock.animate.mock.calls[0] as unknown as [Keyframe[]];
        expect(frames[0]).not.toHaveProperty("transform");
        expect(frames[0]?.opacity).toBe(0);
    });
});
