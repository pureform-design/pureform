// Platform-neutral FLIP (First, Last, Invert, Play) geometry and spring timing for GPU-composited
// container morphs. Both `@pureform/animate-web` and `@pureform/animate-react-native` build on
// this math so spatial deltas, counter-scales, and reduced-motion fallbacks stay in parity.

import { sampleSpring, springProblem } from "@pureform/core";
import type { LinearEasingPoint, SpringNode } from "@pureform/core/ast";

/** A measured bounding box in window/viewport coordinates. */
export interface Rect {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

/** Origin around which the FLIP scale is applied. Defaults to `"center"`, matching both CSS and
 *  React Native's default `transformOrigin`. */
export type FlipAnchor = "center" | "top-left";

export interface FlipOptions {
    /** Transform origin for the inversion. Default `"center"`. */
    readonly anchor?: FlipAnchor;
    /** Reduced motion drops spatial movement to identity so callers can cross-fade instead. */
    readonly reducedMotion?: boolean;
}

/** The initial transform that visually maps the `to` rect back onto the `from` rect. */
export interface FlipDelta {
    readonly dx: number;
    readonly dy: number;
    readonly sx: number;
    readonly sy: number;
    /** True when the delta is a no-op (within sub-pixel epsilon, zero-sized rect, or reduced motion). */
    readonly isIdentity: boolean;
}

export interface CounterScale {
    readonly sx: number;
    readonly sy: number;
}

export interface FlipTransformState {
    readonly dx: number;
    readonly dy: number;
    readonly sx: number;
    readonly sy: number;
}

export interface FlipTimingOptions {
    readonly timeScale?: number;
    readonly reducedMotion?: boolean;
}

export interface FlipSpringTiming {
    /** Settled duration in milliseconds (0 under reduced motion). */
    readonly duration: number;
    /** Sampled `linear()` easing points for CSS / WAAPI drivers. */
    readonly points: readonly LinearEasingPoint[];
}

const EPS = 1e-4;

export const IDENTITY_FLIP: FlipDelta = {
    dx: 0,
    dy: 0,
    sx: 1,
    sy: 1,
    isIdentity: true,
};

const validRect = (rect: Rect): boolean =>
    Number.isFinite(rect.x) &&
    Number.isFinite(rect.y) &&
    Number.isFinite(rect.width) &&
    Number.isFinite(rect.height) &&
    rect.width > 0 &&
    rect.height > 0;

/** Compute the initial `translate(dx, dy) scale(sx, sy)` that aligns `to` onto `from`. */
export const computeFlip = (
    from: Rect,
    to: Rect,
    options: FlipOptions = {},
): FlipDelta => {
    if (options.reducedMotion || !validRect(from) || !validRect(to)) {
        return IDENTITY_FLIP;
    }
    const anchor = options.anchor ?? "center";
    const dx =
        anchor === "center"
            ? from.x + from.width / 2 - (to.x + to.width / 2)
            : from.x - to.x;
    const dy =
        anchor === "center"
            ? from.y + from.height / 2 - (to.y + to.height / 2)
            : from.y - to.y;
    const sx = from.width / to.width;
    const sy = from.height / to.height;
    const isIdentity =
        Math.abs(dx) < EPS &&
        Math.abs(dy) < EPS &&
        Math.abs(sx - 1) < EPS &&
        Math.abs(sy - 1) < EPS;
    return isIdentity ? IDENTITY_FLIP : { dx, dy, sx, sy, isIdentity: false };
};

/** Inverse scale for inner content so text/icons do not distort while their container scales. */
export const counterScale = (delta: FlipDelta): CounterScale => ({
    sx: delta.sx > 0 ? 1 / delta.sx : 1,
    sy: delta.sy > 0 ? 1 / delta.sy : 1,
});

/** Sample the FLIP transform state at normalized `progress` (0 = inverted `from`, 1 = settled `to`;
 *  values outside 0..1 are allowed for underdamped spring overshoot). */
export const flipTransformAt = (
    delta: FlipDelta,
    progress: number,
): FlipTransformState => ({
    dx: delta.dx * (1 - progress) || 0,
    dy: delta.dy * (1 - progress) || 0,
    sx: delta.sx + (1 - delta.sx) * progress,
    sy: delta.sy + (1 - delta.sy) * progress,
});

/** Sample a theme spring into duration and `linear()` points for a FLIP play phase. */
export const springFlipTiming = (
    spring: SpringNode,
    options: FlipTimingOptions = {},
): FlipSpringTiming => {
    const problem = springProblem(spring);
    if (problem) throw new Error(`flip: ${problem}`);
    if (options.reducedMotion) {
        return { duration: 0, points: [[0], [1]] };
    }
    const scale = options.timeScale ?? 1;
    const sampled = sampleSpring(spring);
    return {
        duration: Math.max(1, Math.round(sampled.duration * scale)),
        points: sampled.points,
    };
};
