import { describe, expect, it } from "vitest";

import { resolveNativeSpring } from "./flip";

describe("react-native flip helpers", () => {
    it("reads spring role tokens from theme values and falls back to M3 Expressive defaults", () => {
        expect(
            resolveNativeSpring(
                {
                    "springs.spatialFast.stiffness": 1500,
                    "springs.spatialFast.damping": 0.85,
                    "springs.spatialFast.mass": 1,
                },
                "spatialFast",
            ),
        ).toEqual({
            type: "spring",
            stiffness: 1500,
            damping: 0.85,
            mass: 1,
        });

        expect(resolveNativeSpring({}, "spatialDefault")).toEqual({
            type: "spring",
            stiffness: 700,
            damping: 0.9,
            mass: 1,
        });
    });
});
