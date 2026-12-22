// The pureform skeleton: a loading placeholder that mirrors the layout of content while it loads,
// then reveals the content once `loading` becomes false. Backed by `@pureform/machines/skeleton`.
//
//   <div class={root} data-state="loading" aria-busy="true">
//     <span class={placeholder} aria-hidden="true">
//       <span class={shimmer} aria-hidden="true" />
//     </span>
//     <div class={content} aria-hidden="true">...</div>
//   </div>
//
// Three shapes (`rectangle`, `text`, `circle`) draw their corners from the theme's radius roles
// (and `circle` stays round with 50%). Three animations (`pulse`, `shimmer`, `none`): `pulse`
// fades the placeholder, `shimmer` sweeps a highlight band across it (mirrored under RTL), and
// reduced motion drops both animations while keeping the placeholder visible.

import { typed } from "@pureform/core";
import {
    absolute,
    animation,
    column,
    flex,
    hidden,
    linearGradient,
    none,
    numeric,
    pct,
    px,
    relative,
    stop,
    transform,
    translateX,
    transparent,
    unitless,
    when,
} from "@pureform/core/ast";
import type { StyleMap } from "@pureform/core/ast";
import { easing, radius } from "@pureform/theme";

import { cornerKeyword } from "../corners";
import { circle, componentTokens, sys } from "./shared";

const pf = typed();

/** The keyframes the skeleton animates with; `pureform()` adds them to the config. */
export const SKELETON_KEYFRAMES: Record<string, Record<string, StyleMap>> = {
    skeletonPulse: {
        "0%": { opacity: unitless(1) },
        "50%": { opacity: unitless(0.4) },
        "100%": { opacity: unitless(1) },
    },
    skeletonShimmer: {
        from: {
            insetInlineStart: pct(0),
            transform: transform(translateX(pct(-100))),
        },
        to: {
            insetInlineStart: pct(100),
            transform: transform(translateX(pct(0))),
        },
    },
    skeletonShimmerRtl: {
        from: {
            insetInlineStart: pct(0),
            transform: transform(translateX(pct(100))),
        },
        to: {
            insetInlineStart: pct(100),
            transform: transform(translateX(pct(0))),
        },
    },
};

const { tokens, ref } = componentTokens("skeleton", {
    containerColor: sys("surfaceContainerHighest"),
    shimmerColor: sys("surfaceContainerLow"),
    height: px(48),
    textHeight: px(16),
    width: pct(100),
    circleSize: px(40),
    shimmerWidth: pct(100),
    pulseDuration: numeric(1500, "ms"),
    shimmerDuration: numeric(1600, "ms"),
});

const pulseAnimation = animation({
    name: "skeletonPulse",
    duration: ref("pulseDuration"),
    easing: easing("standard"),
    iterations: "infinite",
});

const shimmerAnimation = (name: "skeletonShimmer" | "skeletonShimmerRtl") =>
    animation({
        name,
        duration: ref("shimmerDuration"),
        easing: easing("linear"),
        iterations: "infinite",
    });

export const skeleton = pf.slotComponent({
    name: "skeleton",
    $meta: {
        description:
            "Loading placeholder with pulse, shimmer, or static animation and rectangle, text, or circle shapes, backed by `@pureform/machines/skeleton`.",
    },
    tokens,
    slots: ["root", "placeholder", "shimmer", "content"],
    structure: { root: ["placeholder", "content"], placeholder: ["shimmer"] },
    variants: {
        shape: ["rectangle", "text", "circle"],
        animation: ["pulse", "shimmer", "none"],
        loading: ["true", "false"],
    },
    recipe: () => ({
        base: {
            root: {
                position: relative,
                display: flex,
                flexDirection: column,
                overflow: hidden,
            },
            placeholder: {
                position: absolute,
                top: px(0),
                insetInlineStart: px(0),
                width: pct(100),
                height: pct(100),
                overflow: hidden,
                backgroundColor: ref("containerColor"),
                pointerEvents: none,
            },
            shimmer: {
                position: absolute,
                top: px(0),
                insetInlineStart: px(0),
                width: ref("shimmerWidth"),
                height: pct(100),
                backgroundImage: linearGradient(
                    [
                        stop(transparent, pct(0)),
                        stop(ref("shimmerColor"), pct(50)),
                        stop(transparent, pct(100)),
                    ],
                    numeric(90, "deg"),
                ),
                opacity: unitless(0),
                pointerEvents: none,
            },
            content: {
                display: flex,
                flexDirection: column,
                width: pct(100),
            },
        },
        variants: {
            shape: {
                rectangle: {
                    root: {
                        width: ref("width"),
                        minHeight: ref("height"),
                        borderRadius: radius("medium"),
                    },
                },
                text: {
                    root: {
                        width: ref("width"),
                        minHeight: ref("textHeight"),
                        borderRadius: radius("extraSmall"),
                    },
                },
                circle: {
                    root: {
                        width: ref("circleSize"),
                        height: ref("circleSize"),
                        borderRadius: circle,
                        cornerShape: cornerKeyword("round"),
                    },
                },
            },
            animation: {
                pulse: {
                    placeholder: {
                        animation: when("reducedMotion", none, pulseAnimation),
                    },
                },
                shimmer: {
                    shimmer: {
                        opacity: unitless(0.85),
                        animation: when(
                            "reducedMotion",
                            none,
                            when(
                                "rtl",
                                shimmerAnimation("skeletonShimmerRtl"),
                                shimmerAnimation("skeletonShimmer"),
                            ),
                        ),
                    },
                },
                none: {},
            },
            loading: {
                true: {
                    content: {
                        opacity: unitless(0),
                        pointerEvents: none,
                    },
                },
                false: {
                    placeholder: {
                        display: none,
                    },
                    content: {
                        opacity: unitless(1),
                    },
                },
            },
        },
        defaultVariants: {
            shape: "rectangle",
            animation: "pulse",
            loading: "true",
        },
    }),
});
