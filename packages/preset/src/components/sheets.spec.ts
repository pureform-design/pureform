import { compilePreset } from "@pureform/panda-adapter";
import { describe, expect, it } from "vitest";

import { configWith } from "../__fixtures__/config";
import { pureform } from "../pureform";
import { bottomSheet } from "./bottom-sheet";
import { dragHandle } from "./drag-handle";
import { overlayMotion } from "./overlay";
import {
    BOTTOM_SHEET_MOTION,
    SHEET_KEYFRAMES,
    SIDE_SHEET_MOTION,
    SIDE_SHEET_START_MOTION,
} from "./sheet";
import { sideSheet } from "./side-sheet";

describe.each([
    ["bottomSheet", bottomSheet],
    ["sideSheet", sideSheet],
    ["dragHandle", dragHandle],
] as const)("%s", (name, spec) => {
    it("validates against a full pureform config", () => {
        expect(() => configWith(spec)).not.toThrow();
    });

    it("compiles to a stable Panda slot recipe", () => {
        expect(
            compilePreset(configWith(spec)).theme?.slotRecipes?.[name],
        ).toMatchSnapshot();
    });

    it("adds no compound variants", () => {
        expect(spec.recipe.compoundVariants ?? []).toEqual([]);
    });
});

const json = (value: unknown) => JSON.stringify(value);

describe("bottomSheet", () => {
    it("has a drag handle over its content", () => {
        expect(bottomSheet.slots).toEqual(["root", "dragHandle", "content"]);
        expect(bottomSheet.structure).toEqual({
            root: ["dragHandle", "content"],
        });
    });

    it("rounds only its top corners, from the theme's extra-large role", () => {
        const root = bottomSheet.recipe.base!.root as Record<string, unknown>;
        expect(json(root.borderStartStartRadius)).toBe(
            json(root.borderStartEndRadius),
        );
        expect(json(root.borderStartStartRadius)).toContain("bottomSheet");
        expect(json(root.borderEndStartRadius)).toBe(
            json(root.borderEndEndRadius),
        );
        expect(json(root.borderEndStartRadius)).not.toContain("bottomSheet");
    });

    it("stacks a modal sheet at the dialog layer and a standard one at the raised layer", () => {
        const modal = bottomSheet.recipe.variants!.modal!;
        expect(json(modal.true)).toContain("dialog");
        expect(json(modal.false)).toContain("raised");
        expect(bottomSheet.recipe.defaultVariants).toEqual({
            modal: "true",
            dragHandle: "true",
            scrollable: "true",
        });
    });

    it("pads the top of its content without a drag handle", () => {
        const dragHandle = bottomSheet.recipe.variants!.dragHandle!;
        expect(json(dragHandle.false)).toContain("contentPaddingStart");
        expect(json(dragHandle.true)).toBe("{}");
    });
});

describe("sideSheet", () => {
    it("has a header with a back button, headline and close button, content, and actions", () => {
        expect(sideSheet.slots).toEqual([
            "root",
            "header",
            "backButton",
            "headline",
            "closeTrigger",
            "content",
            "actions",
        ]);
        expect(sideSheet.structure).toEqual({
            root: ["header", "content", "actions"],
            header: ["backButton", "headline", "closeTrigger"],
        });
    });

    it("rounds a modal sheet's inner corners (start on end edge, end on start edge) and lifts it on the low container; a standard one is square", () => {
        const root = sideSheet.recipe.base!.root as Record<string, unknown>;
        expect(root).not.toHaveProperty("borderStartStartRadius");
        const modal = sideSheet.recipe.variants!.modal!.true!.root as Record<
            string,
            unknown
        >;
        expect(json(modal.borderStartStartRadius)).toBe(
            json(modal.borderEndStartRadius),
        );
        expect(json(modal.borderStartEndRadius)).toBe(
            json(modal.borderEndEndRadius),
        );
        expect(json(modal.borderStartStartRadius)).toContain("start");
        expect(json(modal.borderStartEndRadius)).toContain("start");
        expect(json(modal.tokens)).toContain("surfaceContainerLow");
        expect(json(sideSheet.recipe.variants!.side!.start)).toContain("start");
        expect(sideSheet.recipe.defaultVariants).toEqual({
            modal: "true",
            coplanar: "false",
            side: "end",
            scrollable: "true",
        });
    });

    it("puts a coplanar sheet on the page's own layer", () => {
        // The flag blends the modal's layer to the page's own.
        expect(json(sideSheet.recipe.variants!.coplanar!.true)).toContain(
            "coplanar",
        );
        expect(json(sideSheet.recipe.base.root!.zIndex)).toContain("base");
    });
});

describe("dragHandle", () => {
    it("stands its pill up when vertical", () => {
        const vertical = dragHandle.recipe.variants!.orientation!.vertical!
            .handle as Record<string, unknown>;
        expect(json(vertical.width)).toContain("thickness");
        expect(json(vertical.height)).toContain("verticalLength");
    });
});

describe("sheet motion", () => {
    it("adds its keyframes to the config, and slides the side sheet the other way under rtl or from the start edge", () => {
        const keyframes = pureform().keyframes ?? {};
        for (const name of Object.keys(SHEET_KEYFRAMES)) {
            expect(keyframes).toHaveProperty(name);
        }
        const end = json(sideSheet.recipe.variants!.side!.end!.root);
        expect(end).toContain("sideSheetInRtl");
        expect(end).toContain("reducedMotion");
        const start = json(sideSheet.recipe.variants!.side!.start!.root);
        expect(start).toContain("sideSheetInRtl");
        expect(start).toContain("sideSheetIn");
    });

    it("are overlay motions, fading with the other overlays under reduced motion", () => {
        expect(sideSheet.recipe.variants!.side!.end!.root!.rawRules).toEqual(
            overlayMotion(SIDE_SHEET_MOTION).rawRules,
        );
        expect(sideSheet.recipe.variants!.side!.start!.root!.rawRules).toEqual(
            overlayMotion(SIDE_SHEET_START_MOTION).rawRules,
        );
        expect(bottomSheet.recipe.base!.root!.rawRules).toEqual(
            overlayMotion(BOTTOM_SHEET_MOTION).rawRules,
        );
        const bottom = json(bottomSheet.recipe.base!.root);
        expect(bottom).toContain("overlayFadeIn");
        expect(bottom).not.toContain("sheetFade");
        expect(Object.keys(SHEET_KEYFRAMES)).not.toContain("sheetFadeIn");
    });

    it("slides on spatial springs, fades on the fast effects spring, and settles after a drag on a spring", () => {
        for (const motion of [
            BOTTOM_SHEET_MOTION,
            SIDE_SHEET_MOTION,
            SIDE_SHEET_START_MOTION,
        ]) {
            expect(motion.enter.spring).toBe("spatialDefault");
            expect(motion.exit.spring).toBe("effectsFast");
            expect(motion.enter.fade).toEqual({ spring: "effectsFast" });
            expect(motion.exit.fade).toEqual({ spring: "effectsFast" });
        }
        for (const stops of Object.values(SHEET_KEYFRAMES)) {
            for (const stop of Object.values(stops)) {
                expect(Object.keys(stop)).toEqual(["transform"]);
            }
        }
        const root = json(bottomSheet.recipe.base!.root!.transition);
        expect(root).toContain("translate");
        expect(root).toContain("spatialDefault");
        expect(root).toContain("reducedMotion");
    });
});
