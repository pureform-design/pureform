import { describe, expect, it } from "vitest";

import {
    type CollectionEntry,
    filterEntries,
    flattenEntries,
    hasEntryGroups,
    isEntryGroup,
    isEntrySeparator,
    segmentEntries,
} from "./entries";

interface SampleItem {
    readonly value: string;
    readonly label: string;
    readonly disabled?: boolean | undefined;
}

describe("entries helpers", () => {
    const entries: readonly CollectionEntry<SampleItem, string>[] = [
        { kind: "separator", key: "leading" },
        { value: "cut", label: "Cut" },
        { value: "copy", label: "Copy" },
        { kind: "separator", key: "s1" },
        { kind: "separator", key: "s2" },
        {
            kind: "group",
            id: "edit",
            label: "Edit",
            items: [
                { value: "paste", label: "Paste" },
                { value: "delete", label: "Delete" },
            ],
        },
        {
            kind: "group",
            id: "empty",
            label: "Empty",
            items: [],
        },
        { kind: "separator", key: "s3" },
        {
            kind: "group",
            id: "locked",
            label: "Locked",
            disabled: true,
            items: [{ value: "archive", label: "Archive" }],
        },
        { kind: "separator", key: "trailing" },
    ];

    it("identifies separators, groups, and group presence", () => {
        expect(isEntrySeparator({ kind: "separator" })).toBe(true);
        expect(isEntryGroup({ kind: "group", id: "g", items: [] })).toBe(true);
        expect(isEntrySeparator({ value: "a", label: "A" })).toBe(false);
        expect(isEntryGroup({ value: "a", label: "A" })).toBe(false);
        expect(hasEntryGroups(entries)).toBe(true);
        expect(hasEntryGroups([{ value: "a", label: "A" }])).toBe(false);
        expect(hasEntryGroups(undefined)).toBe(false);
    });

    it("prunes empty groups and collapses leading, trailing, and adjacent separators", () => {
        const pruned = filterEntries(entries);
        expect(
            pruned.map((e) =>
                isEntrySeparator(e)
                    ? `sep:${e.key}`
                    : isEntryGroup(e)
                      ? `group:${e.id}`
                      : e.value,
            ),
        ).toEqual([
            "cut",
            "copy",
            "sep:s1",
            "group:edit",
            "sep:s3",
            "group:locked",
        ]);
    });

    it("filters items with a predicate and drops groups emptied by filtering", () => {
        const filtered = filterEntries(entries, (item) =>
            item.label.toLowerCase().includes("a"),
        );
        expect(
            filtered.map((e) =>
                isEntrySeparator(e)
                    ? `sep:${e.key}`
                    : isEntryGroup(e)
                      ? `group:${e.id}:${e.items.map((i) => i.value).join(",")}`
                      : e.value,
            ),
        ).toEqual(["group:edit:paste", "sep:s3", "group:locked:archive"]);
    });

    it("flattens visible leaf items in display order and propagates group.disabled", () => {
        const flat = flattenEntries(filterEntries(entries));
        expect(flat.map((i) => i.value)).toEqual([
            "cut",
            "copy",
            "paste",
            "delete",
            "archive",
        ]);
        expect(flat.find((i) => i.value === "archive")?.disabled).toBe(true);
        expect(flat.find((i) => i.value === "paste")?.disabled).toBeUndefined();
    });

    it("segments mixed entries into anonymous and explicit tiles for grouped surfaces", () => {
        const segments = segmentEntries(entries);
        expect(
            segments.map((s) =>
                isEntrySeparator(s)
                    ? `sep:${s.key}`
                    : `${s.anonymous ? "anon" : "group"}:${s.id}:${s.items.map((i) => i.value).join(",")}`,
            ),
        ).toEqual([
            "anon:__pf_run_0:cut,copy",
            "sep:s1",
            "group:edit:paste,delete",
            "sep:s3",
            "group:locked:archive",
        ]);
    });
});
