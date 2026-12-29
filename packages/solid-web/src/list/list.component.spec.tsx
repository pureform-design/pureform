import { testIds } from "@pureform/anatomy";
import { describe, expect, it } from "vitest";

import { List } from ".";
import { PureformProvider } from "..";
import { navigationRegistry } from "../__fixtures__/registry";
import { mount, settle } from "../testing/mount";

const withRegistry = (view: () => unknown) =>
    mount(() => (
        <PureformProvider registry={navigationRegistry()}>
            {view() as never}
        </PureformProvider>
    ));

const all = (id: string) => [
    ...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
];

describe("List, ready-made", () => {
    it("takes a function of each item in the item's keys", async () => {
        withRegistry(() => (
            <List
                items={[
                    { headline: "Inbox", value: "inbox" },
                    { headline: "Sent", value: "sent" },
                ]}
                class={{
                    item: ({ item }) => `row-${item.value}`,
                    root: "rows",
                }}
                // oxlint-disable-next-line solid/style-prop -- a part-keyed style record, not CSS properties
                style={{ item: ({ index }) => ({ opacity: index ? 0.5 : 1 }) }}
                slotProps={{ item: ({ index }) => ({ title: `row ${index}` }) }}
                unstyled={{ item: ({ index }) => index === 0 }}
            />
        ));
        await settle();
        const rows = all(testIds.list.item);
        expect(rows[0]!.className).toBe("row-inbox");
        expect(rows[1]!.classList.contains("row-sent")).toBe(true);
        expect(rows[1]!.style.opacity).toBe("0.5");
        expect(rows[1]!.title).toBe("row 1");
        expect(all(testIds.list.root)[0]!.classList.contains("rows")).toBe(
            true,
        );
    });

    it("renders grouped subheaders, separators, and propagates group.disabled", async () => {
        withRegistry(() => (
            <List
                variant="segmented"
                items={[
                    {
                        kind: "group",
                        label: "Primary",
                        items: [
                            { headline: "Inbox", value: "inbox" },
                            { headline: "Starred", value: "starred" },
                        ],
                    },
                    { kind: "separator" },
                    {
                        kind: "group",
                        label: "Archived",
                        disabled: true,
                        items: [
                            {
                                headline: "Trash",
                                value: "trash",
                                href: "/trash",
                            },
                        ],
                    },
                ]}
            />
        ));
        await settle();
        const subheaders = all(testIds.list.subheader);
        expect(subheaders.map((el) => el.textContent)).toEqual([
            "Primary",
            "Archived",
        ]);
        expect(document.querySelectorAll('[role="separator"]')).toHaveLength(1);
        const listItems = all(testIds.listItem.root);
        expect(listItems).toHaveLength(3);
        expect(listItems[0]!.className).toContain("list-item--position-first");
        expect(listItems[1]!.className).toContain("list-item--position-last");
        expect(listItems[2]!.className).toContain("list-item--position-single");
        expect(listItems[2]!.getAttribute("aria-disabled")).toBe("true");
    });
});
