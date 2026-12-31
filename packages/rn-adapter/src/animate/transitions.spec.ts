import { Animated, Platform } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Style } from "../select";
import { LINEAR } from "../values";
import type { Transition } from "../values";
import { useKeyframes } from "./keyframes";
import { useTransitions } from "./transitions";

const { refs, layoutEffects, resetHooks } = vi.hoisted(() => {
    const refs: { current: unknown }[] = [];
    const layoutEffects: (() => void)[] = [];
    return {
        refs,
        layoutEffects,
        resetHooks: () => {
            refs.length = 0;
            layoutEffects.length = 0;
        },
    };
});

vi.mock("react", () => {
    let cursor = 0;
    return {
        useState: (initial: unknown) => [initial, () => {}],
        useRef: (initial: unknown) => {
            const index = cursor++;
            if (!(index in refs)) refs[index] = { current: initial };
            return refs[index]!;
        },
        useLayoutEffect: (fn: () => void) => {
            cursor = 0;
            layoutEffects.push(fn);
        },
        useEffect: () => {},
    };
});

const RADIUS_TRANSITION: readonly Transition[] = [
    { property: "borderRadius", duration: 200, easing: LINEAR, delay: 0 },
];

describe("useTransitions borderRadius corner fallback", () => {
    let startSpy: ReturnType<typeof vi.fn<() => void>>;

    beforeEach(() => {
        resetHooks();
        startSpy = vi.fn<() => void>();
        vi.spyOn(Animated, "timing").mockImplementation(() => ({
            start: () => {
                startSpy();
            },
            stop: () => {},
            reset: () => {},
        }));
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("animates a newly added corner override from borderRadius and back when removed", () => {
        const render = (style: Style) => {
            layoutEffects.length = 0;
            const apply = useTransitions();
            const animated: Record<string, unknown> = {};
            apply("root", style, RADIUS_TRANSITION, animated);
            for (const effect of layoutEffects) effect();
            return animated;
        };

        // Initial render with shorthand borderRadius only.
        render({ borderRadius: 20 });
        expect(startSpy).toHaveBeenCalledTimes(0);

        // Adding a corner override should animate from borderRadius (20) to 8 instead of snapping.
        const added = render({ borderRadius: 20, borderTopEndRadius: 8 });
        expect(startSpy).toHaveBeenCalledTimes(1);
        expect(added.borderTopEndRadius).toBeDefined();
        expect(typeof added.borderTopEndRadius).not.toBe("number");

        // Removing the corner override should animate back to borderRadius (20) instead of snapping.
        const removed = render({ borderRadius: 20 });
        expect(startSpy).toHaveBeenCalledTimes(2);
        expect(removed.borderTopEndRadius).toBeDefined();
        expect(typeof removed.borderTopEndRadius).not.toBe("number");
    });

    it("defaults to 0 when borderRadius is absent and preserves explicit corner transition timing", () => {
        const durations: number[] = [];
        vi.spyOn(Animated, "timing").mockImplementation((_, config) => {
            durations.push(config.duration ?? 0);
            return {
                start: () => {
                    startSpy();
                },
                stop: () => {},
                reset: () => {},
            };
        });
        const explicit: readonly Transition[] = [
            {
                property: "borderTopEndRadius",
                duration: 120,
                easing: LINEAR,
                delay: 0,
            },
        ];
        const render = (style: Style) => {
            layoutEffects.length = 0;
            const apply = useTransitions();
            const animated: Record<string, unknown> = {};
            apply("root", style, explicit, animated);
            for (const effect of layoutEffects) effect();
            return animated;
        };

        // Initial render with no borderRadius shorthand (implicit 0).
        render({});
        expect(startSpy).toHaveBeenCalledTimes(0);

        // Adding a corner override animates from 0 to 12 using its explicit 120ms timing.
        const added = render({ borderTopEndRadius: 12 });
        expect(startSpy).toHaveBeenCalledTimes(1);
        expect(durations).toEqual([120]);
        expect(typeof added.borderTopEndRadius).not.toBe("number");

        // Removing the corner override animates back to 0 using its explicit 120ms timing.
        const removed = render({});
        expect(startSpy).toHaveBeenCalledTimes(2);
        expect(durations).toEqual([120, 120]);
        expect(typeof removed.borderTopEndRadius).not.toBe("number");
    });

    it("seeds explicit corner transitions from an un-transitioned borderRadius and respects logical counterparts on removal", () => {
        const ranges: unknown[][] = [];
        const originalInterpolate = Animated.Value.prototype.interpolate;
        vi.spyOn(Animated.Value.prototype, "interpolate").mockImplementation(
            function (this: Animated.Value, config) {
                ranges.push(config.outputRange as unknown[]);
                return originalInterpolate.call(this, config);
            },
        );
        const explicit: readonly Transition[] = [
            {
                property: "borderTopLeftRadius",
                duration: 150,
                easing: LINEAR,
                delay: 0,
            },
        ];
        const render = (style: Style) => {
            layoutEffects.length = 0;
            const apply = useTransitions();
            const animated: Record<string, unknown> = {};
            apply("root", style, explicit, animated);
            for (const effect of layoutEffects) effect();
            return animated;
        };

        // Initial render has borderRadius: 20 with no borderRadius transition.
        render({ borderRadius: 20 });
        expect(ranges).toEqual([]);

        // Adding borderTopLeftRadius: 6 must animate from 20 -> 6 (not 0 -> 6).
        render({
            borderRadius: 20,
            borderTopStartRadius: 8,
            borderTopLeftRadius: 6,
        });
        expect(ranges.at(-1)).toEqual([20, 6]);

        // Removing borderTopLeftRadius while borderTopStartRadius: 8 existed must
        // animate borderTopStartRadius from the previously effective physical corner
        // (20 at t=0 -> 8) and drop the removed physical corner key.
        const afterRemove = render({
            borderRadius: 20,
            borderTopStartRadius: 8,
        });
        expect(ranges.at(-1)).toEqual([20, 8]);
        expect(afterRemove.borderTopStartRadius).toBeDefined();
        expect(afterRemove.borderTopLeftRadius).toBeUndefined();
    });

    it("transfers an explicit corner transition to its counterpart and preserves it across intervening rerenders", () => {
        const ranges: Array<[number, number]> = [];
        vi.spyOn(Animated.Value.prototype, "interpolate").mockImplementation(
            function (this: Animated.Value, config) {
                const [from, to] = config.outputRange as [number, number];
                ranges.push([from, to]);
                return this as unknown as Animated.AnimatedInterpolation<
                    string | number
                >;
            },
        );
        const explicit: readonly Transition[] = [
            {
                property: "borderTopLeftRadius",
                duration: 200,
                easing: LINEAR,
                delay: 0,
            },
        ];
        const render = (style: Style) => {
            layoutEffects.length = 0;
            const apply = useTransitions();
            const animated: Record<string, unknown> = {};
            apply("root", style, explicit, animated);
            for (const effect of layoutEffects) effect();
            return animated;
        };

        render({ borderRadius: 20, borderTopLeftRadius: 6 });
        expect(ranges).toEqual([]);

        // Switch physical -> logical counterpart: animates borderTopStartRadius 6 -> 12.
        const switched = render({ borderRadius: 20, borderTopStartRadius: 12 });
        expect(ranges.at(-1)).toEqual([6, 12]);
        expect(switched.borderTopStartRadius).toBeDefined();
        expect(switched.borderTopLeftRadius).toBeUndefined();

        // Intervening rerender with unrelated style change must keep the in-flight track alive.
        const rerendered = render({
            borderRadius: 20,
            borderTopStartRadius: 12,
            opacity: 0.5,
        });
        expect(rerendered.borderTopStartRadius).toBeDefined();
        expect(startSpy).toHaveBeenCalledTimes(1);
    });

    it("does not spuriously animate an unchanged corner when its transition is enabled later", () => {
        const render = (
            style: Style,
            activeTransitions: readonly Transition[],
        ) => {
            layoutEffects.length = 0;
            const apply = useTransitions();
            const animated: Record<string, unknown> = {};
            apply("root", style, activeTransitions, animated);
            for (const effect of layoutEffects) effect();
            return animated;
        };

        // Initial render has an explicit corner with no transitions enabled.
        render({ borderRadius: 20, borderTopLeftRadius: 8 }, []);
        expect(startSpy).toHaveBeenCalledTimes(0);

        // Enabling a transition on the same unchanged style must not start a tween from 20 -> 8.
        render({ borderRadius: 20, borderTopLeftRadius: 8 }, [
            {
                property: "borderTopLeftRadius",
                duration: 200,
                delay: 0,
                easing: LINEAR,
            },
        ]);
        expect(startSpy).toHaveBeenCalledTimes(0);
    });

    it("releases a removed synthetic corner once its fallback animation finishes (including empty slot)", () => {
        vi.spyOn(Animated, "timing").mockImplementation(() => ({
            start: (cb) => {
                startSpy();
                cb?.({ finished: true });
            },
            stop: () => {},
            reset: () => {},
        }));
        const render = (style: Style) => {
            layoutEffects.length = 0;
            const apply = useTransitions();
            const animated: Record<string, unknown> = {};
            apply("", style, RADIUS_TRANSITION, animated);
            for (const effect of layoutEffects) effect();
            return animated;
        };

        render({ borderRadius: 20, borderTopEndRadius: 8 });
        // Removing borderTopEndRadius starts and finishes its fallback tween to 20.
        const removing = render({ borderRadius: 20 });
        expect(removing.borderTopEndRadius).toBeDefined();
        // Subsequent render after completion must release the synthetic corner key.
        const settled = render({ borderRadius: 20 });
        expect(settled.borderTopEndRadius).toBeUndefined();
    });

    it("reseeds the remaining corner according to iOS legacy Paper vs Fabric precedence", () => {
        const originalOS = Platform.OS;
        const g = globalThis as { nativeFabricUIManager?: unknown };
        const originalFabric = g.nativeFabricUIManager;

        const run = (
            initial: Style,
            next: Style,
            isFabric: boolean,
        ): { animated: Record<string, unknown>; starts: number } => {
            resetHooks();
            startSpy.mockClear();
            Object.defineProperty(Platform, "OS", {
                value: "ios",
                configurable: true,
            });
            g.nativeFabricUIManager = isFabric ? {} : undefined;
            const render = (style: Style) => {
                layoutEffects.length = 0;
                const apply = useTransitions();
                const animated: Record<string, unknown> = {};
                apply("root", style, RADIUS_TRANSITION, animated);
                for (const effect of layoutEffects) effect();
                return animated;
            };
            render(initial);
            const animated = render(next);
            return { animated, starts: startSpy.mock.calls.length };
        };

        try {
            // iOS legacy Paper: logical outranks physical, so removing logical reseeds physical.
            const legacy = run(
                {
                    borderRadius: 20,
                    borderTopLeftRadius: 8,
                    borderTopStartRadius: 16,
                },
                { borderRadius: 20, borderTopLeftRadius: 8 },
                false,
            );
            expect(legacy.starts).toBe(1);
            expect(legacy.animated.borderTopLeftRadius).toBeDefined();

            // iOS Fabric: physical outranks logical, so removing physical reseeds logical.
            const fabric = run(
                {
                    borderRadius: 20,
                    borderTopLeftRadius: 16,
                    borderTopStartRadius: 8,
                },
                { borderRadius: 20, borderTopStartRadius: 8 },
                true,
            );
            expect(fabric.starts).toBe(1);
            expect(fabric.animated.borderTopStartRadius).toBeDefined();
        } finally {
            Object.defineProperty(Platform, "OS", {
                value: originalOS,
                configurable: true,
            });
            if (originalFabric === undefined) {
                delete g.nativeFabricUIManager;
            } else {
                g.nativeFabricUIManager = originalFabric;
            }
        }
    });

    it("forwards explicit corner keyframes onto a releasing synthetic counterpart", () => {
        const apply = useKeyframes();
        const animated: Record<string, unknown> = {
            borderTopStartRadius: new Animated.Value(16),
        };
        apply(
            "root",
            { borderRadius: 20, borderTopLeftRadius: 8 },
            {
                name: "corner-pulse",
                duration: 200,
                delay: 0,
                easing: LINEAR,
                iterations: 1,
                direction: "normal",
                frames: [
                    { offset: 0, style: { borderTopLeftRadius: 4 } },
                    { offset: 1, style: { borderTopLeftRadius: 12 } },
                ],
            },
            animated,
        );
        expect(animated.borderTopLeftRadius).toBeDefined();
        expect(animated.borderTopStartRadius).toBe(
            animated.borderTopLeftRadius,
        );

        // An authored counterpart in `style` is not overwritten by its counterpart's keyframe.
        const authoredLogical = new Animated.Value(16);
        const authoredAnimated: Record<string, unknown> = {
            borderTopStartRadius: authoredLogical,
        };
        apply(
            "root",
            {
                borderRadius: 20,
                borderTopLeftRadius: 8,
                borderTopStartRadius: 16,
            },
            {
                name: "corner-pulse",
                duration: 200,
                delay: 0,
                easing: LINEAR,
                iterations: 1,
                direction: "normal",
                frames: [
                    { offset: 0, style: { borderTopLeftRadius: 4 } },
                    { offset: 1, style: { borderTopLeftRadius: 12 } },
                ],
            },
            authoredAnimated,
        );
        expect(authoredAnimated.borderTopStartRadius).toBe(authoredLogical);
    });

    it("uses the last duplicate borderRadius transition duration when a corner is removed", () => {
        const durations: number[] = [];
        vi.spyOn(Animated, "timing").mockImplementation((_v, config) => {
            durations.push(config.duration ?? 0);
            return {
                start: () => {
                    startSpy();
                },
                stop: () => {},
                reset: () => {},
            };
        });
        const dupTransitions: readonly Transition[] = [
            {
                property: "borderRadius",
                duration: 100,
                easing: LINEAR,
                delay: 0,
            },
            {
                property: "borderRadius",
                duration: 800,
                easing: LINEAR,
                delay: 0,
            },
        ];
        const render = (style: Style) => {
            layoutEffects.length = 0;
            const apply = useTransitions();
            const animated: Record<string, unknown> = {};
            apply("root", style, dupTransitions, animated);
            for (const effect of layoutEffects) effect();
            return animated;
        };

        render({ borderRadius: 20, borderTopStartRadius: 8 });
        render({ borderRadius: 20 });
        expect(durations).toEqual([800]);
    });
});
