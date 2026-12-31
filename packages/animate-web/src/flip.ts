// Browser FLIP & container-transform driver built on `@pureform/animate-core` and WAAPI.
// Runs strictly on GPU-composited properties (`transform`, `opacity`) with sampled theme spring
// `linear()` easing, interruptible retargeting, and automatic reduced-motion fallback.

import {
    IDENTITY_FLIP,
    computeFlip,
    counterScale,
    springFlipTiming,
} from "@pureform/animate-core";
import type { FlipAnchor, FlipDelta, Rect } from "@pureform/animate-core";
import type { LinearEasingPoint, SpringNode } from "@pureform/core/ast";

export interface FlipRunOptions {
    /** Theme spring timing the spatial morph. */
    readonly spring: SpringNode;
    /** Transform origin for inversion. Default `"center"`. */
    readonly anchor?: FlipAnchor;
    /** Scale duration for debugging/slow-motion. Default 1. */
    readonly timeScale?: number;
    /** Reduced motion drops spatial movement; if `fade` is true, runs an opacity fade instead. */
    readonly reducedMotion?: boolean;
    /** Optional opacity cross-fade alongside (or replacing under reduced motion) the FLIP. */
    readonly fade?: boolean;
    /** Duration (ms) for the reduced-motion fade fallback. Default 150. */
    readonly reducedMotionFadeMs?: number;
}

export interface FlipHandle {
    readonly delta: FlipDelta;
    readonly finished: Promise<void>;
    readonly cancel: () => void;
}

export interface ContainerTransformOptions extends FlipRunOptions {
    /** Measured rect of the source container/trigger before opening. */
    readonly from: Rect;
    /** Destination container element that just mounted or resized. */
    readonly target: HTMLElement;
    /** Optional inner content wrapper to counter-scale during the morph. */
    readonly content?: HTMLElement | null;
}

const activeFlip = new WeakMap<HTMLElement, () => void>();

const formatLinear = (points: readonly LinearEasingPoint[]): string =>
    `linear(${points
        .map((p) => (p.length === 1 ? `${p[0]}` : `${p[0]} ${p[1]}%`))
        .join(", ")})`;

/** Measure an element's current visual bounding rect in viewport coordinates. */
export const measureRect = (element: Element): Rect => {
    const r = element.getBoundingClientRect();
    return { x: r.left, y: r.top, width: r.width, height: r.height };
};

const settledHandle = (delta: FlipDelta): FlipHandle => ({
    delta,
    finished: Promise.resolve(),
    cancel: () => {},
});

const runAnimation = (
    element: HTMLElement,
    keyframes: Keyframe[],
    timing: KeyframeAnimationOptions,
    delta: FlipDelta,
    origin?: string,
): FlipHandle => {
    activeFlip.get(element)?.();
    if (typeof element.animate !== "function") return settledHandle(delta);
    const hasOrigin = origin !== undefined && element.style !== undefined;
    const prevOrigin = hasOrigin ? element.style.transformOrigin : "";
    if (hasOrigin) element.style.transformOrigin = origin;
    const animation = element.animate(keyframes, timing);
    let cleaned = false;
    const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        if (activeFlip.get(element) === cancel) {
            activeFlip.delete(element);
        }
        if (hasOrigin) element.style.transformOrigin = prevOrigin;
    };
    const cancel = () => {
        animation.cancel();
        cleanup();
    };
    activeFlip.set(element, cancel);
    const finished = animation.finished.then(cleanup, cleanup);
    return { delta, finished, cancel };
};

const prefersReducedMotion = (element: Element): boolean =>
    element.ownerDocument?.defaultView?.matchMedia?.(
        "(prefers-reduced-motion: reduce)",
    )?.matches ?? false;

/** Play a GPU-composited FLIP animation on `element` from its previous `from` rect to its current
 *  layout rect. If another FLIP is already running on `element`, it is cancelled cleanly. */
export const runFlip = (
    element: HTMLElement,
    from: Rect,
    options: FlipRunOptions,
): FlipHandle => {
    activeFlip.get(element)?.();

    const reducedMotion =
        options.reducedMotion ?? prefersReducedMotion(element);

    if (reducedMotion) {
        if (!options.fade) return settledHandle(IDENTITY_FLIP);
        const duration = Math.max(
            1,
            Math.round(
                (options.reducedMotionFadeMs ?? 150) * (options.timeScale ?? 1),
            ),
        );
        return runAnimation(
            element,
            [
                { opacity: 0, willChange: "opacity" },
                { opacity: 1, willChange: "opacity" },
            ],
            { duration, easing: "ease-out" },
            IDENTITY_FLIP,
        );
    }

    const to = measureRect(element);
    const anchor = options.anchor ?? "center";
    const delta = computeFlip(from, to, { anchor });
    if (delta.isIdentity) return settledHandle(delta);

    const { duration, points } = springFlipTiming(
        options.spring,
        options.timeScale === undefined ? {} : { timeScale: options.timeScale },
    );
    const easing = formatLinear(points);
    const fromTransform = `translate3d(${delta.dx}px, ${delta.dy}px, 0) scale(${delta.sx}, ${delta.sy})`;
    const origin = anchor === "top-left" ? "0 0" : "50% 50%";
    const startFrame: Keyframe = {
        transform: fromTransform,
        willChange: options.fade ? "transform, opacity" : "transform",
        ...(options.fade ? { opacity: 0 } : {}),
    };
    const endFrame: Keyframe = {
        transform: "translate3d(0px, 0px, 0) scale(1, 1)",
        willChange: options.fade ? "transform, opacity" : "transform",
        ...(options.fade ? { opacity: 1 } : {}),
    };

    return runAnimation(
        element,
        [startFrame, endFrame],
        { duration, easing },
        delta,
        origin,
    );
};

/** Morph `target` from `from` (e.g., a SearchBar or FAB rect) into its resting container bounds,
 *  optionally counter-scaling an inner `content` wrapper so text/icons stay undistorted. */
export const runContainerTransform = (
    options: ContainerTransformOptions,
): FlipHandle => {
    const reducedMotion =
        options.reducedMotion ?? prefersReducedMotion(options.target);
    const outer = runFlip(options.target, options.from, {
        ...options,
        reducedMotion,
        fade: options.fade ?? true,
    });
    if (!options.content || outer.delta.isIdentity || reducedMotion) {
        return outer;
    }

    const inv = counterScale(outer.delta);
    const { duration, points } = springFlipTiming(
        options.spring,
        options.timeScale === undefined ? {} : { timeScale: options.timeScale },
    );
    const origin =
        (options.anchor ?? "center") === "top-left" ? "0 0" : "50% 50%";
    const inner = runAnimation(
        options.content,
        [
            {
                transform: `scale(${inv.sx}, ${inv.sy})`,
                willChange: "transform",
            },
            {
                transform: "scale(1, 1)",
                willChange: "transform",
            },
        ],
        { duration, easing: formatLinear(points) },
        outer.delta,
        origin,
    );

    return {
        delta: outer.delta,
        finished: Promise.all([outer.finished, inner.finished]).then(() => {}),
        cancel: () => {
            outer.cancel();
            inner.cancel();
        },
    };
};
