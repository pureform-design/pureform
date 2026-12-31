// Reanimated 4 bindings: a component's styles with its transitions and keyframe animations as
// CSS's animation properties, which Reanimated runs on the UI thread. Put the styles on
// Reanimated's views (`Animated.View` from react-native-reanimated).

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { I18nManager, Platform } from "react-native";
import { cubicBezier, linear } from "react-native-reanimated";

import { cssMotion } from "./css-motion";
import { resolveLayoutRtl } from "./direction";
import {
    CORNER_RADII,
    cornerCounterpart,
    cornerFallback,
    easingPoints,
    presenceFrames,
    slideFrames,
} from "./motion";
import type {
    PresenceDriver,
    PresencePhase,
    PresenceStep,
    PresenceView,
    SlideMotion,
} from "./motion";
import type { TokenVelocities } from "./motion";
import { useComponentState } from "./react";
import type { State } from "./select";
import type { Easing, ThemeValues } from "./values";

export { cssMotion } from "./css-motion";
export type { CssMotion } from "./css-motion";
export type {
    PresenceDriver,
    PresenceFrame,
    PresenceMotion,
    PresencePhase,
    PresenceStep,
    PresenceView,
    SlideMotion,
} from "./motion";

/** A portable curve as Reanimated's native CSS-like animation API. */
export const cssEasing = (curve: Easing) => {
    if (curve.kind === "linear") {
        return linear(
            ...curve.points.map(([output, input]) =>
                input === undefined
                    ? output
                    : ([output, `${input}%`] as [number, `${number}%`]),
            ),
        );
    }
    const points = easingPoints(curve);
    return points === "linear" ? "linear" : cubicBezier(...points);
};

// React Native's logical properties, as React Native Web writes them on the page, left to right.
// Reanimated transitions CSS's properties there, so a transition names the one written.
const PHYSICAL: Record<string, readonly [ltr: string, rtl: string]> = {
    start: ["left", "right"],
    end: ["right", "left"],
    marginStart: ["marginLeft", "marginRight"],
    marginEnd: ["marginRight", "marginLeft"],
    paddingStart: ["paddingLeft", "paddingRight"],
    paddingEnd: ["paddingRight", "paddingLeft"],
    borderStartWidth: ["borderLeftWidth", "borderRightWidth"],
    borderEndWidth: ["borderRightWidth", "borderLeftWidth"],
    borderStartColor: ["borderLeftColor", "borderRightColor"],
    borderEndColor: ["borderRightColor", "borderLeftColor"],
    borderTopStartRadius: ["borderTopLeftRadius", "borderTopRightRadius"],
    borderTopEndRadius: ["borderTopRightRadius", "borderTopLeftRadius"],
    borderBottomStartRadius: [
        "borderBottomLeftRadius",
        "borderBottomRightRadius",
    ],
    borderBottomEndRadius: [
        "borderBottomRightRadius",
        "borderBottomLeftRadius",
    ],
};

const onPage = (property: string, rtl = resolveLayoutRtl()) => {
    const sides = Platform.OS === "web" ? PHYSICAL[property] : undefined;
    return sides ? sides[rtl ? 1 : 0] : property;
};

/** @internal */
export function materializeReanimatedCorners(
    style: Record<string, unknown>,
    slotTransitions: readonly { property: string }[],
    seen: Set<string>,
    rtl = false,
    swapLeftRightInRtl = true,
    prevStyle?: Readonly<Record<string, unknown>>,
    seeded?: Set<string>,
): Record<string, unknown> {
    const hasRadiusTransition = slotTransitions.some(
        (t) =>
            t.property === "borderRadius" ||
            (CORNER_RADII as readonly string[]).includes(t.property),
    );
    if (!hasRadiusTransition) return style;
    const newlyAdded = new Set<string>();
    for (const corner of CORNER_RADII) {
        if (corner in style) {
            if (!seen.has(corner) && prevStyle !== undefined) {
                newlyAdded.add(corner);
            }
            seen.add(corner);
        }
    }
    // Only materialize corners on slots that actually use individual corner overrides,
    // so consumer `borderRadius` overrides on ordinary components are never masked.
    if (seen.size === 0) return style;
    const shorthand =
        typeof style.borderRadius === "number" ||
        typeof style.borderRadius === "string"
            ? style.borderRadius
            : 0;
    const prevShorthand =
        typeof prevStyle?.borderRadius === "number" ||
        typeof prevStyle?.borderRadius === "string"
            ? prevStyle.borderRadius
            : 0;
    const normalized: Record<string, unknown> = { ...style };
    for (const corner of [...seen]) {
        if (!(corner in style)) {
            const mate = cornerCounterpart(corner, rtl, swapLeftRightInRtl);
            // Clean switch from `corner` to its counterpart (counterpart was not previously
            // authored): drop the removed key immediately so `expandTransitions` transfers
            // any explicit transition from `corner` to `mate` without the old key masking it.
            if (mate && mate in style && !(prevStyle && mate in prevStyle)) {
                seen.delete(corner);
                continue;
            }
        }
        const nextVal =
            corner in style
                ? style[corner]
                : cornerFallback(
                      corner,
                      style,
                      shorthand,
                      rtl,
                      swapLeftRightInRtl,
                  );
        // When a corner is first added after mount, emit its prior effective value (usually the
        // previous `borderRadius`, or an existing corner value if transitions were just enabled)
        // for one layout commit so Reanimated starts from that value instead of `0`.
        if (newlyAdded.has(corner) && prevStyle !== undefined) {
            const prevVal =
                corner in prevStyle
                    ? prevStyle[corner]
                    : cornerFallback(
                          corner,
                          prevStyle,
                          prevShorthand,
                          rtl,
                          swapLeftRightInRtl,
                      );
            if (!Object.is(prevVal, nextVal)) {
                normalized[corner] = prevVal;
                seeded?.add(corner);
                continue;
            }
        }
        normalized[corner] = nextVal;
    }
    return normalized;
}

