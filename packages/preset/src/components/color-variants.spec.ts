import type { SlottedComponentSpec } from "@pureform/core/types";
import { describe, expect, it } from "vitest";

import { createAutocomplete } from "./autocomplete";
import { createCheckbox } from "./checkbox";
import { createChip } from "./chip";
import { createCodeField } from "./code-field";
import { createFileUpload } from "./file-upload";
import { createInputChip } from "./input-chip";
import { createListItem } from "./list-item";
import { createMenu } from "./menu";
import { createNavigationBar } from "./navigation-bar";
import { createNavigationRail } from "./navigation-rail";
import { createNumberField } from "./number-field";
import { createCircularProgress, createLinearProgress } from "./progress";
import { createRadio } from "./radio";
import { createSelect } from "./select";
import { createSlider } from "./slider";
import { createSupportingText } from "./supporting-text";
import { createSwitch } from "./switch";
import { createTabs } from "./tabs";
import { createTagsInput } from "./tags-input";
import { createTextArea } from "./text-area";
import { createTextField } from "./text-field";

const GROUPS = ["primary", "tertiary", "brand"];

describe.each([
    ["checkbox", "color", createCheckbox],
    ["radio", "color", createRadio],
    ["switchControl", "color", createSwitch],
    ["chip", "selectedColor", createChip],
    ["inputChip", "selectedColor", createInputChip],
    ["textField", "focusColor", createTextField],
    ["textArea", "focusColor", createTextArea],
    ["tagsInput", "focusColor", createTagsInput],
    ["numberField", "focusColor", createNumberField],
    ["codeField", "focusColor", createCodeField],
    ["fileUpload", "dragColor", createFileUpload],
    ["select", "focusColor", createSelect],
    ["autocomplete", "focusColor", createAutocomplete],
    ["listItem", "selectedColor", createListItem],
    ["menu", "selectedColor", createMenu],
    ["tabs", "color", createTabs],
    ["slider", "color", createSlider],
    ["linearProgress", "color", createLinearProgress],
    ["circularProgress", "color", createCircularProgress],
    ["navigationBar", "color", createNavigationBar],
    ["navigationRail", "color", createNavigationRail],
] as const)("%s %s", (_, variant, create) => {
    const spec = (create as (groups: string[]) => SlottedComponentSpec)(GROUPS);

    it("has a color variant per group, defaulting to primary", () => {
        expect(Object.keys(spec.recipe.variants?.[variant] ?? {})).toEqual(
            GROUPS,
        );
        expect(spec.recipe.defaultVariants?.[variant]).toBe("primary");
    });

    it("leaves primary to the tokens and reads other groups' roles", () => {
        const variants = spec.recipe.variants?.[variant] ?? {};
        // No styles in any slot (`{}` or `{ root: {} }` alike).
        expect(
            Object.values(variants.primary ?? {}).flatMap((slot) =>
                Object.keys(slot as object),
            ),
        ).toEqual([]);
        const brand = JSON.stringify([
            variants.brand,
            spec.recipe.compoundVariants?.filter(
                (c) => c.match[variant] === "brand",
            ),
        ]);
        expect(brand).toContain('"brand');
        expect(brand).not.toContain('"tertiary');
    });
});

describe("supportingText tone", () => {
    it("has neutral, error, and a tone per group", () => {
        const spec = createSupportingText(GROUPS);
        expect(Object.keys(spec.recipe.variants?.tone ?? {})).toEqual([
            "neutral",
            "error",
            ...GROUPS,
        ]);
    });
});
