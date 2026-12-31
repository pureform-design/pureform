import {
    animation,
    animations,
    literal,
    none,
    numeric,
    px,
    transform,
    transition,
    translateX,
    translateY,
    tween,
    unitless,
    when,
} from "@pureform/core/ast";
import type { CoreConfig } from "@pureform/core/types";
import { describe, expect, it } from "vitest";

import type { LowerCtx } from "./context";
import { compileStyleMap } from "./style-map";

const makeCtx = (
    keyframes: NonNullable<CoreConfig["keyframes"]>,
): LowerCtx => ({
    config: { tokens: {}, semanticTokens: {}, components: {}, keyframes },
    prefix: undefined,
    target: "css",
    tokenRef: (ref) => `var(--${ref.replaceAll(".", "-")})`,
});

describe("automatic will-change inference", () => {
    it("infers composited properties from parallel keyframe animations", () => {
        const ctx = makeCtx({
            growIn: {
                from: { scale: unitless(0.8) },
                to: { scale: unitless(1) },
            },
            fadeIn: {
                from: { opacity: unitless(0) },
                to: { opacity: unitless(1) },
            },
        });

        const out = compileStyleMap(
            {
                animation: animations(
                    animation({ name: "growIn", duration: numeric(200, "ms") }),
                    animation({ name: "fadeIn", duration: numeric(150, "ms") }),
                ),
            },
            ctx,
        );

        expect(out.willChange).toBe("opacity, scale");
    });

    it("ignores non-composited properties and constant hold keyframes", () => {
        const ctx = makeCtx({
            hold: {
                from: { opacity: unitless(1) },
                to: { opacity: unitless(1) },
            },
            clipReveal: {
                from: { clipPath: literal("inset(0 0 0 100%)") },
                to: { clipPath: literal("inset(0 0 0 0)") },
            },
            widthGrow: {
                from: { width: px(0) },
                to: { width: px(200) },
            },
        });

        expect(
            compileStyleMap(
                {
                    animation: animation({
                        name: "hold",
                        duration: numeric(200, "ms"),
                    }),
                },
                ctx,
            ).willChange,
        ).toBeUndefined();

        expect(
            compileStyleMap(
                {
                    animation: animation({
                        name: "clipReveal",
                        duration: numeric(200, "ms"),
                    }),
                },
                ctx,
            ).willChange,
        ).toBeUndefined();

        expect(
            compileStyleMap(
                {
                    animation: animation({
                        name: "widthGrow",
                        duration: numeric(200, "ms"),
                    }),
                },
                ctx,
            ).willChange,
        ).toBeUndefined();
    });

    it("narrows or resets will-change under reducedMotion and collapses identical rtl branches", () => {
        const ctx = makeCtx({
            slideIn: {
                from: { transform: transform(translateX(px(24))) },
                to: { transform: transform(translateX(px(0))) },
            },
            slideInRtl: {
                from: { transform: transform(translateX(px(-24))) },
                to: { transform: transform(translateX(px(0))) },
            },
            fadeIn: {
                from: { opacity: unitless(0) },
                to: { opacity: unitless(1) },
            },
            riseIn: {
                from: { transform: transform(translateY(px(8))) },
                to: { transform: transform(translateY(px(0))) },
            },
        });

        const slide = compileStyleMap(
            {
                animation: when()
                    .on(
                        "rtl",
                        animations(
                            animation({
                                name: "slideInRtl",
                                duration: numeric(200, "ms"),
                            }),
                            animation({
                                name: "fadeIn",
                                duration: numeric(150, "ms"),
                            }),
                        ),
                    )
                    .on(
                        "reducedMotion",
                        animation({
                            name: "fadeIn",
                            duration: numeric(150, "ms"),
                        }),
                    )
                    .else(
                        animations(
                            animation({
                                name: "slideIn",
                                duration: numeric(200, "ms"),
                            }),
                            animation({
                                name: "fadeIn",
                                duration: numeric(150, "ms"),
                            }),
                        ),
                    ),
            },
            ctx,
        );

        expect(slide.willChange).toEqual({
            base: "transform, opacity",
            "@media (prefers-reduced-motion: reduce)": "opacity",
        });

        const rise = compileStyleMap(
            {
                animation: when(
                    "reducedMotion",
                    none,
                    animation({
                        name: "riseIn",
                        duration: numeric(150, "ms"),
                    }),
                ),
            },
            ctx,
        );

        expect(rise.willChange).toEqual({
            base: "transform",
            "@media (prefers-reduced-motion: reduce)": "auto",
        });
    });

    it("does not infer will-change on resting transition declarations", () => {
        const ctx = makeCtx({});
        const out = compileStyleMap(
            {
                transition: transition(
                    tween("transform", numeric(200, "ms")),
                    tween("opacity", numeric(150, "ms")),
                ),
            },
            ctx,
        );

        expect(out.willChange).toBeUndefined();
    });

    it("recurses into nested alongside animations and preserves later base-restoring branches", () => {
        const ctx = makeCtx({
            slideIn: {
                from: { transform: transform(translateX(px(24))) },
                to: { transform: transform(translateX(px(0))) },
            },
            fadeIn: {
                from: { opacity: unitless(0) },
                to: { opacity: unitless(1) },
            },
            growIn: {
                from: { scale: unitless(0.9) },
                to: { scale: unitless(1) },
            },
        });

        const nested = compileStyleMap(
            {
                animation: animations(
                    animation({
                        name: "slideIn",
                        duration: numeric(200, "ms"),
                    }),
                    animations(
                        animation({
                            name: "fadeIn",
                            duration: numeric(150, "ms"),
                        }),
                        animation({
                            name: "growIn",
                            duration: numeric(150, "ms"),
                        }),
                    ),
                ),
            },
            ctx,
        );
        expect(nested.willChange).toBe("transform, opacity, scale");

        const cascading = compileStyleMap(
            {
                animation: when()
                    .on(
                        "hover",
                        animation({
                            name: "fadeIn",
                            duration: numeric(150, "ms"),
                        }),
                    )
                    .on(
                        ["hover", "pressed"],
                        animation({
                            name: "slideIn",
                            duration: numeric(200, "ms"),
                        }),
                    )
                    .else(
                        animation({
                            name: "slideIn",
                            duration: numeric(200, "ms"),
                        }),
                    ),
            },
            ctx,
        );
        expect(cascading.willChange).toEqual({
            base: "transform",
            "&:is(:hover, [data-pf-hover])": {
                base: "opacity",
                "&:is(:active, [data-pf-active])": "transform",
            },
        });
    });
});