/** @internal */
export function normalizeCornerKeyframes<
    T extends {
        readonly frames: readonly { readonly style: Record<string, unknown> }[];
    },
>(
    animation: T | undefined,
    rtl = false,
    platform: string = Platform.OS,
    swapLeftRightInRtl = platform !== "web",
): T | undefined {
    if (!animation) return animation;
    const hasCornerFrame = animation.frames.some(
        (f) =>
            "borderRadius" in f.style ||
            (CORNER_RADII as readonly string[]).some((c) => c in f.style),
    );
    if (!hasCornerFrame) return animation;
    const toTarget = (corner: string) =>
        platform === "web"
            ? (PHYSICAL[corner]?.[rtl ? 1 : 0] ?? corner)
            : corner;
    const authoredCorners = new Set<string>();
    for (const frame of animation.frames) {
        for (const key of Object.keys(frame.style)) {
            if ((CORNER_RADII as readonly string[]).includes(key)) {
                authoredCorners.add(toTarget(key));
            }
        }
    }
    return {
        ...animation,
        frames: animation.frames.map((frame) => {
            const expanded: Record<string, unknown> = {};
            for (const [key, value] of Object.entries(frame.style)) {
                if ((CORNER_RADII as readonly string[]).includes(key)) {
                    const target = toTarget(key);
                    // On web, React Native Web gives physical corners precedence over logical
                    // counterparts regardless of object key order.
                    if (
                        platform === "web" &&
                        target !== key &&
                        target in frame.style
                    ) {
                        continue;
                    }
                    expanded[target] = value;
                } else {
                    expanded[key] = value;
                }
            }
            if ("borderRadius" in frame.style) {
                const authoredKeys = new Set(Object.keys(expanded));
                for (const corner of CORNER_RADII) {
                    const key = toTarget(corner);
                    const mate = cornerCounterpart(
                        key,
                        rtl,
                        swapLeftRightInRtl,
                    );
                    if (
                        !authoredKeys.has(key) &&
                        !(
                            mate &&
                            (authoredKeys.has(mate) ||
                                (!authoredCorners.has(key) &&
                                    authoredCorners.has(mate)))
                        )
                    ) {
                        expanded[key] = frame.style.borderRadius;
                    }
                }
            }
            return { ...frame, style: expanded };
        }),
    };
}

/** A component's styles per slot, as `useComponentStyles` gives them, each with its
 *  transitions and keyframe animation for Reanimated to run. `tokens` gives this instance its
 *  own token values. */
