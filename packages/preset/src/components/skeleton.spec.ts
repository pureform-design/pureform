import { describe, expect, it } from "vitest";

import { pureform } from "../pureform";
import { SKELETON_KEYFRAMES, skeleton } from "./skeleton";

describe("skeleton preset", () => {
    it("is registered in pureform() with its keyframes", () => {
        const config = pureform();
        expect(config.components.skeleton).toBeDefined();
        expect(config.keyframes?.skeletonPulse).toBeDefined();
        expect(config.keyframes?.skeletonShimmer).toBeDefined();
        expect(config.keyframes?.skeletonShimmerRtl).toBeDefined();
    });

    it("exposes the four expected slots and three variant groups", () => {
        expect(skeleton.slots).toEqual([
            "root",
            "placeholder",
            "shimmer",
            "content",
        ]);
        expect(Object.keys(skeleton.recipe.variants ?? {})).toEqual([
            "shape",
            "animation",
            "loading",
        ]);
        expect(skeleton.recipe.defaultVariants).toEqual({
            shape: "rectangle",
            animation: "pulse",
            loading: "true",
        });
    });

    it("defines pulse, LTR shimmer, and RTL shimmer keyframes", () => {
        expect(Object.keys(SKELETON_KEYFRAMES)).toEqual([
            "skeletonPulse",
            "skeletonShimmer",
            "skeletonShimmerRtl",
        ]);
    });
});
