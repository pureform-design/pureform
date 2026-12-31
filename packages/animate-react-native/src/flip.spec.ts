import { describe, expect, it } from "vitest";

import { flipDriverConfig, measureRect } from "./flip";

const SPATIAL_FAST = {
    type: "spring",
    stiffness: 1400,
    damping: 0.9,
    mass: 1,
} as const;

describe("animate-react-native flip", () => {
    it("produces native-driver transforms in exact parity with animate-web", async () => {
        const from = { x: 10, y: 20, width: 100, height: 40 };
        const to = { x: 10, y: 20, width: 200, height: 80 };

        const plan = flipDriverConfig(from, to, { spring: SPATIAL_FAST });
        const webDelta = (await import("@pureform/animate-web")).computeFlip(
            from,
            to,
        );

        expect(plan.delta).toEqual(webDelta);
        expect(plan.initialTransform).toEqual([
            { translateX: -50 },
            { translateY: -20 },
            { scaleX: 0.5 },
            { scaleY: 0.5 },
        ]);
        expect(plan.targetTransform).toEqual([
            { translateX: 0 },
            { translateY: 0 },
            { scaleX: 1 },
            { scaleY: 1 },
        ]);
        expect(plan.counter).toEqual({ sx: 2, sy: 2 });
        expect(plan.spring.useNativeDriver).toBe(true);
        expect(plan.duration).toBeGreaterThan(0);
    });

    it("collapses to identity and 0ms duration under reduced motion", () => {
        const plan = flipDriverConfig(
            { x: 0, y: 0, width: 80, height: 40 },
            { x: 100, y: 100, width: 320, height: 400 },
            { spring: SPATIAL_FAST, reducedMotion: true },
        );

        expect(plan.delta.isIdentity).toBe(true);
        expect(plan.duration).toBe(0);
        expect(plan.initialTransform).toEqual(plan.targetTransform);
    });

    it("measures a view rect via measureInWindow and handles null/zero sizes", async () => {
        expect(await measureRect(null)).toBeNull();
        expect(
            await measureRect({
                measureInWindow(cb) {
                    cb(0, 0, 0, 0);
                },
            }),
        ).toBeNull();
        expect(
            await measureRect({
                measureInWindow(cb) {
                    cb(12, 34, 120, 48);
                },
            }),
        ).toEqual({ x: 12, y: 34, width: 120, height: 48 });
    });
});