export const useReanimatedComponentStyles = (
    name: string,
    variants: Record<string, string | boolean | undefined> = {},
    state: State = {},
    tokens?: ThemeValues,
    velocities?: TokenVelocities,
    options?: { readonly keyframes?: boolean },
): Record<string, Record<string, unknown>> => {
    const { styles, transitions, animations } = useComponentState(
        name,
        variants,
        state,
        tokens,
        velocities,
    );
    const [releaseTick, setReleaseTick] = useState(0);
    const seenCorners = useRef(new Map<string, Set<string>>());
    const lastStyles = useRef(new Map<string, Record<string, unknown>>());
    const releaseTimers = useRef(
        new Map<
            string,
            {
                timer: ReturnType<typeof setTimeout>;
                target: unknown;
                ms: number;
            }
        >(),
    );
    const result = useMemo(() => {
        void releaseTick;
        let needsSeedFlush = false;
        const nextSeen = new Map<string, Set<string>>();
        const nextStyles = new Map<string, Record<string, unknown>>();
        const pendingRelease = new Map<
            string,
            { slot: string; corner: string; target: unknown; ms: number }
        >();
        const built = Object.fromEntries(
            Object.entries(styles).map(([slot, style]) => {
                const slotTransitions = transitions[slot] ?? [];
                const seen = new Set(seenCorners.current.get(slot));
                const rtl = resolveLayoutRtl(style);
                const swapLeftRightInRtl =
                    Platform.OS !== "web" &&
                    (I18nManager.doLeftAndRightSwapInRTL ?? true);
                const seeded = new Set<string>();
                const prevStyle = lastStyles.current.get(slot);
                const effectiveStyle = materializeReanimatedCorners(
                    style,
                    slotTransitions,
                    seen,
                    rtl,
                    swapLeftRightInRtl,
                    prevStyle,
                    seeded,
                );
                nextSeen.set(slot, seen);
                nextStyles.set(slot, style);
                if (seeded.size > 0) needsSeedFlush = true;
                const rawAnimation =
                    options?.keyframes === false ? undefined : animations[slot];
                const slotAnimation = normalizeCornerKeyframes(
                    rawAnimation,
                    rtl,
                    Platform.OS,
                    swapLeftRightInRtl,
                );
                const drawn =
                    seeded.size > 0
                        ? new Set(["clipPath", ...seeded])
                        : undefined;
                const motion = cssMotion(
                    slotTransitions,
                    slotAnimation,
                    drawn,
                    effectiveStyle,
                    rtl,
                    swapLeftRightInRtl,
                );
                const mappedMotion = (() => {
                    if (!motion.transitionProperty) return motion;
                    const explicitProps = new Set(
                        slotTransitions.map((t) => t.property),
                    );
                    // On web, logical and physical corners map to the same CSS property.
                    // Explicit declarations outrank shorthand expansions, and physical
                    // declarations outrank logical ones regardless of order.
                    const rank = (prop: string) =>
                        (explicitProps.has(prop) ? 2 : 0) +
                        (prop.includes("Start") || prop.includes("End")
                            ? 0
                            : 1);
                    const winners = new Map<
                        string,
                        { index: number; score: number }
                    >();
                    for (let i = 0; i < motion.transitionProperty.length; i++) {
                        const raw = motion.transitionProperty[i]!;
                        const mapped = onPage(raw, rtl);
                        const score = rank(raw);
                        const prev = winners.get(mapped);
                        if (!prev || score >= prev.score) {
                            winners.set(mapped, { index: i, score });
                        }
                    }
                    const entries = [...winners.entries()];
                    const kept = entries.map(([, w]) => w.index);
                    const mappedProps = entries.map(([prop]) => prop);
                    return {
                        ...motion,
                        transitionProperty: mappedProps,
                        ...(motion.transitionDuration
                            ? {
                                  transitionDuration: kept.map(
                                      (i) => motion.transitionDuration![i]!,
                                  ),
                              }
                            : {}),
                        ...(motion.transitionDelay
                            ? {
                                  transitionDelay: kept.map(
                                      (i) => motion.transitionDelay![i]!,
                                  ),
                              }
                            : {}),
                        ...(motion.transitionTimingFunction
                            ? {
                                  transitionTimingFunction: kept.map((i) =>
                                      cssEasing(
                                          motion.transitionTimingFunction![i]!,
                                      ),
                                  ),
                              }
                            : {}),
                    };
                })();
                const propMs = (prop: string | undefined) => {
                    if (!prop) return 0;
                    const idx =
                        mappedMotion.transitionProperty?.indexOf(
                            onPage(prop, rtl),
                        ) ?? -1;
                    return idx >= 0
                        ? (mappedMotion.transitionDuration?.[idx] ?? 0) +
                              (mappedMotion.transitionDelay?.[idx] ?? 0)
                        : 0;
                };
                const shorthandMs = propMs("borderRadius");
                // Schedule release of removed synthetic corners once the corner's own
                // transition, its counterpart's transition, and any `borderRadius`
                // transition have all settled.
                for (const corner of seen) {
                    if (corner in style) continue;
                    const mate = cornerCounterpart(
                        corner,
                        rtl,
                        swapLeftRightInRtl,
                    );
                    pendingRelease.set(`${slot}.${corner}`, {
                        slot,
                        corner,
                        target: effectiveStyle[corner],
                        ms: Math.max(propMs(corner), propMs(mate), shorthandMs),
                    });
                }
                return [
                    slot,
                    {
                        ...effectiveStyle,
                        ...mappedMotion,
                        ...(motion.animationTimingFunction
                            ? {
                                  animationTimingFunction: cssEasing(
                                      motion.animationTimingFunction,
                                  ),
                              }
                            : {}),
                    },
                ];
            }),
        );
        return { built, pendingRelease, needsSeedFlush, nextSeen, nextStyles };
    }, [styles, transitions, animations, options?.keyframes, releaseTick]);

    useLayoutEffect(() => {
        seenCorners.current = result.nextSeen;
        lastStyles.current = result.nextStyles;
        if (result.needsSeedFlush) {
            setReleaseTick((n) => n + 1);
        }
    }, [result]);

    useEffect(() => {
        const timers = releaseTimers.current;
        // Cancel timers for corners that became active again or were already released.
        for (const [key, entry] of timers) {
            if (!result.pendingRelease.has(key)) {
                clearTimeout(entry.timer);
                timers.delete(key);
            }
        }
        // Start timers for newly removed corners, or restart if the fallback target/timing changed.
        for (const [
            key,
            { slot, corner, target, ms },
        ] of result.pendingRelease) {
            const existing = timers.get(key);
            if (existing) {
                if (existing.target === target && existing.ms === ms) continue;
                clearTimeout(existing.timer);
            }
            const timer = setTimeout(() => {
                timers.delete(key);
                const seen = seenCorners.current.get(slot);
                if (seen?.delete(corner)) {
                    setReleaseTick((n) => n + 1);
                }
            }, ms);
            timers.set(key, { timer, target, ms });
        }
    }, [result.pendingRelease]);

    useEffect(
        () => () => {
            for (const entry of releaseTimers.current.values()) {
                clearTimeout(entry.timer);
            }
            releaseTimers.current.clear();
        },
        [],
    );

    return result.built;
};

