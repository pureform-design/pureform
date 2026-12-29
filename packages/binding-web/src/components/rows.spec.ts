import {
    listItemPosition,
    listItemVariants,
    listSelection,
    tilePosition,
} from "@pureform/binding-core";
import { menuGrouped, menuSelection } from "@pureform/binding-core";
import { flattenEntries } from "@pureform/binding-core";
import type { CollectionEntry } from "@pureform/binding-core";
import { describe, expect, it } from "vitest";

import { listItemSelection } from "../index";
import { menuItemMachineProps } from "../index";

describe("list", () => {
    it("places each item among a segmented list's tiles", () => {
        expect(listItemPosition(0, 1, true)).toBe("single");
        expect([0, 1, 2].map((i) => listItemPosition(i, 3, true))).toEqual([
            "first",
            "middle",
            "last",
        ]);
        expect(listItemPosition(1, 3, false)).toBe("none");
    });

    it("places a tile in any run of tiles", () => {
        expect([0, 1, 2, 3].map((i) => tilePosition(i, 4))).toEqual([
            "first",
            "middle",
            "middle",
            "last",
        ]);
        expect(tilePosition(0, 1)).toBe("single");
    });

    it("selects its variant, and gives its items its leading type", () => {
        expect(listSelection({ variant: "segmented" })).toEqual({
            variant: "segmented",
            tokens: undefined,
        });
        const item = listItemVariants(
            { leadingType: "avatar" },
            { position: "first" },
        );
        expect(item.leadingType).toBe("avatar");
        expect(item.position).toBe("first");
        expect(listItemSelection(item, "div")).toMatchObject({
            leadingType: "avatar",
            position: "first",
        });
    });
});

describe("menu", () => {
    it("is grouped when given groups, unless told", () => {
        expect(menuGrouped([])).toBeUndefined();
        expect(menuGrouped([{ kind: "group", id: "a", items: [] }])).toBe(true);
        expect(
            menuGrouped([{ kind: "group", id: "a", items: [] }], false),
        ).toBe(false);
        expect(menuSelection({ vibrant: true })).toMatchObject({
            vibrant: true,
        });
    });

    it("takes a toggleable item's props from Zag's option item", () => {
        const api = {
            getItemProps: (item: object) => ({ kind: "item", ...item }),
            getOptionItemProps: (item: object) => ({ kind: "option", ...item }),
        };
        expect(menuItemMachineProps(api, { value: "cut" })).toMatchObject({
            kind: "item",
            value: "cut",
        });
        expect(
            menuItemMachineProps(api, { value: "grid", type: "checkbox" }),
        ).toMatchObject({ kind: "option", type: "checkbox", checked: false });
    });
});

describe("select", () => {
    it("flattens entry groups and separators in order, propagating group disabled", () => {
        interface Option {
            readonly value: string;
            readonly label: string;
            readonly disabled?: boolean | undefined;
        }
        const entries: readonly CollectionEntry<Option, string>[] = [
            { value: "a", label: "A" },
            { kind: "separator" },
            {
                kind: "group",
                label: "Fruit",
                disabled: true,
                items: [
                    { value: "x", label: "X" },
                    { value: "z", label: "Z" },
                ],
            },
        ];
        expect(
            flattenEntries(entries).map((i) => [i.value, i.disabled]),
        ).toEqual([
            ["a", undefined],
            ["x", true],
            ["z", true],
        ]);
    });
});
