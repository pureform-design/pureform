import { describe, expect, it } from "vitest";

import { snackbarPlacementStyle } from "./layout";

describe("snackbarPlacementStyle", () => {
    it("returns undefined when no placement is provided", () => {
        expect(snackbarPlacementStyle(undefined, "ltr")).toBeUndefined();
    });

    it("positions top and bottom centered snackbars without using transform", () => {
        const top = snackbarPlacementStyle("top", "ltr");
        expect(top).toEqual({
            position: "fixed",
            top: "16px",
            left: "16px",
            right: "16px",
            marginInline: "auto",
            width: "fit-content",
        });
        expect(top).not.toHaveProperty("transform");

        expect(snackbarPlacementStyle("bottom", "ltr")).toEqual({
            position: "fixed",
            bottom: "16px",
            left: "16px",
            right: "16px",
            marginInline: "auto",
            width: "fit-content",
        });
    });

    it("maps start and end edges according to writing direction", () => {
        expect(snackbarPlacementStyle("top-start", "ltr")).toMatchObject({
            position: "fixed",
            top: "16px",
            left: "16px",
        });
        expect(snackbarPlacementStyle("top-end", "ltr")).toMatchObject({
            position: "fixed",
            top: "16px",
            right: "16px",
        });
        expect(snackbarPlacementStyle("bottom-start", "rtl")).toMatchObject({
            position: "fixed",
            bottom: "16px",
            right: "16px",
        });
        expect(snackbarPlacementStyle("bottom-end", "rtl")).toMatchObject({
            position: "fixed",
            bottom: "16px",
            left: "16px",
        });
    });
});
