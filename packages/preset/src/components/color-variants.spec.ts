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
import { createTree } from "./tree";

const GROUPS = ["primary", "secondary", "tertiary", "brand"];

describe.each([
    ["checkbox", "color", createCheckbox, "primary"],
    ["radio", "color", createRadio, "primary"],
    ["switchControl", "color", createSwitch, "primary"],
    ["chip", "selectedColor", createChip, "secondary"],
    ["inputChip", "selectedColor", createInputChip, "secondary"],
    ["textField", "focusColor", createTextField, "primary"],
    ["textArea", "focusColor", createTextArea, "primary"],
    ["tagsInput", "focusColor", createTagsInput, "primary"],
    ["numberField", "focusColor", createNumberField, "primary"],
    ["codeField", "focusColor", createCodeField, "primary"],
    ["fileUpload", "dragColor", createFileUpload, "primary"],
    ["select", "focusColor", createSelect, "primary"],
    ["autocomplete", "focusColor", createAutocomplete, "primary"],
    ["listItem", "selectedColor", createListItem, "secondary"],
    ["menu", "selectedColor", createMenu, "secondary"],
    ["tabs", "color", createTabs, "primary"],
    ["slider", "color", createSlider, "primary"],
    ["linearProgress", "color", createLinearProgress, "primary"],
    ["circularProgress", "color", createCircularProgress, "primary"],
    ["navigationBar", "color", createNavigationBar, "secondary"],
    ["navigationRail", "color", createNavigationRail, "secondary"],
    ["tree", "selectedColor", createTree, "secondary"],
] as const)("%s %s", (_, variant, create, defaultGroup) => {
    const spec = (create as (groups: string[]) => SlottedComponentSpec)(GROUPS);

    it("has a color variant per group, defaulting to its base group", () => {
        expect(Object.keys(spec.recipe.variants?.[variant] ?? {})).toEqual(
            GROUPS,
        );
        expect(spec.recipe.defaultVariants?.[variant]).toBe(defaultGroup);
    });

    it("leaves its default group to the tokens and reads other groups' roles", () => {
        const variants = spec.recipe.variants?.[variant] ?? {};
        // No styles in any slot (`{}` or `{ root: {} }` alike).
        expect(
            Object.values(variants[defaultGroup] ?? {}).flatMap((slot) =>
                Object.keys(slot as object),
            ),
        ).toEqual([]);
        for (const group of GROUPS.filter((g) => g !== defaultGroup)) {
            const serialized = JSON.stringify([
                variants[group],
                spec.recipe.compoundVariants?.filter(
                    (c) => c.match[variant] === group,
                ),
            ]);
            expect(serialized).toContain(`"${group}`);
            for (const other of GROUPS.filter((g) => g !== group)) {
                expect(serialized).not.toContain(`"${other}`);
            }
        }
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
