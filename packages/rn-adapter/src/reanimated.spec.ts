import { linearEasing } from "@pureform/core/ast";
import { cubicBezier, linear } from "react-native-reanimated";
import { describe, expect, it, vi } from "vitest";

import { cssMotion } from "./css-motion";
import { resolveLayoutRtl } from "./direction";
import {
    cssEasing,
    materializeReanimatedCorners,
    normalizeCornerKeyframes,
} from "./reanimated";
import { LINEAR } from "./values";

vi.mock("react-native-reanimated", () => ({
    cubicBezier: vi.fn<(...points: number[]) => { bezier: number[] }>(
        (...points) => ({ bezier: points }),
    ),
    linear: vi.fn<(...points: unknown[]) => { linear: unknown[] }>(
        (...points) => ({ linear: points }),
    ),
}));

describe("Reanimated's native timing API", () => {
    it("passes sampled stops directly, keeping omissions, duplicates, and overshoot", () => {
        cssEasing(linearEasing(0, [1.2, 50], [0.8, 50], 1));
        expect(linear).toHaveBeenLastCalledWith(
            0,
            [1.2, "50%"],
            [0.8, "50%"],
            1,
        );
    });

    it("translates Bézier and keyword nodes without CSS parsing", () => {
        cssEasing({
            type: "easing",
            kind: "cubicBezier",
            points: [0.2, -0.4, 0, 1.3],
        });
        expect(cubicBezier).toHaveBeenLastCalledWith(0.2, -0.4, 0, 1.3);
        cssEasing({ type: "easing", kind: "keyword", name: "ease" });
        expect(cubicBezier).toHaveBeenLastCalledWith(0.25, 0.1, 0.25, 1);
        cssEasing(LINEAR);
        expect(cubicBezier).toHaveBeenLastCalledWith(0, 0, 1, 1);
    });

    it("keeps Native's existing steps-as-linear behavior", () => {
        expect(
            cssEasing({
                type: "easing",
                kind: "steps",
                steps: { count: 3, jump: "start" },
            }),
        ).toBe("linear");
    });

    it("normalizes physical and logical corners onto canonical logical keys across renders", () => {
        const transitions = [
            {
                property: "borderRadius",
                duration: 200,
                easing: LINEAR,
                delay: 0,
            },
            {
                property: "borderTopLeftRadius",
                duration: 50,
                easing: LINEAR,
                delay: 0,
            },
        ];

        const seen = new Set<string>();
        // Slots without individual corner overrides are left untouched so consumer
        // `borderRadius` overrides are never masked.
        expect(
            materializeReanimatedCorners(
                { borderRadius: 20 },
                transitions,
                seen,
                false,
                true,
            ),
        ).toEqual({ borderRadius: 20 });

        // Authored physical and logical corners are preserved as written (never rewriting
        // physical corners into logical keys, avoiding Android precedence and RTL issues).
        const first = materializeReanimatedCorners(
            { borderRadius: 20, borderTopLeftRadius: 8 },
            transitions,
            seen,
            false,
            true,
        );
        expect(first.borderTopLeftRadius).toBe(8);
        expect(first.borderTopStartRadius).toBeUndefined();

        const second = materializeReanimatedCorners(
            { borderRadius: 20, borderTopStartRadius: 12 },
            transitions,
            seen,
            false,
            true,
            { borderRadius: 20, borderTopLeftRadius: 8 },
        );
        // Clean switch from physical to logical drops the old physical key so explicit
        // transitions transfer to the logical key and seeds it from the prior physical value.
        expect(second.borderTopStartRadius).toBe(8);
        expect(second.borderTopLeftRadius).toBeUndefined();

        // Removing all corners makes previously seen corners fall back to `borderRadius`.
        const third = materializeReanimatedCorners(
            { borderRadius: 20 },
            transitions,
            seen,
            false,
            true,
            { borderRadius: 20, borderTopStartRadius: 12 },
        );
        expect(third.borderTopStartRadius).toBe(20);
        expect(third.borderTopLeftRadius).toBeUndefined();

        // Transferred explicit physical corner transition keeps its 50ms timing when only the
        // logical corner is in style.
        const motion = cssMotion(
            transitions,
            undefined,
            undefined,
            { borderRadius: 20, borderTopStartRadius: 12 },
            false,
            true,
        );
        const startIdx = motion.transitionProperty?.indexOf(
            "borderTopStartRadius",
        );
        expect(startIdx).toBeGreaterThanOrEqual(0);
        expect(motion.transitionDuration?.[startIdx!]).toBe(50);

        // Explicit logical transition is not overridden by an earlier physical transition.
        const explicitWins = cssMotion(
            [
                {
                    property: "borderTopLeftRadius",
                    duration: 100,
                    easing: LINEAR,
                    delay: 0,
                },
                {
                    property: "borderTopStartRadius",
                    duration: 300,
                    easing: LINEAR,
                    delay: 0,
                },
            ],
            undefined,
            undefined,
            { borderRadius: 20, borderTopStartRadius: 12 },
            false,
            true,
        );
        expect(explicitWins.transitionProperty).toEqual([
            "borderTopStartRadius",
        ]);
        expect(explicitWins.transitionDuration).toEqual([300]);

        // Keyframe animations driving `borderRadius` expand stably to all logical + physical
        // corners on native (and RTL-aware physical corners on web), independent of tracked
        // corner state or active transitions so an in-progress keyframe animation never restarts.
        const normalizedNative = normalizeCornerKeyframes(
            { frames: [{ style: { borderRadius: 0 } }] },
            false,
            "ios",
        );
        expect(normalizedNative?.frames[0]?.style).toEqual({
            borderRadius: 0,
            borderTopStartRadius: 0,
            borderTopEndRadius: 0,
            borderBottomStartRadius: 0,
            borderBottomEndRadius: 0,
            borderTopLeftRadius: 0,
            borderTopRightRadius: 0,
            borderBottomLeftRadius: 0,
            borderBottomRightRadius: 0,
        });

        const normalizedWebRtl = normalizeCornerKeyframes(
            { frames: [{ style: { borderTopStartRadius: 4 } }] },
            true,
            "web",
        );
        expect(normalizedWebRtl?.frames[0]?.style).toEqual({
            borderTopRightRadius: 4,
        });

        // On web, physical corners take precedence over logical counterparts regardless of
        // object key declaration order.
        const webPhysFirst = normalizeCornerKeyframes(
            {
                frames: [
                    {
                        style: {
                            borderTopLeftRadius: 4,
                            borderTopStartRadius: 12,
                        },
                    },
                ],
            },
            false,
            "web",
        );
        const webLogicalFirst = normalizeCornerKeyframes(
            {
                frames: [
                    {
                        style: {
                            borderTopStartRadius: 12,
                            borderTopLeftRadius: 4,
                        },
                    },
                ],
            },
            false,
            "web",
        );
        expect(webPhysFirst?.frames[0]?.style).toEqual({
            borderTopLeftRadius: 4,
        });
        expect(webLogicalFirst?.frames[0]?.style).toEqual({
            borderTopLeftRadius: 4,
        });

        const physicalKeyframe = normalizeCornerKeyframes(
            { frames: [{ style: { borderTopLeftRadius: 4 } }] },
            false,
            "android",
        );
        expect(physicalKeyframe?.frames[0]?.style).toEqual({
            borderTopLeftRadius: 4,
        });

        // Adding a corner after mount seeds from the previous `borderRadius` for one layout commit,
        // then transitions to the target value on the follow-up render instead of starting from 0.
        const seedSet = new Set<string>();
        const seededCorners = new Set<string>();
        const seededCommit = materializeReanimatedCorners(
            { borderRadius: 20, borderTopStartRadius: 8 },
            transitions,
            seedSet,
            false,
            true,
            { borderRadius: 20 },
            seededCorners,
        );
        expect(seededCommit.borderTopStartRadius).toBe(20);
        expect(seededCorners.has("borderTopStartRadius")).toBe(true);

        const targetCommit = materializeReanimatedCorners(
            { borderRadius: 20, borderTopStartRadius: 8 },
            transitions,
            seedSet,
            false,
            true,
            { borderRadius: 20, borderTopStartRadius: 8 },
        );
        expect(targetCommit.borderTopStartRadius).toBe(8);

        // Enabling a transition on an already-present corner does not re-seed to borderRadius.
        const enabledSet = new Set<string>();
        const enabledSeeded = new Set<string>();
        const enabledCommit = materializeReanimatedCorners(
            { borderRadius: 20, borderTopLeftRadius: 8 },
            transitions,
            enabledSet,
            false,
            true,
            { borderRadius: 20, borderTopLeftRadius: 8 },
            enabledSeeded,
        );
        expect(enabledCommit.borderTopLeftRadius).toBe(8);
        expect(enabledSeeded.size).toBe(0);

        // Switching from a physical corner to its logical counterpart drops the removed key
        // immediately so `expandTransitions` can transfer explicit transitions to the new key.
        const switchSet = new Set<string>(["borderTopLeftRadius"]);
        const switchSeeded = new Set<string>();
        const switchTransitions = [
            {
                property: "borderTopLeftRadius",
                duration: 200,
                easing: LINEAR,
                delay: 0,
            },
        ];
        const switched = materializeReanimatedCorners(
            { borderTopStartRadius: 20 },
            switchTransitions,
            switchSet,
            false,
            true,
            { borderTopLeftRadius: 4 },
            switchSeeded,
        );
        expect("borderTopLeftRadius" in switched).toBe(false);
        expect(switchSet.has("borderTopLeftRadius")).toBe(false);
        expect(switched.borderTopStartRadius).toBe(4);
        expect(switchSeeded.has("borderTopStartRadius")).toBe(true);

        // Authored physical corner overrides inside a `borderRadius` keyframe are preserved
        // without overriding their logical counterpart, while filling all other corners with
        // the shorthand value.
        const kfWithPhysical = normalizeCornerKeyframes(
            {
                frames: [
                    { style: { borderRadius: 20, borderTopLeftRadius: 4 } },
                ],
            },
            false,
            "android",
            true,
        );
        expect(kfWithPhysical?.frames[0]?.style).toEqual({
            borderRadius: 20,
            borderTopLeftRadius: 4,
            borderTopEndRadius: 20,
            borderTopRightRadius: 20,
            borderBottomStartRadius: 20,
            borderBottomLeftRadius: 20,
            borderBottomEndRadius: 20,
            borderBottomRightRadius: 20,
        });

        // Across multiple frames, a later `borderRadius` frame expands onto the authored
        // physical corner from an earlier frame without synthesizing its logical counterpart.
        const multiFrame = normalizeCornerKeyframes(
            {
                frames: [
                    { style: { borderTopLeftRadius: 4 } },
                    { style: { borderRadius: 20 } },
                ],
            },
            false,
            "android",
            true,
        );
        expect(multiFrame?.frames[1]?.style.borderTopLeftRadius).toBe(20);
        expect(
            "borderTopStartRadius" in (multiFrame?.frames[1]?.style ?? {}),
        ).toBe(false);

        // Layout direction respects explicit per-style `direction`.
        expect(resolveLayoutRtl({ direction: "rtl" })).toBe(true);
        expect(resolveLayoutRtl({ direction: "ltr" })).toBe(false);
        expect(resolveLayoutRtl({})).toBe(false);
    });
});
