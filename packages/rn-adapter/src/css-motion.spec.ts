import { describe, expect, it } from "vitest";

import { cssMotion } from "./css-motion";
import { cornerFallback } from "./motion";
import { LINEAR } from "./values";
import type { Easing } from "./values";

const bezier: Easing = {
    type: "easing",
    kind: "cubicBezier",
    points: [0.2, 0, 0, 1],
};

describe("cssMotion", () => {
    it("lists a slot's transitions as CSS's, leaving out what it draws with SVG", () => {
        expect(
            cssMotion([
                {
                    property: "backgroundColor",
                    duration: 150,
                    easing: LINEAR,
                    delay: 0,
                },
                {
                    property: "clipPath",
                    duration: 300,
                    easing: LINEAR,
                    delay: 0,
                },
                {
                    property: "transform",
                    duration: 300,
                    easing: bezier,
                    delay: 50,
                },
            ]),
        ).toEqual({
            transitionProperty: ["backgroundColor", "transform"],
            transitionDuration: [150, 300],
            transitionTimingFunction: [LINEAR, bezier],
            transitionDelay: [0, 50],
        });
        expect(cssMotion([])).toEqual({});
    });

    it("writes a keyframe animation's frames by percentage, and its loops and direction", () => {
        expect(
            cssMotion([], {
                name: "spin",
                duration: 1000,
                easing: LINEAR,
                delay: 0,
                iterations: -1,
                direction: "alternateReverse",
                frames: [
                    { offset: 0, style: { opacity: 0 } },
                    { offset: 1 / 3, style: { opacity: 0.5 } },
                    { offset: 1, style: { opacity: 1 } },
                ],
            }),
        ).toEqual({
            animationName: {
                "0%": { opacity: 0 },
                "33.33%": { opacity: 0.5 },
                "100%": { opacity: 1 },
            },
            animationDuration: 1000,
            animationTimingFunction: LINEAR,
            animationDelay: 0,
            animationIterationCount: "infinite",
            animationDirection: "alternate-reverse",
        });
    });

    it("leaves token frames out of the view's keyframes, which only components read", () => {
        const { animationName } = cssMotion([], {
            name: "arc",
            duration: 1000,
            easing: LINEAR,
            delay: 0,
            iterations: -1,
            direction: "normal",
            frames: [
                {
                    offset: 0,
                    style: { "--components.x.value": 10, opacity: 0 },
                },
                {
                    offset: 1,
                    style: { "--components.x.value": 87, opacity: 1 },
                },
            ],
        });
        expect(animationName).toEqual({
            "0%": { opacity: 0 },
            "100%": { opacity: 1 },
        });
    });

    it("expands borderRadius transitions to individual corner radii present in the slot style", () => {
        expect(
            cssMotion(
                [
                    {
                        property: "borderRadius",
                        duration: 200,
                        easing: bezier,
                        delay: 0,
                    },
                ],
                undefined,
                undefined,
                {
                    borderRadius: 20,
                    borderTopStartRadius: 20,
                    borderTopEndRadius: 8,
                    borderBottomStartRadius: 20,
                    borderBottomEndRadius: 8,
                },
            ),
        ).toEqual({
            transitionProperty: [
                "borderRadius",
                "borderTopStartRadius",
                "borderTopEndRadius",
                "borderBottomStartRadius",
                "borderBottomEndRadius",
            ],
            transitionDuration: [200, 200, 200, 200, 200],
            transitionTimingFunction: [bezier, bezier, bezier, bezier, bezier],
            transitionDelay: [0, 0, 0, 0, 0],
        });
    });

    it("preserves explicit corner transitions without duplicating them when expanding borderRadius", () => {
        expect(
            cssMotion(
                [
                    {
                        property: "borderRadius",
                        duration: 200,
                        easing: bezier,
                        delay: 0,
                    },
                    {
                        property: "borderTopEndRadius",
                        duration: 100,
                        easing: LINEAR,
                        delay: 10,
                    },
                ],
                undefined,
                undefined,
                {
                    borderTopStartRadius: 20,
                    borderTopEndRadius: 8,
                },
            ),
        ).toEqual({
            transitionProperty: [
                "borderRadius",
                "borderTopEndRadius",
                "borderTopStartRadius",
            ],
            transitionDuration: [200, 100, 200],
            transitionTimingFunction: [bezier, LINEAR, bezier],
            transitionDelay: [0, 10, 0],
        });
    });

    it("resolves cornerFallback via logical/physical counterpart in LTR and RTL before shorthand", () => {
        expect(
            cornerFallback(
                "borderTopLeftRadius",
                { borderTopStartRadius: 8, borderTopEndRadius: 12 },
                20,
                false,
            ),
        ).toBe(8);
        expect(
            cornerFallback(
                "borderTopLeftRadius",
                { borderTopStartRadius: 8, borderTopEndRadius: 12 },
                20,
                true,
                true,
            ),
        ).toBe(8);
        expect(
            cornerFallback(
                "borderTopLeftRadius",
                { borderTopStartRadius: 8, borderTopEndRadius: 12 },
                20,
                true,
                false,
            ),
        ).toBe(12);
        expect(cornerFallback("borderTopLeftRadius", {}, 20, false)).toBe(20);
    });
});
