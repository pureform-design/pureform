import { defineComponent } from "@pureform/core";
import {
    alias,
    animation,
    literal,
    numeric,
    px,
    scale as scaleOp,
    transform,
    transition,
    translateX,
    tween,
    unitless,
} from "@pureform/core/ast";
import type { StyleMap } from "@pureform/core/ast";
import type { CoreConfig } from "@pureform/core/types";
import { describe, expect, it } from "vitest";

import { lowerRn } from "./lower";
import { channels } from "./motion";
import { resolve } from "./resolve";
import { selectWithTransitions } from "./select";
import { resolveTheme } from "./theme";

const configWith = (base: StyleMap, extra: Partial<CoreConfig> = {}) =>
    ({
        tokens: {},
        semanticTokens: {},
        components: {
            box: defineComponent({ name: "box", recipe: { base } }),
        },
        ...extra,
    }) as unknown as CoreConfig;

describe("individual transform properties and transformOrigin in rn-adapter", () => {
    it("composes translate, rotate, scale, and transform in CSS spec order", () => {
        const lowered = lowerRn(
            configWith({
                translate: literal("12px 24px"),
                rotate: numeric(0.5, "turn"),
                scale: literal("0.8 1.2"),
                transform: transform(translateX(px(4)), scaleOp(unitless(2))),
                transformOrigin: literal("top left"),
            }),
        );
        expect(lowered.diagnostics).toEqual([]);
        const selected = selectWithTransitions(lowered.components.box!, {}, {});

        expect(selected.styles[""]).toEqual({
            transformOrigin: "top left",
            transform: [
                { translateX: 12 },
                { translateY: 24 },
                { rotate: "180deg" },
                { scaleX: 0.8 },
                { scaleY: 1.2 },
                { translateX: 4 },
                { scale: 2 },
            ],
        });
    });

    it("lowers scale, translate, and rotate inside keyframes and transitions", () => {
        const lowered = lowerRn(
            configWith(
                {
                    transition: transition(
                        tween("translate", numeric(200, "ms")),
                        tween("rotate", numeric(150, "ms")),
                        tween("scale", numeric(100, "ms")),
                    ),
                    animation: animation({
                        name: "popIn",
                        duration: numeric(180, "ms"),
                    }),
                },
                {
                    keyframes: {
                        popIn: {
                            from: {
                                translate: literal("0px 6px"),
                                scale: unitless(0.94),
                                opacity: unitless(0),
                            },
                            to: {
                                translate: literal("0px 0px"),
                                scale: unitless(1),
                                opacity: unitless(1),
                            },
                        },
                    },
                },
            ),
        );
        expect(lowered.diagnostics).toEqual([]);
        const selected = selectWithTransitions(lowered.components.box!, {}, {});

        expect(selected.transitions[""]?.map((t) => t.property)).toEqual([
            "transform",
            "transform",
            "transform",
        ]);

        expect(selected.animations[""]?.frames).toEqual([
            {
                offset: 0,
                style: {
                    opacity: 0,
                    transform: [
                        { translateX: 0 },
                        { translateY: 6 },
                        { scale: 0.94 },
                    ],
                },
            },
            {
                offset: 1,
                style: {
                    opacity: 1,
                    transform: [
                        { translateX: 0 },
                        { translateY: 0 },
                        { scale: 1 },
                    ],
                },
            },
        ]);
    });

    it("skips CSS var() transformOrigin values without emitting invalid RN strings", () => {
        const lowered = lowerRn(
            configWith({
                transformOrigin: literal("var(--transform-origin)"),
                scale: unitless(1),
            }),
        );
        const selected = selectWithTransitions(lowered.components.box!, {}, {});

        expect(selected.styles[""]?.transformOrigin).toBeUndefined();
        expect(selected.styles[""]?.transform).toEqual([{ scale: 1 }]);
    });

    it("normalizes 1-value translate, rem units, axis rotate, and resolves keyframe tokens before composing", () => {
        const config = configWith(
            {
                translate: literal("1rem"),
                rotate: literal("y 180deg"),
                animation: animation({
                    name: "tokenPop",
                    duration: numeric(180, "ms"),
                }),
            },
            {
                tokens: {
                    spacing: {
                        "4": px(16),
                    },
                },
                keyframes: {
                    tokenPop: {
                        from: {
                            translate: literal("0px 16px"),
                            rotate: literal("0"),
                        },
                        to: {
                            translate: alias("tokens", "spacing", "4"),
                            rotate: literal("0.25turn"),
                        },
                    },
                },
            },
        );
        const lowered = lowerRn(config);
        const resolved = resolve(
            lowered.components,
            resolveTheme(config, { scheme: "light" }),
        );
        const selected = selectWithTransitions(resolved.box!, {}, {});

        expect(selected.styles[""]?.transform).toEqual([
            { translateX: 16 },
            { translateY: 0 },
            { rotateY: "180deg" },
        ]);

        // Both keyframe stops have identical transform array shape (translateX, translateY, rotate)
        // so RN's keyframe channel interpolator can animate them.
        expect(selected.animations[""]?.frames).toEqual([
            {
                offset: 0,
                style: {
                    transform: [
                        { translateX: 0 },
                        { translateY: 16 },
                        { rotate: "0deg" },
                    ],
                },
            },
            {
                offset: 1,
                style: {
                    transform: [
                        { translateX: 16 },
                        { translateY: 0 },
                        { rotate: "90deg" },
                    ],
                },
            },
        ]);
    });

    it("preserves base translate and aligns transform indices when keyframes animate only scale", () => {
        const config = configWith(
            {
                translate: px(12),
                animation: animation({
                    name: "pulseScale",
                    duration: numeric(200, "ms"),
                }),
            },
            {
                keyframes: {
                    pulseScale: {
                        from: { scale: unitless(0.8) },
                        to: { scale: unitless(1) },
                    },
                },
            },
        );
        const lowered = lowerRn(config);
        const resolved = resolve(
            lowered.components,
            resolveTheme(config, { scheme: "light" }),
        );
        const selected = selectWithTransitions(resolved.box!, {}, {});

        expect(selected.styles[""]?.transform).toEqual([
            { translateX: 12 },
            { translateY: 0 },
            { scale: 1 },
        ]);
        expect(selected.animations[""]?.frames).toEqual([
            {
                offset: 0,
                style: {
                    transform: [
                        { translateX: 12 },
                        { translateY: 0 },
                        { scale: 0.8 },
                    ],
                },
            },
            {
                offset: 1,
                style: {
                    transform: [
                        { translateX: 12 },
                        { translateY: 0 },
                        { scale: 1 },
                    ],
                },
            },
        ]);
    });

    it("expands 1-axis base/frame scale to scaleX/scaleY when any stop uses 2-axis scale", () => {
        const config = configWith(
            {
                scale: unitless(1),
                animation: animation({
                    name: "stretchX",
                    duration: numeric(200, "ms"),
                }),
            },
            {
                keyframes: {
                    stretchX: {
                        from: { scale: literal("0.8 1") },
                        to: { scale: unitless(1) },
                    },
                },
            },
        );
        const lowered = lowerRn(config);
        const resolved = resolve(
            lowered.components,
            resolveTheme(config, { scheme: "light" }),
        );
        const selected = selectWithTransitions(resolved.box!, {}, {});

        expect(selected.styles[""]?.transform).toEqual([
            { scaleX: 1 },
            { scaleY: 1 },
        ]);
        expect(selected.animations[""]?.frames).toEqual([
            {
                offset: 0,
                style: {
                    transform: [{ scaleX: 0.8 }, { scaleY: 1 }],
                },
            },
            {
                offset: 1,
                style: {
                    transform: [{ scaleX: 1 }, { scaleY: 1 }],
                },
            },
        ]);
    });

    it("aligns frame-only transforms when base has no transform", () => {
        const config = configWith(
            {
                animation: animation({
                    name: "enter",
                    duration: numeric(200, "ms"),
                }),
            },
            {
                keyframes: {
                    enter: {
                        from: { translate: px(12), scale: unitless(0.8) },
                        to: { scale: unitless(1) },
                    },
                },
            },
        );
        const lowered = lowerRn(config);
        const resolved = resolve(
            lowered.components,
            resolveTheme(config, { scheme: "light" }),
        );
        const selected = selectWithTransitions(resolved.box!, {}, {});

        expect(selected.styles[""]?.transform).toEqual([
            { translateX: 0 },
            { translateY: 0 },
            { scale: 1 },
        ]);
        expect(selected.animations[""]?.frames).toEqual([
            {
                offset: 0,
                style: {
                    transform: [
                        { translateX: 12 },
                        { translateY: 0 },
                        { scale: 0.8 },
                    ],
                },
            },
            {
                offset: 1,
                style: {
                    transform: [
                        { translateX: 0 },
                        { translateY: 0 },
                        { scale: 1 },
                    ],
                },
            },
        ]);
        const ch = channels(
            selected.animations[""]!.frames,
            selected.styles[""]!,
        );
        expect(ch.map((c) => c.step)).toEqual([
            [0, "translateX"],
            [1, "translateY"],
            [2, "scale"],
        ]);
    });

    it("replaces none base/frame individual transforms with identity ops so indices stay aligned", () => {
        const config = configWith(
            {
                translate: literal("none"),
                scale: unitless(1),
                animation: animation({
                    name: "slideIn",
                    duration: numeric(200, "ms"),
                }),
            },
            {
                keyframes: {
                    slideIn: {
                        from: { translate: px(12) },
                        to: { translate: literal("none") },
                    },
                },
            },
        );
        const lowered = lowerRn(config);
        const resolved = resolve(
            lowered.components,
            resolveTheme(config, { scheme: "light" }),
        );
        const selected = selectWithTransitions(resolved.box!, {}, {});

        expect(selected.styles[""]?.transform).toEqual([
            { translateX: 0 },
            { translateY: 0 },
            { scale: 1 },
        ]);
        expect(selected.animations[""]?.frames).toEqual([
            {
                offset: 0,
                style: {
                    transform: [
                        { translateX: 12 },
                        { translateY: 0 },
                        { scale: 1 },
                    ],
                },
            },
            {
                offset: 1,
                style: {
                    transform: [
                        { translateX: 0 },
                        { translateY: 0 },
                        { scale: 1 },
                    ],
                },
            },
        ]);
    });

    it("preserves base orientation at implicit endpoints when base and frame rotate use different axes", () => {
        const config = configWith(
            {
                translate: px(16),
                rotate: literal("y 180deg"),
                animation: animation({
                    name: "spinTo90",
                    duration: numeric(200, "ms"),
                }),
            },
            {
                keyframes: {
                    spinTo90: {
                        to: { rotate: literal("90deg") },
                    },
                },
            },
        );
        const lowered = lowerRn(config);
        const resolved = resolve(
            lowered.components,
            resolveTheme(config, { scheme: "light" }),
        );
        const selected = selectWithTransitions(resolved.box!, {}, {});

        expect(selected.styles[""]?.transform).toEqual([
            { translateX: 16 },
            { translateY: 0 },
            { rotateY: "180deg" },
            { rotate: "0deg" },
        ]);
        expect(selected.animations[""]?.frames).toEqual([
            {
                offset: 0,
                style: {
                    transform: [
                        { translateX: 16 },
                        { translateY: 0 },
                        { rotateY: "180deg" },
                        { rotate: "0deg" },
                    ],
                },
            },
            {
                offset: 1,
                style: {
                    transform: [
                        { translateX: 16 },
                        { translateY: 0 },
                        { rotateY: "0deg" },
                        { rotate: "90deg" },
                    ],
                },
            },
        ]);

        const baseStyle = selected.styles[""]!;
        const ch = channels(selected.animations[""]!.frames, baseStyle);
        expect(ch.map((c) => [c.step, c.outputRange])).toEqual([
            [
                [0, "translateX"],
                [16, 16],
            ],
            [
                [1, "translateY"],
                [0, 0],
            ],
            [
                [2, "rotateY"],
                ["180deg", "0deg"],
            ],
            [
                [3, "rotate"],
                ["0deg", "90deg"],
            ],
        ]);

        const merged = (baseStyle.transform as Record<string, unknown>[]).map(
            (op) => ({ ...op }),
        );
        for (const c of ch) {
            if (c.step) {
                const [index, name] = c.step;
                merged[index] = { [name]: c.outputRange };
            }
        }
        expect(merged.every((op) => Object.keys(op).length === 1)).toBe(true);
        expect(merged.map((op) => Object.keys(op)[0])).toEqual([
            "translateX",
            "translateY",
            "rotateY",
            "rotate",
        ]);
    });

    it("normalizes equivalent Z-axis rotate forms so implicit endpoints keep the base angle", () => {
        const config = configWith(
            {
                rotate: literal("z 45deg"),
                animation: animation({
                    name: "turnTo90",
                    duration: numeric(200, "ms"),
                }),
            },
            {
                keyframes: {
                    turnTo90: {
                        to: { rotate: literal("90deg") },
                    },
                },
            },
        );
        const lowered = lowerRn(config);
        const resolved = resolve(
            lowered.components,
            resolveTheme(config, { scheme: "light" }),
        );
        const selected = selectWithTransitions(resolved.box!, {}, {});

        const baseStyle = selected.styles[""]!;
        expect(baseStyle.transform).toEqual([{ rotate: "45deg" }]);
        const ch = channels(selected.animations[""]!.frames, baseStyle);
        expect(ch.map((c) => [c.step, c.outputRange])).toEqual([
            [
                [0, "rotate"],
                ["45deg", "90deg"],
            ],
        ]);
    });
});
