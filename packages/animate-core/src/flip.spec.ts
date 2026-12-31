import { describe, expect, it } from "vitest";

import {
    IDENTITY_FLIP,
    computeFlip,
    counterScale,
    flipTransformAt,
    springFlipTiming,
} from "./flip";

const SPATIAL_FAST = {
    type: "spring",
    stiffness: 1400,
    damping: 0.9,
    mass: 1,
} as const;

describe("computeFlip", () => {
    it("computes center-anchored and top-left-anchored inversion deltas", () => {
        const from = { x: 10, y: 20, width: 100, height: 40 };
        const to = { x: 10, y: 20, width: 200, height: 80 };

        // Top-left coincides, so dx/dy are 0 under top-left anchor.
        expect(computeFlip(from, to, { anchor: "top-left" })).toEqual({
            dx: 0,
            dy: 0,
            sx: 0.5,
            sy: 0.5,
            isIdentity: false,
        });

        // Under center anchor (default), from center (60, 40) - to center (110, 60) = (-50, -20).
        expect(computeFlip(from, to)).toEqual({
            dx: -50,
            dy: -20,
            sx: 0.5,
            sy: 0.5,
            isIdentity: false,
        });
    });

    it("returns identity for zero-sized rects, matching rects, and reduced motion", () => {
        const a = { x: 0, y: 0, width: 100, height: 50 };
        const b = { x: 40, y: 80, width: 200, height: 100 };

        expect(computeFlip(a, a)).toEqual(IDENTITY_FLIP);
        expect(computeFlip({ x: 0, y: 0, width: 0, height: 50 }, b)).toEqual(
            IDENTITY_FLIP,
        );
        expect(computeFlip(a, b, { reducedMotion: true })).toEqual(
            IDENTITY_FLIP,
        );
    });

    it("computes inverse counter-scale and interpolates progress cleanly", () => {
        const delta = computeFlip(
            { x: 0, y: 0, width: 50, height: 100 },
            { x: 100, y: 0, width: 200, height: 50 },
            { anchor: "top-left" },
        );
        const inv = counterScale(delta);
        expect(inv.sx * delta.sx).toBeCloseTo(1);
        expect(inv.sy * delta.sy).toBeCloseTo(1);

        expect(flipTransformAt(delta, 0)).toEqual({
            dx: delta.dx,
            dy: delta.dy,
            sx: delta.sx,
            sy: delta.sy,
        });
        expect(flipTransformAt(delta, 1)).toEqual({
            dx: 0,
            dy: 0,
            sx: 1,
            sy: 1,
        });
    });

    it("samples spring timing and collapses to 0ms under reduced motion", () => {
        const timing = springFlipTiming(SPATIAL_FAST);
        expect(timing.duration).toBeGreaterThan(0);
        expect(timing.points.length).toBeGreaterThan(2);

        const reduced = springFlipTiming(SPATIAL_FAST, { reducedMotion: true });
        expect(reduced.duration).toBe(0);
    });
});