/** An overlay's enter and exit as Reanimated's CSS animations on the UI thread: each step a
 *  keyframe animation between its frames (with its own fade, two: the movement on its timing,
 *  the opacity on the fade's), the exit holding its last, ending each step with the view's
 *  `onCSSAnimationEnd` once every animation of it has. Spread the view's props on Reanimated's
 *  view. */
export const reanimatedPresence = (): PresenceDriver => {
    let done: (phase: PresencePhase) => void = () => {};
    const views = new WeakMap<PresenceStep, PresenceView>();
    // How many of the running step's animations have ended.
    const finished: Record<PresencePhase, number> = { enter: 0, exit: 0 };
    // A changed animation restarts it, so each step keeps one style.
    const viewOf = (phase: PresencePhase, step: PresenceStep): PresenceView => {
        const [from, to] = presenceFrames(step);
        // The enter shows its first frame from the start, the exit its last until the overlay
        // goes.
        const fade = step.fade;
        // A delayed animation shows its first frame through the delay too.
        const delayed = (step.delay ?? 0) > 0 || (fade?.delay ?? 0) > 0;
        const fillMode =
            phase === "exit" ? (delayed ? "both" : "forwards") : "backwards";
        const style = fade
            ? {
                  animationName: [
                      {
                          from: { transform: from.transform },
                          to: { transform: to.transform },
                      },
                      {
                          from: { opacity: from.opacity },
                          to: { opacity: to.opacity },
                      },
                  ],
                  animationDuration: [step.duration, fade.duration],
                  ...(delayed
                      ? { animationDelay: [step.delay ?? 0, fade.delay ?? 0] }
                      : {}),
                  animationTimingFunction: [
                      cssEasing(step.easing),
                      cssEasing(fade.easing),
                  ],
                  animationFillMode: fillMode,
              }
            : {
                  animationName: { from, to },
                  animationDuration: step.duration,
                  ...(delayed ? { animationDelay: step.delay } : {}),
                  animationTimingFunction: cssEasing(step.easing),
                  animationFillMode: fillMode,
              };
        const count = fade ? 2 : 1;
        return {
            style,
            props: {
                onCSSAnimationEnd: () => {
                    finished[phase] += 1;
                    if (finished[phase] >= count) done(phase);
                },
            },
        };
    };
    return {
        view(phase, motion, ended) {
            done = ended;
            const step = motion[phase];
            let view = views.get(step);
            if (!view) {
                view = viewOf(phase, step);
                views.set(step, view);
            }
            return view;
        },
        run: (phase) => {
            finished[phase] = 0;
            return undefined;
        },
    };
};

/** The style that slides a view into its place, for each new `motion`, as a CSS keyframe
 *  animation Reanimated runs on the UI thread; `undefined` without one. The style stays the same
 *  object while `motion` does, since a changed animation starts again. */
export const useReanimatedSlide = (
    motion: SlideMotion | undefined,
): Record<string, unknown> | undefined =>
    useMemo(() => {
        if (!motion) return undefined;
        const [from, to] = slideFrames(motion);
        return {
            animationName: { from, to },
            animationDuration: motion.duration,
            animationDelay: motion.delay,
            animationTimingFunction: cssEasing(motion.easing),
            // The slide's start shows through its delay.
            animationFillMode: "backwards",
        };
    }, [motion]);
