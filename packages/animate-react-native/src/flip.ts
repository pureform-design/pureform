// React Native FLIP & container-transform driver built on `@pureform/animate-core`.
// Produces native-driver transform arrays and spring configs (`useNativeDriver: true`) with exact
// geometric parity against `@pureform/animate-web`.

import {
    computeFlip,
    counterScale,
    springFlipTiming,
} from "@pureform/animate-core";
import type {
    CounterScale,
    FlipAnchor,
    FlipDelta,
    Rect,
} from "@pureform/animate-core";
import { dampingCoefficient } from "@pureform/core";
import type { SpringNode } from "@pureform/core/ast";

export interface MeasurableNode {
    measureInWindow?(
        callback: (x: number, y: number, width: number, height: number) => void,
    ): void;
}

export interface RnFlipOptions {
    /** Theme spring timing the spatial morph. */
    readonly spring: SpringNode;
    /** Transform origin for inversion. Default `"center"`. */
    readonly anchor?: FlipAnchor;
    /** Scale duration for debugging/slow-motion. Default 1. */
    readonly timeScale?: number;
    /** Reduced motion drops spatial movement to identity. */
    readonly reducedMotion?: boolean;
}

export type RnFlipTransform = readonly [
    { readonly translateX: number },
    { readonly translateY: number },
    { readonly scaleX: number },
    { readonly scaleY: number },
];

export interface RnSpringConfig {
    readonly stiffness: number;
    /** Viscous damping coefficient `c = 2 * zeta * sqrt(k * m)` for RN Animated / Reanimated. */
    readonly damping: number;
    readonly mass: number;
    readonly useNativeDriver: true;
}

export interface RnFlipPlan {
    readonly delta: FlipDelta;
    readonly counter: CounterScale;
    readonly anchor: FlipAnchor;
    readonly transformOrigin: string;
    readonly initialTransform: RnFlipTransform;
    readonly targetTransform: RnFlipTransform;
    readonly spring: RnSpringConfig;
    /** Settled duration in ms (0 under reduced motion). */
    readonly duration: number;
    readonly reducedMotion: boolean;
}

/** Measure a React Native view's bounding box in window coordinates. */
export const measureRect = (
    node: MeasurableNode | null | undefined,
): Promise<Rect | null> =>
    new Promise((resolve) => {
        if (!node || typeof node.measureInWindow !== "function") {
            resolve(null);
            return;
        }
        node.measureInWindow((x, y, width, height) => {
            if (width > 0 && height > 0) {
                resolve({ x, y, width, height });
            } else {
                resolve(null);
            }
        });
    });

/** Compute the native-driver FLIP plan from `from` to `to` on `options.spring`. */
export const flipDriverConfig = (
    from: Rect,
    to: Rect,
    options: RnFlipOptions,
): RnFlipPlan => {
    const anchor = options.anchor ?? "center";
    const reducedMotion = options.reducedMotion === true;
    const delta = computeFlip(from, to, { anchor, reducedMotion });
    const counter = counterScale(delta);
    const { duration } = springFlipTiming(options.spring, {
        ...(options.timeScale === undefined
            ? {}
            : { timeScale: options.timeScale }),
        reducedMotion,
    });
    return {
        delta,
        counter,
        anchor,
        transformOrigin: anchor === "top-left" ? "0% 0%" : "50% 50%",
        initialTransform: [
            { translateX: delta.dx },
            { translateY: delta.dy },
            { scaleX: delta.sx },
            { scaleY: delta.sy },
        ],
        targetTransform: [
            { translateX: 0 },
            { translateY: 0 },
            { scaleX: 1 },
            { scaleY: 1 },
        ],
        spring: {
            stiffness: options.spring.stiffness,
            damping: dampingCoefficient(options.spring),
            mass: options.spring.mass,
            useNativeDriver: true,
        },
        duration,
        reducedMotion,
    };
};
